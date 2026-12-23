"""
Training script for dedicated Diabetic Retinopathy ICDR Severity Classifier (Model 3).
Dataset: IDRiD Disease Grading Dataset (ICDR Grades 0 to 4)
Architecture: MobileNetV3-Small with 5-class linear head.
Pure NumPy metrics: Accuracy, Macro F1, and Quadratic Weighted Kappa (QWK).
Saves checkpoint to models/severity.pth.
"""

import os
import sys
import time
from pathlib import Path
from typing import Dict, Any, List, Tuple

import numpy as np
import pandas as pd
from PIL import Image

import torch
import torch.nn as nn
from torch.utils.data import Dataset, DataLoader
import torchvision.models as models
import torchvision.transforms as transforms

# Set random seeds for reproducibility
SEED = 42
torch.manual_seed(SEED)
np.random.seed(SEED)

DEVICE = torch.device("cpu")

CLASS_NAMES = [
    "No DR",               # Level 0
    "Mild NPDR",           # Level 1
    "Moderate NPDR",       # Level 2
    "Severe NPDR",         # Level 3
    "Proliferative DR"     # Level 4
]

DATA_ROOT = Path(r"C:\Users\DELL\OneDrive\Desktop\Model 2\B. Disease Grading\B. Disease Grading")
TRAIN_CSV = DATA_ROOT / "2. Groundtruths" / "a. IDRiD_Disease Grading_Training Labels.csv"
TEST_CSV = DATA_ROOT / "2. Groundtruths" / "b. IDRiD_Disease Grading_Testing Labels.csv"
TRAIN_IMG_DIR = DATA_ROOT / "1. Original Images" / "a. Training Set"
TEST_IMG_DIR = DATA_ROOT / "1. Original Images" / "b. Testing Set"

OUTPUT_CKPT_PATH = Path("models/severity.pth").resolve()
OUTPUT_CKPT_PATH.parent.mkdir(parents=True, exist_ok=True)

# Transforms
IMAGENET_MEAN = [0.485, 0.456, 0.406]
IMAGENET_STD = [0.229, 0.224, 0.225]

train_transform = transforms.Compose([
    transforms.RandomHorizontalFlip(p=0.5),
    transforms.RandomVerticalFlip(p=0.5),
    transforms.RandomRotation(degrees=15),
    transforms.ColorJitter(brightness=0.1, contrast=0.1),
    transforms.ToTensor(),
    transforms.Normalize(mean=IMAGENET_MEAN, std=IMAGENET_STD)
])

eval_transform = transforms.Compose([
    transforms.ToTensor(),
    transforms.Normalize(mean=IMAGENET_MEAN, std=IMAGENET_STD)
])


class RetinalSeverityDataset(Dataset):
    """Memory-cached dataset for fast CPU training."""
    def __init__(self, pil_images: List[Image.Image], labels: List[int], transform=None):
        self.pil_images = pil_images
        self.labels = labels
        self.transform = transform

    def __len__(self):
        return len(self.labels)

    def __getitem__(self, idx):
        img = self.pil_images[idx]
        label = self.labels[idx]
        if self.transform:
            tensor = self.transform(img)
        else:
            tensor = eval_transform(img)
        return tensor, torch.tensor(label, dtype=torch.long)


def load_and_preprocess_images(df: pd.DataFrame, img_dir: Path, target_size=(224, 224)) -> Tuple[List[Image.Image], List[int]]:
    """Loads and resizes images to memory to accelerate training on CPU."""
    images = []
    labels = []
    total = len(df)
    print(f"Loading and pre-caching {total} images from {img_dir.name}...", flush=True)

    for idx, row in df.iterrows():
        img_name = str(row.iloc[0]).strip()
        label = int(row.iloc[1])
        img_path = img_dir / f"{img_name}.jpg"
        if not img_path.exists():
            print(f"Warning: {img_path} not found!", flush=True)
            continue

        with Image.open(img_path) as im:
            rgb = im.convert("RGB").resize(target_size, resample=Image.Resampling.BILINEAR)
            images.append(rgb)
            labels.append(label)

    print(f"Successfully loaded {len(images)} images.", flush=True)
    return images, labels


def stratified_split(labels: List[int], val_fraction: float = 0.20, seed: int = 42) -> Tuple[np.ndarray, np.ndarray]:
    """Pure NumPy stratified train/val split without sklearn."""
    rng = np.random.RandomState(seed)
    lbl_arr = np.array(labels)
    train_indices = []
    val_indices = []

    for c in np.unique(lbl_arr):
        cls_idx = np.where(lbl_arr == c)[0]
        rng.shuffle(cls_idx)
        n_val = max(1, int(len(cls_idx) * val_fraction))
        val_indices.extend(cls_idx[:n_val])
        train_indices.extend(cls_idx[n_val:])

    return np.array(train_indices), np.array(val_indices)


def compute_metrics(y_true: List[int], y_pred: List[int], num_classes: int = 5) -> Tuple[float, float, float, np.ndarray]:
    """Pure NumPy calculation of Accuracy, Macro F1, and Quadratic Weighted Kappa."""
    y_true = np.array(y_true)
    y_pred = np.array(y_pred)

    acc = float((y_true == y_pred).mean())

    cm = np.zeros((num_classes, num_classes), dtype=int)
    for t, p in zip(y_true, y_pred):
        cm[t, p] += 1

    # Quadratic Weighted Kappa (QWK)
    w = np.zeros((num_classes, num_classes))
    for i in range(num_classes):
        for j in range(num_classes):
            w[i, j] = ((i - j) ** 2) / ((num_classes - 1) ** 2)

    hist_true = cm.sum(axis=1)
    hist_pred = cm.sum(axis=0)
    e = np.outer(hist_true, hist_pred) / len(y_true)
    num = np.sum(w * cm)
    den = np.sum(w * e)
    qwk = float(1.0 - (num / den)) if den > 0 else 0.0

    # Macro F1
    f1s = []
    for c in range(num_classes):
        tp = cm[c, c]
        fp = cm[:, c].sum() - tp
        fn = cm[c, :].sum() - tp
        prec = tp / (tp + fp) if (tp + fp) > 0 else 0.0
        rec = tp / (tp + fn) if (tp + fn) > 0 else 0.0
        f1 = (2 * prec * rec) / (prec + rec) if (prec + rec) > 0 else 0.0
        f1s.append(f1)
    macro_f1 = float(np.mean(f1s))

    return acc, macro_f1, qwk, cm


def build_severity_model(num_classes: int = 5) -> nn.Module:
    """Creates a pretrained MobileNetV3-Small classifier with 5-class linear head."""
    weights = models.MobileNet_V3_Small_Weights.DEFAULT
    model = models.mobilenet_v3_small(weights=weights)
    in_features = model.classifier[3].in_features
    model.classifier[3] = nn.Linear(in_features, num_classes)
    return model


def evaluate_model(model: nn.Module, dataloader: DataLoader) -> Dict[str, Any]:
    """Evaluates the model on a dataloader and returns accuracy, macro F1, and QWK."""
    model.eval()
    all_preds = []
    all_targets = []
    all_probs = []

    with torch.no_grad():
        for tensors, targets in dataloader:
            tensors = tensors.to(DEVICE)
            outputs = model(tensors)
            probs = torch.softmax(outputs, dim=1)
            preds = torch.argmax(probs, dim=1).cpu().numpy()

            all_preds.extend(preds)
            all_targets.extend(targets.numpy())
            all_probs.extend(probs.cpu().numpy())

    acc, macro_f1, qwk, cm = compute_metrics(all_targets, all_preds, num_classes=5)

    return {
        "accuracy": acc,
        "macro_f1": macro_f1,
        "qwk": qwk,
        "confusion_matrix": cm.tolist(),
        "predictions": [int(p) for p in all_preds],
        "targets": [int(t) for t in all_targets],
        "probabilities": [p.tolist() for p in all_probs]
    }


def main():
    print("=" * 80, flush=True)
    print("TRAINING DIABETIC RETINOPATHY SEVERITY CLASSIFIER (IDRiD ICDR 0-4)", flush=True)
    print("=" * 80, flush=True)

    # 1. Load CSV metadata
    df_train = pd.read_csv(TRAIN_CSV)
    df_test = pd.read_csv(TEST_CSV)
    print(f"Training dataset: {len(df_train)} samples", flush=True)
    print(f"Test dataset (held-out): {len(df_test)} samples", flush=True)

    # 2. Pre-cache images in memory
    train_images, train_labels = load_and_preprocess_images(df_train, TRAIN_IMG_DIR)
    test_images, test_labels = load_and_preprocess_images(df_test, TEST_IMG_DIR)

    # 3. Stratified 80/20 train/validation split on training dataset
    train_idx, val_idx = stratified_split(train_labels, val_fraction=0.20, seed=SEED)

    tr_imgs = [train_images[i] for i in train_idx]
    tr_lbls = [train_labels[i] for i in train_idx]
    va_imgs = [train_images[i] for i in val_idx]
    va_lbls = [train_labels[i] for i in val_idx]

    print(f"Split: {len(tr_imgs)} training samples, {len(va_imgs)} validation samples.", flush=True)
    print("Train class distribution:", {c: int(sum(np.array(tr_lbls) == c)) for c in range(5)}, flush=True)
    print("Val class distribution:  ", {c: int(sum(np.array(va_lbls) == c)) for c in range(5)}, flush=True)

    # 4. Compute balanced class weights for loss function
    class_counts = np.bincount(tr_lbls, minlength=5)
    total_tr = len(tr_lbls)
    class_weights = total_tr / (5.0 * np.maximum(class_counts, 1))
    class_weights = torch.tensor(class_weights, dtype=torch.float32).to(DEVICE)
    print("Balanced class weights:", [round(float(w.item()), 3) for w in class_weights], flush=True)

    # 5. Create DataLoaders
    train_ds = RetinalSeverityDataset(tr_imgs, tr_lbls, transform=train_transform)
    val_ds = RetinalSeverityDataset(va_imgs, va_lbls, transform=eval_transform)
    test_ds = RetinalSeverityDataset(test_images, test_labels, transform=eval_transform)

    train_loader = DataLoader(train_ds, batch_size=16, shuffle=True)
    val_loader = DataLoader(val_ds, batch_size=16, shuffle=False)
    test_loader = DataLoader(test_ds, batch_size=16, shuffle=False)

    # 6. Initialize Model, Loss, Optimizer, Scheduler
    model = build_severity_model(num_classes=5).to(DEVICE)
    criterion = nn.CrossEntropyLoss(weight=class_weights)
    optimizer = torch.optim.AdamW(model.parameters(), lr=5e-4, weight_decay=1e-4)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=12, eta_min=1e-5)

    num_epochs = 12
    best_val_score = -1.0
    best_epoch = 0
    best_metrics = {}

    print("\nStarting training loop...", flush=True)
    for epoch in range(1, num_epochs + 1):
        t0 = time.time()
        model.train()
        running_loss = 0.0

        for tensors, targets in train_loader:
            tensors, targets = tensors.to(DEVICE), targets.to(DEVICE)
            optimizer.zero_grad()
            outputs = model(tensors)
            loss = criterion(outputs, targets)
            loss.backward()
            optimizer.step()
            running_loss += loss.item() * len(targets)

        scheduler.step()
        epoch_loss = running_loss / len(train_ds)
        val_res = evaluate_model(model, val_loader)
        epoch_time = time.time() - t0

        # Optimization metric: combination of QWK and Accuracy
        val_score = (val_res["qwk"] + val_res["accuracy"]) / 2.0

        print(
            f"Epoch [{epoch:02d}/{num_epochs:02d}] "
            f"Loss: {epoch_loss:.4f} | "
            f"Val Acc: {val_res['accuracy']*100:.1f}% | "
            f"Val F1: {val_res['macro_f1']:.3f} | "
            f"Val QWK: {val_res['qwk']:.3f} | "
            f"Time: {epoch_time:.1f}s",
            flush=True
        )

        if val_score > best_val_score:
            best_val_score = val_score
            best_epoch = epoch
            best_metrics = val_res
            # Save checkpoint
            torch.save({
                "model_state_dict": model.state_dict(),
                "epoch": epoch,
                "val_accuracy": val_res["accuracy"],
                "val_macro_f1": val_res["macro_f1"],
                "val_qwk": val_res["qwk"],
                "val_confusion_matrix": val_res["confusion_matrix"],
                "class_names": CLASS_NAMES,
                "architecture": "MobileNetV3-Small (5-class)",
                "dataset": "IDRiD Disease Grading Dataset (413 train, 103 test)"
            }, OUTPUT_CKPT_PATH)

    print(f"\nTraining complete! Best validation epoch: {best_epoch} with QWK: {best_metrics['qwk']:.3f}, Acc: {best_metrics['accuracy']*100:.1f}%", flush=True)
    print(f"Checkpoint saved to: {OUTPUT_CKPT_PATH}", flush=True)

    # 7. Evaluate Best Checkpoint on Official Held-Out Test Set (103 images)
    print("\n" + "=" * 80, flush=True)
    print("EVALUATING BEST CHECKPOINT ON HELD-OUT TEST SET (103 IMAGES)", flush=True)
    print("=" * 80, flush=True)
    best_ckpt = torch.load(OUTPUT_CKPT_PATH, map_location=DEVICE)
    eval_model = build_severity_model(num_classes=5).to(DEVICE)
    eval_model.load_state_dict(best_ckpt["model_state_dict"])

    test_res = evaluate_model(eval_model, test_loader)
    print(f"Held-Out Test Accuracy: {test_res['accuracy']*100:.2f}%", flush=True)
    print(f"Held-Out Test Macro F1: {test_res['macro_f1']:.4f}", flush=True)
    print(f"Held-Out Test Quadratic Weighted Kappa (QWK): {test_res['qwk']:.4f}", flush=True)
    print("\nConfusion Matrix (Rows=True [0..4], Cols=Pred [0..4]):", flush=True)
    for r_idx, row in enumerate(test_res["confusion_matrix"]):
        print(f"  Grade {r_idx} ({CLASS_NAMES[r_idx]:<18}): {row}", flush=True)

    # Append test metrics into checkpoint
    best_ckpt["test_accuracy"] = test_res["accuracy"]
    best_ckpt["test_macro_f1"] = test_res["macro_f1"]
    best_ckpt["test_qwk"] = test_res["qwk"]
    best_ckpt["test_confusion_matrix"] = test_res["confusion_matrix"]
    torch.save(best_ckpt, OUTPUT_CKPT_PATH)
    print("\nFinal checkpoint updated with official test set verification metrics.", flush=True)


if __name__ == "__main__":
    main()
