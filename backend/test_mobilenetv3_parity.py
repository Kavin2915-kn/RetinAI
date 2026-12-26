"""Parity tests: pure-PyTorch MobileNetV3-Small vs torchvision.

Guards the runtime rewrite that removed the ``torchvision`` import from the
API process (see ``backend/mobilenetv3.py`` for why). The shipped checkpoints
must load with ``strict=True`` and produce identical logits / preprocessing.
"""

import sys
from pathlib import Path

import numpy as np
import torch
from PIL import Image

sys.path.insert(0, str(Path(__file__).parent))
sys.path.insert(0, str(Path(__file__).parent / "src"))

from backend.mobilenetv3 import mobilenet_v3_small  # noqa: E402
from backend.model_service import (  # noqa: E402
    FundusQualityModel,
    DRSeverityModel,
    preprocess_imagenet_224,
)

MODELS_DIR = Path(__file__).parent / "models"


def _torchvision_model(num_classes: int):
    import torchvision.models as tv_models

    return tv_models.mobilenet_v3_small(weights=None, num_classes=num_classes)


def test_state_dicts_load_strictly():
    for checkpoint_name, num_classes in (("image processing.pth", 2), ("severity.pth", 5)):
        checkpoint = torch.load(MODELS_DIR / checkpoint_name, map_location="cpu")
        state_dict = checkpoint["model_state_dict"] if "model_state_dict" in checkpoint else checkpoint

        ours = mobilenet_v3_small(num_classes=num_classes)
        ours.load_state_dict(state_dict, strict=True)

        theirs = _torchvision_model(num_classes)
        theirs.load_state_dict(state_dict, strict=True)
        print(f"[PASS]: {checkpoint_name} loads strictly into both architectures.")


def test_logits_match_torchvision():
    torch.manual_seed(0)
    for checkpoint_name, num_classes in (("image processing.pth", 2), ("severity.pth", 5)):
        checkpoint = torch.load(MODELS_DIR / checkpoint_name, map_location="cpu")
        state_dict = checkpoint["model_state_dict"] if "model_state_dict" in checkpoint else checkpoint

        ours = mobilenet_v3_small(num_classes=num_classes)
        ours.load_state_dict(state_dict, strict=True)
        ours.eval()

        theirs = _torchvision_model(num_classes)
        theirs.load_state_dict(state_dict, strict=True)
        theirs.eval()

        for _ in range(3):
            x = torch.randn(1, 3, 224, 224)
            with torch.no_grad():
                a = ours(x)
                b = theirs(x)
            max_diff = (a - b).abs().max().item()
            assert max_diff < 1e-5, f"{checkpoint_name}: logits diverge from torchvision ({max_diff})"
        print(f"[PASS]: {checkpoint_name} logits match torchvision (max diff < 1e-5).")


def test_preprocessing_matches_torchvision():
    import torchvision.transforms as tv_transforms

    torchvision_preprocess = tv_transforms.Compose(
        [
            tv_transforms.Resize((224, 224)),
            tv_transforms.ToTensor(),
            tv_transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
        ]
    )

    rng = np.random.default_rng(1234)
    for size in ((224, 224), (512, 512), (640, 480), (97, 131)):
        arr = rng.integers(0, 256, size=(size[1], size[0], 3), dtype=np.uint8)
        image = Image.fromarray(arr, mode="RGB")

        ours = preprocess_imagenet_224(image)
        theirs = torchvision_preprocess(image)

        assert ours.shape == theirs.shape, f"shape mismatch for {size}: {ours.shape} vs {theirs.shape}"
        max_diff = (ours - theirs).abs().max().item()
        assert max_diff < 1e-5, f"preprocessing mismatch for {size}: {max_diff}"
    print("[PASS]: preprocess_imagenet_224 matches torchvision Resize+ToTensor+Normalize.")


def test_model_predictions_unchanged_after_rewrite():
    """Real checkpoints must still produce a valid prediction through model_service."""
    img_path = Path(
        r"C:\Users\DELL\OneDrive\Desktop\Model 2\A. Segmentation\A. Segmentation"
        r"\1. Original Images\b. Testing Set\IDRiD_55.jpg"
    )
    if not img_path.exists():
        print("[SKIP]: local IDRiD test image not available")
        return

    image = Image.open(img_path)

    m1 = FundusQualityModel.get_instance()
    assert m1.is_loaded, f"Model 1 failed to load: {m1.load_error}"
    q = m1.predict(image)
    assert q["class_name"] in ("FUNDUS", "NON_FUNDUS")

    m3 = DRSeverityModel.get_instance()
    assert m3.is_loaded, f"Model 3 failed to load: {m3.load_error}"
    s = m3.predict(image)
    assert s["is_severity_available"] is True
    assert 0 <= s["severity_level"] <= 4
    assert abs(sum(s["level_probabilities"].values()) - 1.0) < 0.01

    print(
        f"[PASS]: Model 1 -> {q['quality']} ({q['class_name']}), "
        f"Model 3 -> Level {s['severity_level']} ({s['severity_name']})"
    )


if __name__ == "__main__":
    print("=" * 80)
    print("MOBILENETV3 PURE-PYTORCH PARITY TESTS (torchvision-free runtime)")
    print("=" * 80)
    test_state_dicts_load_strictly()
    test_logits_match_torchvision()
    test_preprocessing_matches_torchvision()
    test_model_predictions_unchanged_after_rewrite()
    print("=" * 80)
    print("ALL MOBILENETV3 PARITY TESTS PASSED!")
    print("=" * 80)
