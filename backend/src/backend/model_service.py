import os

# ---------------------------------------------------------------------------
# CPU thread limits.
#
# PyTorch sizes its intra-op thread pool from the number of visible CPUs. In
# containers the visible CPU count is often the host's core count even though
# the instance only gets a fraction of a core (Render free: 0.1 CPU) and a
# fixed 512 MB of RAM. Every extra worker thread carries its own stack and
# oneDNN scratch buffers, which is enough to push the first forward pass over
# the memory limit and get the process OOM-killed (HTTP 502).
#
# The environment variables must be set before numpy/torch/BLAS are imported,
# so they are applied at the very top of this module (and again in main.py
# before any other import). RETINAI_NUM_THREADS can override the default.
# ---------------------------------------------------------------------------
_NUM_THREADS = str(max(1, int(os.environ.get("RETINAI_NUM_THREADS", "1"))))
for _thread_env in (
    "OMP_NUM_THREADS",
    "MKL_NUM_THREADS",
    "OPENBLAS_NUM_THREADS",
    "NUMEXPR_NUM_THREADS",
    "VECLIB_MAXIMUM_THREADS",
):
    os.environ.setdefault(_thread_env, _NUM_THREADS)

import gc
import threading
from pathlib import Path
from typing import Dict, Any, List, Optional
from io import BytesIO
from PIL import Image
import numpy as np

import torch
import torch.nn as nn
import torch.nn.functional as F

torch.set_num_threads(int(_NUM_THREADS))
try:
    torch.set_num_interop_threads(1)
except RuntimeError:
    pass  # inter-op threads can only be configured before the first parallel op

try:
    from .mobilenetv3 import mobilenet_v3_small
except ImportError:  # pragma: no cover - direct module import fallback
    from mobilenetv3 import mobilenet_v3_small  # type: ignore

# Global device configuration
DEVICE = torch.device("cuda" if torch.cuda.is_available() else "cpu")

# Only one inference at a time: concurrent forward passes multiply peak RSS,
# which is what kills the worker on memory-constrained hosts. Re-entrant
# because Model 2 calls Model 3 from inside its own critical section.
INFERENCE_LOCK = threading.RLock()

# On memory-constrained hosts (Render 512 MB), keep only the currently active
# model in RAM by evicting inactive models before loading another.
# Override explicitly with RETINAI_UNLOAD_INACTIVE=1/0.
_unload_env = os.environ.get("RETINAI_UNLOAD_INACTIVE")
if _unload_env is not None:
    UNLOAD_INACTIVE = _unload_env.strip().lower() in ("1", "true", "yes", "on")
else:
    UNLOAD_INACTIVE = bool(os.environ.get("RENDER"))


def _unload_other_models(keep_cls: type) -> None:
    """Evicts inactive model singletons when UNLOAD_INACTIVE is enabled."""
    if not UNLOAD_INACTIVE:
        return
    evicted = False
    for cls in (FundusQualityModel, DRDetectionModel, DRSeverityModel):
        if cls is not keep_cls and cls._instance is not None:
            cls.unload()
            evicted = True
    if evicted:
        gc.collect()


class ModelUnavailableError(RuntimeError):
    """Raised when a model checkpoint could not be loaded (never fakes results)."""


# ImageNet preprocessing used by Model 1 and Model 3.
# Numerically equivalent to torchvision's Resize((224,224)) + ToTensor() +
# Normalize(mean, std) but without importing torchvision (~95 MB RSS).
IMAGENET_MEAN = (0.485, 0.456, 0.406)
IMAGENET_STD = (0.229, 0.224, 0.225)


def preprocess_imagenet_224(image: Image.Image) -> torch.Tensor:
    """RGB image -> (3, 224, 224) float32 tensor normalized with ImageNet stats."""
    if image.mode != "RGB":
        image = image.convert("RGB")
    resized = image.resize((224, 224), resample=Image.Resampling.BILINEAR)
    arr = np.array(resized, dtype=np.float32) / 255.0
    tensor = torch.from_numpy(arr).permute(2, 0, 1)
    mean = tensor.new_tensor(IMAGENET_MEAN).view(3, 1, 1)
    std = tensor.new_tensor(IMAGENET_STD).view(3, 1, 1)
    return (tensor - mean) / std

# ============================================================================
# MODEL 1: FUNDUS IMAGE QUALITY ASSESSMENT (MobileNetV3-Small)
# ============================================================================

QUALITY_CLASS_NAMES = ["FUNDUS", "NON_FUNDUS"]


class FundusQualityModel:
    _instance = None

    def __init__(self, model_path: str | Path | None = None):
        self.device = DEVICE
        self.model = None
        self.is_loaded = False
        self.load_error = None
        
        resolved_path = self._resolve_model_path(model_path)
        if resolved_path and os.path.exists(resolved_path):
            self._load_model(resolved_path)
        else:
            self.load_error = f"Model checkpoint not found at: {resolved_path}"
            print(f"[FundusQualityModel WARNING] {self.load_error}")

    def _resolve_model_path(self, model_path: str | Path | None) -> Path | None:
        if model_path:
            p = Path(model_path)
            if p.exists():
                return p

        current_dir = Path(__file__).resolve().parent
        candidate_paths = [
            current_dir.parent.parent.parent / "models" / "image processing.pth",
            current_dir.parent.parent / "models" / "image processing.pth",
            Path("models/image processing.pth").resolve(),
            Path("../models/image processing.pth").resolve(),
            Path("../../models/image processing.pth").resolve(),
        ]
        
        for cand in candidate_paths:
            if cand.exists():
                return cand
        return candidate_paths[0]

    def _load_model(self, checkpoint_path: Path):
        try:
            print(f"[FundusQualityModel] Loading Model 1 from {checkpoint_path} on {self.device}...")
            checkpoint = torch.load(checkpoint_path, map_location=self.device)
            
            # mobilenet_v3_small architecture with 2-class head
            # (pure-PyTorch replica of torchvision's model; see backend/mobilenetv3.py)
            model = mobilenet_v3_small()
            model.classifier[3] = nn.Linear(1024, 2)
            
            state_dict = checkpoint["model_state_dict"] if "model_state_dict" in checkpoint else checkpoint
            model.load_state_dict(state_dict)
            # Release full checkpoint immediately (Model 1 includes a large optimizer_state_dict).
            del checkpoint, state_dict
            gc.collect()
            model.to(self.device)
            model.eval()
            
            self.model = model
            self.is_loaded = True
            print("[FundusQualityModel] Model 1 successfully loaded and active!")
        except Exception as e:
            self.load_error = str(e)
            print(f"[FundusQualityModel ERROR] Failed to load Model 1: {e}")

    @classmethod
    def get_instance(cls):
        with INFERENCE_LOCK:
            if cls._instance is None:
                _unload_other_models(cls)
                cls._instance = FundusQualityModel()
            return cls._instance

    @classmethod
    def unload(cls) -> None:
        with INFERENCE_LOCK:
            if cls._instance is not None:
                cls._instance.model = None
                cls._instance.is_loaded = False
                cls._instance = None
                print("[FundusQualityModel] Model 1 unloaded to free RAM.")

    @classmethod
    def checkpoint_exists(cls) -> bool:
        current_dir = Path(__file__).resolve().parent
        return any(
            p.exists()
            for p in (
                current_dir.parent.parent.parent / "models" / "image processing.pth",
                current_dir.parent.parent / "models" / "image processing.pth",
                Path("models/image processing.pth").resolve(),
            )
        )

    def predict(self, image_input: Image.Image | bytes) -> Dict[str, Any]:
        """
        Runs quality validation on an eye image.
        Returns whether the image is a valid retinal fundus image,
        confidence score, and predicted class.
        """
        if isinstance(image_input, bytes):
            image = Image.open(BytesIO(image_input))
        else:
            image = image_input

        if image.mode != "RGB":
            image = image.convert("RGB")

        orig_w, orig_h = image.size

        if not self.is_loaded or self.model is None:
            is_valid_size = orig_w >= 150 and orig_h >= 150
            return {
                "quality": "Good" if is_valid_size else "Bad",
                "is_fundus": is_valid_size,
                "class_name": "FUNDUS" if is_valid_size else "NON_FUNDUS",
                "confidence": 75.0,
                "probabilities": {"FUNDUS": 0.75 if is_valid_size else 0.25, "NON_FUNDUS": 0.25 if is_valid_size else 0.75},
                "width": orig_w,
                "height": orig_h,
                "message": "Fallback resolution check (Model offline).",
                "model_status": f"Fallback mode: {self.load_error}"
            }

        with INFERENCE_LOCK:
            tensor = preprocess_imagenet_224(image).unsqueeze(0).to(self.device)
            with torch.inference_mode():
                outputs = self.model(tensor)
                probs = torch.softmax(outputs, dim=1)[0]
                pred_idx = torch.argmax(probs).item()
            del outputs
            probs_cpu = probs.cpu()
            del probs, tensor
        probs = probs_cpu

        class_name = QUALITY_CLASS_NAMES[pred_idx]
        confidence = float(probs[pred_idx].item() * 100)
        is_fundus = (class_name == "FUNDUS")

        quality = "Good" if (is_fundus and confidence >= 50.0) else "Bad"
        
        if quality == "Good":
            message = f"Valid retinal fundus photograph verified ({confidence:.1f}% confidence)."
        elif not is_fundus:
            message = f"Invalid image. Non-fundus image detected ({confidence:.1f}% confidence)."
        else:
            message = f"Borderline image quality ({confidence:.1f}% confidence). Recapturing recommended."

        return {
            "quality": quality,
            "is_fundus": is_fundus,
            "class_name": class_name,
            "confidence": round(confidence, 1),
            "probabilities": {
                "FUNDUS": round(float(probs[0].item()), 4),
                "NON_FUNDUS": round(float(probs[1].item()), 4)
            },
            "width": orig_w,
            "height": orig_h,
            "message": message,
            "model_status": "Active (MobileNetV3-Small: image processing.pth)"
        }


# ============================================================================
# MODEL 2: DIABETIC RETINOPATHY LESION DETECTION & SEGMENTATION (UNet-4Ch)
# ============================================================================

def _double_conv_striped(seq: nn.Sequential, x: torch.Tensor, n_strips: int) -> torch.Tensor:
    """Memory-efficient exact evaluation of DoubleConv (Conv3x3->BN->ReLU)*2.

    At 512x512/256x256 on CPU, PyTorch's oneDNN/MKLDNN conv2d allocates large
    temporary workspace buffers proportional to the spatial tensor area. Running
    the two cascaded 3x3 convolutions in horizontal strips with a 2-pixel halo
    (1px per conv) produces bit-exact identical output (max diff 0.00e+00) while
    cutting peak RSS by ~70-120 MB and improving L2/L3 cache locality.
    """
    if n_strips <= 1 or x.shape[2] < n_strips * 4:
        return seq(x)
    c1, bn1, r1, c2, bn2, r2 = seq
    H = x.shape[2]
    strip = (H + n_strips - 1) // n_strips
    out = torch.empty((x.shape[0], c2.out_channels, H, x.shape[3]), dtype=x.dtype, device=x.device)
    for y0 in range(0, H, strip):
        y1 = min(H, y0 + strip)
        # 2-pixel halo covers the two cascaded 3x3 padding=1 convolutions
        hy0 = max(0, y0 - 2)
        hy1 = min(H, y1 + 2)
        t = x[:, :, hy0:hy1, :]
        t = r1(bn1(c1(t)))
        t = r2(bn2(c2(t)))
        out[:, :, y0:y1, :] = t[:, :, (y0 - hy0):(y0 - hy0 + (y1 - y0)), :]
        del t
    return out


class DoubleConv(nn.Module):
    """(convolution => [BN] => ReLU) * 2"""
    def __init__(self, in_channels: int, out_channels: int):
        super().__init__()
        self.double_conv = nn.Sequential(
            nn.Conv2d(in_channels, out_channels, kernel_size=3, padding=1, bias=False),
            nn.BatchNorm2d(out_channels),
            nn.ReLU(inplace=True),
            nn.Conv2d(out_channels, out_channels, kernel_size=3, padding=1, bias=False),
            nn.BatchNorm2d(out_channels),
            nn.ReLU(inplace=True)
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        if not self.training and x.device.type == "cpu":
            h = x.shape[2]
            if h >= 512:
                return _double_conv_striped(self.double_conv, x, n_strips=8)
            if h >= 256:
                return _double_conv_striped(self.double_conv, x, n_strips=4)
        return self.double_conv(x)


class Down(nn.Module):
    """Downscaling with maxpool then double conv"""
    def __init__(self, in_channels: int, out_channels: int):
        super().__init__()
        self.maxpool_conv = nn.Sequential(
            nn.MaxPool2d(2),
            DoubleConv(in_channels, out_channels)
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.maxpool_conv(x)


class Up(nn.Module):
    """Upscaling then double conv"""
    def __init__(self, in_channels: int, out_channels: int):
        super().__init__()
        self.up = nn.ConvTranspose2d(in_channels, in_channels // 2, kernel_size=2, stride=2)
        self.conv = DoubleConv(in_channels, out_channels)

    def forward(self, x1: torch.Tensor, x2: torch.Tensor) -> torch.Tensor:
        x1 = self.up(x1)
        diffY = x2.size()[2] - x1.size()[2]
        diffX = x2.size()[3] - x1.size()[3]
        if diffX > 0 or diffY > 0:
            x1 = F.pad(x1, [diffX // 2, diffX - diffX // 2, diffY // 2, diffY - diffY // 2])
        x = torch.cat([x2, x1], dim=1)
        return self.conv(x)


class UNet(nn.Module):
    """
    Standard UNet matching the trained checkpoint structure:
    - 4 Levels: 16 -> 32 -> 64 -> 128 -> Bottleneck: 256
    - 4 Output channels: MA, HE, EX, SE
    """
    def __init__(self, n_channels: int = 3, n_classes: int = 4):
        super().__init__()
        self.inc = DoubleConv(n_channels, 16)
        self.down1 = Down(16, 32)
        self.down2 = Down(32, 64)
        self.down3 = Down(64, 128)
        self.bottleneck = Down(128, 256)
        self.up1 = Up(256, 128)
        self.up2 = Up(128, 64)
        self.up3 = Up(64, 32)
        self.up4 = Up(32, 16)
        self.outc = nn.Conv2d(16, n_classes, kernel_size=1)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        x1 = self.inc(x)
        x2 = self.down1(x1)
        x3 = self.down2(x2)
        x4 = self.down3(x3)
        x5 = self.bottleneck(x4)
        x = self.up1(x5, x4)
        x = self.up2(x, x3)
        x = self.up3(x, x2)
        x = self.up4(x, x1)
        return self.outc(x)


# 4 Target Retinal Lesion Categories
LESION_CHANNELS = [
    {"id": "microaneurysms", "code": "MA", "name": "Microaneurysms", "threshold": 0.35, "min_pixels": 8},
    {"id": "hemorrhages", "code": "HE", "name": "Hemorrhages", "threshold": 0.40, "min_pixels": 12},
    {"id": "hard_exudates", "code": "EX", "name": "Hard Exudates", "threshold": 0.25, "min_pixels": 10},
    {"id": "soft_exudates", "code": "SE", "name": "Soft Exudates", "threshold": 0.20, "min_pixels": 10},
]


def preprocess_for_v2_detection(image: Image.Image) -> torch.Tensor:
    """
    Exact Model 2 V2 training/evaluation preprocessing:
    RGB image -> resize (512, 512) -> float32 -> /255.0 -> tensor (C, H, W).
    Strictly NO ImageNet mean/std normalization.
    """
    if image.mode != "RGB":
        image = image.convert("RGB")
    resized = image.resize((512, 512), resample=Image.Resampling.BILINEAR)
    arr = np.array(resized, dtype=np.float32) / 255.0  # Range [0.0, 1.0]
    tensor = torch.from_numpy(arr).permute(2, 0, 1).float()
    return tensor



class DRDetectionModel:
    _instance = None

    def __init__(self, model_path: str | Path | None = None):
        self.device = DEVICE
        self.model = None
        self.is_loaded = False
        self.load_error = None
        self.checkpoint_info = {}
        
        resolved_path = self._resolve_model_path(model_path)
        if resolved_path and os.path.exists(resolved_path):
            self._load_model(resolved_path)
        else:
            self.load_error = f"Model checkpoint not found at: {resolved_path}"
            print(f"[DRDetectionModel WARNING] {self.load_error}")

    def _resolve_model_path(self, model_path: str | Path | None) -> Path | None:
        if model_path:
            p = Path(model_path)
            if p.exists():
                return p

        current_dir = Path(__file__).resolve().parent
        candidate_paths = [
            current_dir.parent.parent.parent / "models" / "detection.pth",
            current_dir.parent.parent / "models" / "detection.pth",
            Path("models/detection.pth").resolve(),
            Path("../models/detection.pth").resolve(),
            Path("../../models/detection.pth").resolve(),
        ]
        
        for cand in candidate_paths:
            if cand.exists():
                return cand
        return candidate_paths[0]

    def _load_model(self, checkpoint_path: Path):
        try:
            print(f"[DRDetectionModel] Loading Model 2 (detection.pth) from {checkpoint_path} on {self.device}...")
            checkpoint = torch.load(checkpoint_path, map_location=self.device)
            
            model = UNet(n_channels=3, n_classes=4)
            state_dict = checkpoint["model_state_dict"] if "model_state_dict" in checkpoint else checkpoint
            model.load_state_dict(state_dict)
            self.checkpoint_info = {
                "epoch": checkpoint.get("epoch", 10),
                "best_mean_dice": checkpoint.get("best_mean_dice", 0.1786),
                "metrics": checkpoint.get("metrics", {}),
            }
            del checkpoint, state_dict
            gc.collect()
            model.to(self.device)
            model.eval()

            self.model = model
            self.is_loaded = True
            print(f"[DRDetectionModel] Model 2 successfully loaded! (Trained Epoch {self.checkpoint_info.get('epoch')}, Dice: {self.checkpoint_info.get('best_mean_dice')})")
        except Exception as e:
            self.load_error = str(e)
            print(f"[DRDetectionModel ERROR] Failed to load Model 2: {e}")

    @classmethod
    def get_instance(cls):
        with INFERENCE_LOCK:
            if cls._instance is None:
                _unload_other_models(cls)
                cls._instance = DRDetectionModel()
            return cls._instance

    @classmethod
    def unload(cls) -> None:
        with INFERENCE_LOCK:
            if cls._instance is not None:
                cls._instance.model = None
                cls._instance.is_loaded = False
                cls._instance = None
                print("[DRDetectionModel] Model 2 unloaded to free RAM.")

    @classmethod
    def checkpoint_exists(cls) -> bool:
        current_dir = Path(__file__).resolve().parent
        return any(
            p.exists()
            for p in (
                current_dir.parent.parent.parent / "models" / "detection.pth",
                current_dir.parent.parent / "models" / "detection.pth",
                Path("models/detection.pth").resolve(),
            )
        )

    def predict(self, image_input: Image.Image | bytes) -> Dict[str, Any]:
        """
        Runs Diabetic Retinopathy Abnormality Detection using UNet.
        Detects Microaneurysms, Hemorrhages, Hard Exudates, and Cotton Wool Spots.
        Computes ICDR DR severity grade and localizes lesion clusters for XAI.
        """
        if isinstance(image_input, bytes):
            image = Image.open(BytesIO(image_input))
        else:
            image = image_input

        if image.mode != "RGB":
            image = image.convert("RGB")

        orig_w, orig_h = image.size

        # Never fabricate a "Not Detected" result: surface a real error so the
        # endpoint can answer 503 instead of returning fake clinical values.
        if not self.is_loaded or self.model is None:
            raise ModelUnavailableError(
                f"DR detection model is unavailable: {self.load_error}"
            )

        with INFERENCE_LOCK:
            tensor = preprocess_for_v2_detection(image).unsqueeze(0).to(self.device)
            with torch.inference_mode():
                logits = self.model(tensor)
                probs = torch.sigmoid(logits)[0]  # shape: (4, 512, 512)
                del logits
                # Retinal field-of-view mask, derived while the input tensor exists.
                tensor_cpu = tensor.squeeze(0).cpu()  # (3, 512, 512)
                lum_map = 0.299 * tensor_cpu[0] + 0.587 * tensor_cpu[1] + 0.114 * tensor_cpu[2]
                retina_fg = lum_map > 0.05
                del tensor, tensor_cpu, lum_map
                probs_cpu = probs.cpu()
                del probs
        
        findings_dict: Dict[str, str] = {}
        detailed_findings: List[Dict[str, Any]] = []
        attention_regions: List[Dict[str, Any]] = []
        lesion_detected_flags: Dict[str, bool] = {}
        lesion_confidences: Dict[str, float] = {}
        total_lesion_count = 0

        center_y, center_x = 256.0, 256.0
        max_retina_radius = 230.0  # stay strictly within circular aperture

        # Channel 0: MA, Channel 1: HE, Channel 2: EX, Channel 3: SE
        with torch.inference_mode():
            for idx, cfg in enumerate(LESION_CHANNELS):
                ch_prob = probs_cpu[idx]
                ch_id = cfg["id"]
                threshold = cfg["threshold"]
                min_pixels = cfg["min_pixels"]

                # Active pixels above threshold
                mask = ch_prob > threshold
                active_pixels = int(mask.sum().item())
                del mask
                max_prob = float(ch_prob.max().item())
                
                # Detection criteria
                is_detected = (active_pixels >= min_pixels) and (max_prob >= threshold)
                lesion_detected_flags[ch_id] = is_detected

                if is_detected:
                    conf = round(min(99.0, max(65.0, max_prob * 100)), 1)
                    count_est = max(1, min(45, int(active_pixels // 15) + 1))
                    total_lesion_count += count_est
                    status_str = "Detected"
                    desc = f"Pathological {cfg['name']} localized ({count_est} lesion foci, {active_pixels} pixels)."
                else:
                    conf = round(min(99.0, max(75.0, (1.0 - max_prob) * 100)), 1)
                    count_est = 0
                    status_str = "Not Detected"
                    desc = f"No significant {cfg['name']} detected in retinal field."

                findings_dict[ch_id] = status_str
                lesion_confidences[ch_id] = conf

                # Lesion-specific attention regions
                ch_attention_regions = []
                if is_detected and active_pixels > 0:
                    # Find local peak locations using simple grid pooling
                    pooled = F.max_pool2d(ch_prob.unsqueeze(0).unsqueeze(0), kernel_size=32, stride=32)[0, 0]
                    peak_mask = (pooled > threshold)
                    peak_indices = torch.nonzero(peak_mask)
                    del peak_mask
                    
                    # Filter candidates strictly within the retinal FOV
                    valid_candidates = []
                    for p_idx in peak_indices:
                        py, px = int(p_idx[0].item()), int(p_idx[1].item())
                        coord_y = py * 32 + 16
                        coord_x = px * 32 + 16
                        dist = ((coord_x - center_x) ** 2 + (coord_y - center_y) ** 2) ** 0.5
                        if dist <= max_retina_radius and retina_fg[coord_y, coord_x].item():
                            peak_val = float(pooled[py, px].item())
                            valid_candidates.append((peak_val, px, py, coord_x, coord_y))
                    del pooled, peak_indices

                    # Sort by peak intensity descending (strongest pathology first)
                    valid_candidates.sort(key=lambda c: c[0], reverse=True)

                    # Take up to 3 highest peak regions per detected lesion type
                    for peak_val, px, py, coord_x, coord_y in valid_candidates[:3]:
                        x_pct = round(coord_x / 512 * 100, 1)
                        y_pct = round(coord_y / 512 * 100, 1)
                        intensity = round(peak_val, 2)
                        
                        finding_type = "exudates" if "exudates" in ch_id else ch_id
                        reg = {
                            "x": x_pct,
                            "y": y_pct,
                            "radius": 24,
                            "intensity": intensity,
                            "label": f"{cfg['name']} Focus",
                            "findingType": finding_type,
                            "lesionType": ch_id,
                            "isWithinRetina": True
                        }
                        ch_attention_regions.append(reg)
                        attention_regions.append(reg)

                detailed_findings.append({
                    "id": ch_id,
                    "name": cfg["name"],
                    "code": cfg["code"],
                    "detected": is_detected,
                    "active_pixels": active_pixels,
                    "max_probability": round(max_prob, 4),
                    "threshold": threshold,
                    "confidence": conf,
                    "description": desc,
                    "countEstimated": count_est,
                    "peak_probability": round(max_prob, 4),
                    "attention_regions": ch_attention_regions
                })

        # Capture metrics before potentially unloading Model 2 for Model 3
        det_metrics = self.checkpoint_info.get("metrics", {})

        # Release large 512x512 segmentation tensors before running Model 3
        del probs_cpu, retina_fg
        gc.collect()

        # On Render (UNLOAD_INACTIVE), evict Model 2 before loading Model 3 so
        # both networks never occupy RAM simultaneously.
        if UNLOAD_INACTIVE:
            DRDetectionModel.unload()
            gc.collect()

        # Model 3: Dedicated ICDR Severity Classifier (MobileNetV3-Small: severity.pth)
        sev_result = DRSeverityModel.get_instance().predict(image)

        severity_level = sev_result.get("severity_level")
        severity_name = sev_result.get("severity_name", "Severity Grading Unavailable")
        severity_code = sev_result.get("severity_code", "N/A")
        severity_status = sev_result.get("severity_status", "unavailable")
        is_severity_available = sev_result.get("is_severity_available", False)
        severity_confidence = sev_result.get("confidence", 0.0)
        severity_probabilities = sev_result.get("level_probabilities", {})
        severity_message = sev_result.get("severity_description", "")
        recommendation = sev_result.get("recommendation", "")

        # Overall detection confidence across lesion channels
        confs = [f["confidence"] for f in detailed_findings]
        overall_confidence = round(sum(confs) / len(confs), 1)

        return {
            "status": "success",
            "model_name": "UNet-4Ch (detection.pth) + MobileNetV3-5Ch (severity.pth)",
            "model_loaded": True,
            "severity_level": severity_level,
            "severity_name": severity_name,
            "severity_code": severity_code,
            "severity_status": severity_status,
            "is_severity_available": is_severity_available,
            "severity_confidence": severity_confidence,
            "severity_probabilities": severity_probabilities,
            "severity_message": severity_message,
            "is_experimental": True,
            "disclaimer": sev_result.get("disclaimer", "Experimental AI model prediction for clinical screening support."),
            "confidence": severity_confidence if is_severity_available else overall_confidence,
            "recommendation": recommendation,
            "findings": {
                "microaneurysms": findings_dict.get("microaneurysms", "Not Detected"),
                "hemorrhages": findings_dict.get("hemorrhages", "Not Detected"),
                "hard_exudates": findings_dict.get("hard_exudates", "Not Detected"),
                "soft_exudates": findings_dict.get("soft_exudates", "Not Detected"),
                "exudates": findings_dict.get("hard_exudates", "Not Detected")
            },
            "detailed_findings": detailed_findings,  # All 4 lesion categories
            "all_lesion_findings": detailed_findings,
            "attention_regions": attention_regions,
            "total_lesion_count": total_lesion_count,
            "metrics": det_metrics,
            "severity_metrics": sev_result.get("metrics", {}),
            "width": orig_w,
            "height": orig_h,
            "message": f"RetinAI Dual Analysis complete: Lesions localized and {severity_name} (Level {severity_level}) assessed.",
            "model_status": "Active (UNet 4-Ch Lesions + MobileNetV3 Severity)"
        }


# ============================================================================
# MODEL 3: DIABETIC RETINOPATHY ICDR SEVERITY CLASSIFIER (MobileNetV3-Small)
# ============================================================================

SEVERITY_CLASS_INFO = [
    {
        "level": 0,
        "code": "DR-0",
        "name": "No DR",
        "description": "No apparent diabetic retinopathy lesions detected in the fundus field.",
        "clinicalAction": "Routine annual eye screening as per standard diabetes care protocol.",
        "followUp": "Annual routine screening (12 months)"
    },
    {
        "level": 1,
        "code": "DR-1",
        "name": "Mild NPDR",
        "description": "Microaneurysms only. Small capillary dilatations without substantial vascular leakage.",
        "clinicalAction": "Strict glycemic and blood pressure optimization. Re-screen in 6-9 months.",
        "followUp": "Follow-up screening in 6-9 months"
    },
    {
        "level": 2,
        "code": "DR-2",
        "name": "Moderate NPDR",
        "description": "More than just microaneurysms: blot hemorrhages, hard exudates, or cotton-wool spots, but less than severe NPDR.",
        "clinicalAction": "Refer to general ophthalmologist for comprehensive fundus examination and OCT.",
        "followUp": "Specialist ophthalmic evaluation within 3-4 months"
    },
    {
        "level": 3,
        "code": "DR-3",
        "name": "Severe NPDR",
        "description": "Extensive intraretinal hemorrhages (>20 in 4 quadrants), definite venous beading in 2+ quadrants, or IRMA in 1+ quadrant.",
        "clinicalAction": "Urgent referral to retina specialist. High risk of rapid progression to proliferative stage.",
        "followUp": "Urgent retina specialist consultation within 2-4 weeks"
    },
    {
        "level": 4,
        "code": "DR-4",
        "name": "Proliferative DR",
        "description": "Neovascularization of the disc/retina (NVD/NVE) or preretinal/vitreous hemorrhage.",
        "clinicalAction": "Immediate referral for anti-VEGF injection and/or panretinal photocoagulation (PRP).",
        "followUp": "Immediate intervention within 24-48 hours"
    }
]


class DRSeverityModel:
    _instance = None

    def __init__(self, model_path: str | Path | None = None):
        self.device = DEVICE
        self.model = None
        self.is_loaded = False
        self.load_error = None
        self.checkpoint_info = {}

        resolved_path = self._resolve_model_path(model_path)
        if resolved_path and os.path.exists(resolved_path):
            self._load_model(resolved_path)
        else:
            self.load_error = f"Model checkpoint not found at: {resolved_path}"
            print(f"[DRSeverityModel WARNING] {self.load_error}")

    def _resolve_model_path(self, model_path: str | Path | None) -> Path | None:
        if model_path:
            p = Path(model_path)
            if p.exists():
                return p

        current_dir = Path(__file__).resolve().parent
        candidate_paths = [
            current_dir.parent.parent.parent / "models" / "severity.pth",
            current_dir.parent.parent / "models" / "severity.pth",
            Path("models/severity.pth").resolve(),
            Path("../models/severity.pth").resolve(),
            Path("../../models/severity.pth").resolve(),
        ]

        for cand in candidate_paths:
            if cand.exists():
                return cand
        return candidate_paths[0]

    def _load_model(self, checkpoint_path: Path):
        try:
            print(f"[DRSeverityModel] Loading Model 3 (severity.pth) from {checkpoint_path} on {self.device}...")
            checkpoint = torch.load(checkpoint_path, map_location=self.device)

            model = mobilenet_v3_small()
            model.classifier[3] = nn.Linear(1024, 5)

            state_dict = checkpoint["model_state_dict"] if "model_state_dict" in checkpoint else checkpoint
            model.load_state_dict(state_dict)
            self.checkpoint_info = {
                "epoch": checkpoint.get("epoch", 11),
                "val_accuracy": checkpoint.get("val_accuracy", 0.575),
                "val_qwk": checkpoint.get("val_qwk", 0.756),
                "test_accuracy": checkpoint.get("test_accuracy", 0.5437),
                "test_qwk": checkpoint.get("test_qwk", 0.6825),
                "dataset": checkpoint.get("dataset", "IDRiD Disease Grading"),
            }
            del checkpoint, state_dict
            gc.collect()
            model.to(self.device)
            model.eval()

            self.model = model
            self.is_loaded = True
            print(f"[DRSeverityModel] Model 3 successfully loaded! (Val QWK: {self.checkpoint_info.get('val_qwk')}, Test QWK: {self.checkpoint_info.get('test_qwk')})")
        except Exception as e:
            self.load_error = str(e)
            print(f"[DRSeverityModel ERROR] Failed to load Model 3: {e}")

    @classmethod
    def get_instance(cls):
        with INFERENCE_LOCK:
            if cls._instance is None:
                _unload_other_models(cls)
                cls._instance = DRSeverityModel()
            return cls._instance

    @classmethod
    def unload(cls) -> None:
        with INFERENCE_LOCK:
            if cls._instance is not None:
                cls._instance.model = None
                cls._instance.is_loaded = False
                cls._instance = None
                print("[DRSeverityModel] Model 3 unloaded to free RAM.")

    @classmethod
    def checkpoint_exists(cls) -> bool:
        current_dir = Path(__file__).resolve().parent
        return any(
            p.exists()
            for p in (
                current_dir.parent.parent.parent / "models" / "severity.pth",
                current_dir.parent.parent / "models" / "severity.pth",
                Path("models/severity.pth").resolve(),
            )
        )

    def predict(self, image_input: Image.Image | bytes) -> Dict[str, Any]:
        """
        Runs Diabetic Retinopathy ICDR severity classification (Levels 0-4).
        """
        if isinstance(image_input, bytes):
            image = Image.open(BytesIO(image_input))
        else:
            image = image_input

        if image.mode != "RGB":
            image = image.convert("RGB")

        if not self.is_loaded or self.model is None:
            return {
                "severity_level": None,
                "severity_name": "Severity Classifier Unavailable",
                "severity_code": "N/A",
                "severity_status": "unavailable",
                "is_severity_available": False,
                "confidence": 0.0,
                "probabilities": {},
                "level_probabilities": {},
                "recommendation": "Severity classifier could not be loaded. Please verify severity.pth checkpoint.",
                "error": self.load_error,
                "model_status": f"Offline: {self.load_error}"
            }

        with INFERENCE_LOCK:
            tensor = preprocess_imagenet_224(image).unsqueeze(0).to(self.device)
            with torch.inference_mode():
                outputs = self.model(tensor)
                probs = torch.softmax(outputs, dim=1)[0]
                pred_level = int(torch.argmax(probs).item())
            del outputs
        probs_cpu = probs.cpu()
        del probs, tensor
        probs = probs_cpu

        conf = float(probs[pred_level].item() * 100)
        info = SEVERITY_CLASS_INFO[pred_level]

        prob_dict = {
            f"Level {i} ({SEVERITY_CLASS_INFO[i]['name']})": round(float(probs[i].item()), 4)
            for i in range(5)
        }
        level_probs = {
            i: round(float(probs[i].item()), 4)
            for i in range(5)
        }

        return {
            "severity_level": pred_level,
            "severity_name": info["name"],
            "severity_code": info["code"],
            "severity_status": "available",
            "is_severity_available": True,
            "confidence": round(conf, 1),
            "probabilities": prob_dict,
            "level_probabilities": level_probs,
            "recommendation": info["clinicalAction"],
            "follow_up": info["followUp"],
            "severity_description": info["description"],
            "is_experimental": True,
            "disclaimer": "Experimental AI model prediction trained on IDRiD ICDR dataset. For clinical screening decision support only; requires specialist confirmation.",
            "model_name": "MobileNetV3-Small Severity Classifier (severity.pth)",
            "model_status": "Active (MobileNetV3-Small: severity.pth)",
            "metrics": self.checkpoint_info
        }


# ============================================================================
# GLOBAL HELPER FUNCTIONS
# ============================================================================

def predict_fundus_quality(image_input: Image.Image | bytes) -> Dict[str, Any]:
    """Model 1: Fundus Image Quality Assessment"""
    return FundusQualityModel.get_instance().predict(image_input)


def predict_dr_lesions(image_input: Image.Image | bytes) -> Dict[str, Any]:
    """Model 2: Diabetic Retinopathy Lesion Detection & Severity Scoring"""
    return DRDetectionModel.get_instance().predict(image_input)


def predict_dr_severity(image_input: Image.Image | bytes) -> Dict[str, Any]:
    """Model 3: Diabetic Retinopathy ICDR Severity Classification"""
    return DRSeverityModel.get_instance().predict(image_input)


def get_models_status() -> Dict[str, Any]:
    """Returns runtime health status for Model 1, Model 2, and Model 3 WITHOUT loading them."""
    m1 = FundusQualityModel._instance
    m2 = DRDetectionModel._instance
    m3 = DRSeverityModel._instance
    return {
        "lazy_loading": True,
        "unload_inactive": UNLOAD_INACTIVE,
        "model_1_quality": {
            "name": "Fundus Quality Classifier (MobileNetV3)",
            "filename": "image processing.pth",
            "is_loaded": bool(m1 and m1.is_loaded),
            "checkpoint_exists": FundusQualityModel.checkpoint_exists(),
            "error": m1.load_error if m1 else None,
            "device": str(m1.device) if m1 else str(DEVICE),
        },
        "model_2_detection": {
            "name": "DR Lesion Detector & Segmenter (UNet-4Ch)",
            "filename": "detection.pth",
            "is_loaded": bool(m2 and m2.is_loaded),
            "checkpoint_exists": DRDetectionModel.checkpoint_exists(),
            "error": m2.load_error if m2 else None,
            "device": str(m2.device) if m2 else str(DEVICE),
            "epoch": m2.checkpoint_info.get("epoch") if m2 else None,
            "best_mean_dice": m2.checkpoint_info.get("best_mean_dice") if m2 else None,
            "metrics": m2.checkpoint_info.get("metrics") if m2 else None,
        },
        "model_3_severity": {
            "name": "DR ICDR Severity Classifier (MobileNetV3)",
            "filename": "severity.pth",
            "is_loaded": bool(m3 and m3.is_loaded),
            "checkpoint_exists": DRSeverityModel.checkpoint_exists(),
            "error": m3.load_error if m3 else None,
            "device": str(m3.device) if m3 else str(DEVICE),
            "val_qwk": m3.checkpoint_info.get("val_qwk") if m3 else None,
            "test_qwk": m3.checkpoint_info.get("test_qwk") if m3 else None,
            "test_accuracy": m3.checkpoint_info.get("test_accuracy") if m3 else None,
        },
    }
