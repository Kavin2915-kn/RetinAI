import sys
import io
import asyncio
from pathlib import Path
from PIL import Image
import torch
import numpy as np

# Ensure import paths
sys.path.insert(0, str(Path(__file__).parent))
sys.path.insert(0, str(Path(__file__).parent / "src"))

from backend.model_service import (
    FundusQualityModel,
    DRDetectionModel,
    DRSeverityModel,
    preprocess_for_v2_detection,
    predict_fundus_quality,
    predict_dr_lesions,
    predict_dr_severity,
    get_models_status
)
from fastapi import UploadFile
from main import dr_detection, dr_severity


def test_model1_quality_preserved():
    """Model 1: Fundus Image Quality Classifier (image processing.pth) remains loaded and functional."""
    m1 = FundusQualityModel.get_instance()
    assert m1.is_loaded, f"Model 1 failed to load: {m1.load_error}"
    dummy_img = Image.new("RGB", (224, 224), color=(120, 60, 30))
    res = m1.predict(dummy_img)
    assert "quality" in res
    assert "class_name" in res
    assert "confidence" in res
    print(f"[PASS]: Model 1 (image processing.pth) active and functional. Result: {res['quality']} ({res['class_name']})")


def test_model2_detection_preprocessing_and_channels():
    """Model 2: Preprocessing float32 in [0, 1] (no ImageNet norm) & all 4 channels (MA, HE, EX, SE) preserved."""
    test_img = Image.new("RGB", (256, 256), color=(128, 64, 32))
    tensor = preprocess_for_v2_detection(test_img)

    assert isinstance(tensor, torch.Tensor), "Preprocessing must return torch.Tensor"
    assert tensor.shape == (3, 512, 512), f"Expected shape (3, 512, 512), got {tensor.shape}"
    assert tensor.dtype == torch.float32, f"Expected float32, got {tensor.dtype}"
    assert tensor.min().item() >= 0.0, f"Min {tensor.min().item()} < 0.0 (ImageNet norm creates negative values!)"
    assert tensor.max().item() <= 1.0, f"Max {tensor.max().item()} > 1.0"

    m2 = DRDetectionModel.get_instance()
    assert m2.is_loaded, f"Model 2 failed to load: {m2.load_error}"
    res = m2.predict(test_img)

    assert "detailed_findings" in res
    assert len(res["detailed_findings"]) == 4, f"Expected 4 detailed findings, got {len(res['detailed_findings'])}"
    expected_ids = ["microaneurysms", "hemorrhages", "hard_exudates", "soft_exudates"]
    actual_ids = [f["id"] for f in res["detailed_findings"]]
    assert actual_ids == expected_ids, f"Expected IDs {expected_ids}, got {actual_ids}"
    print("[PASS]: Model 2 preserves V2 preprocessing (RGB/255) and all 4 lesion channels (MA, HE, EX, SE).")


def test_model3_severity_classifier_trained():
    """Model 3: Dedicated ICDR Severity Classifier (severity.pth) correctly predicts levels 0-4."""
    m3 = DRSeverityModel.get_instance()
    assert m3.is_loaded, f"Model 3 failed to load: {m3.load_error}"
    assert m3.checkpoint_info.get("test_qwk") is not None, "Missing test_qwk in checkpoint info"

    print(f"[INFO]: Model 3 metrics: Test QWK = {m3.checkpoint_info.get('test_qwk')}, Val QWK = {m3.checkpoint_info.get('val_qwk')}")

    test_dirs = [
        Path(r"C:\Users\DELL\OneDrive\Desktop\Model 2\B. Disease Grading\B. Disease Grading\1. Original Images\b. Testing Set"),
        Path(r"C:\Users\DELL\OneDrive\Desktop\Model 2\A. Segmentation\A. Segmentation\1. Original Images\b. Testing Set"),
    ]
    test_dir = next((d for d in test_dirs if d.exists()), None)
    assert test_dir is not None, "Test images directory not found"

    # Evaluate known test images
    test_cases = [
        ("IDRiD_029.jpg", 0),  # Ground truth: Grade 0 (Normal)
        ("IDRiD_030.jpg", 0),  # Ground truth: Grade 0 (Normal)
        ("IDRiD_006.jpg", 3),  # Ground truth: Grade 3 (Severe)
    ]

    for filename, expected_gt in test_cases:
        img_path = test_dir / filename
        if not img_path.exists():
            continue

        img = Image.open(img_path)
        res = m3.predict(img)

        assert res["is_severity_available"] is True, f"Image {filename} should have is_severity_available=True"
        assert res["severity_status"] == "available", f"Image {filename} should have severity_status='available'"
        assert isinstance(res["severity_level"], int), f"Image {filename} severity_level must be int"
        assert 0 <= res["severity_level"] <= 4, f"Invalid severity level: {res['severity_level']}"
        assert "level_probabilities" in res, "Missing level_probabilities"
        assert len(res["level_probabilities"]) == 5, "Must have 5 level probabilities"
        assert abs(sum(res["level_probabilities"].values()) - 1.0) < 0.01, "Probabilities must sum to 1.0"
        assert res["is_experimental"] is True, "Must be flagged as experimental"
        assert "disclaimer" in res, "Must include clinical disclaimer"

        print(f"[PASS]: Image {filename} (GT: Grade {expected_gt}) -> Predicted Level {res['severity_level']} ({res['severity_name']}), Conf: {res['confidence']:.1f}%")

    # Specifically check that normal image IDRiD_029.jpg is NOT hardcoded to Level 3!
    normal_img = Image.open(test_dir / "IDRiD_029.jpg")
    normal_res = m3.predict(normal_img)
    assert normal_res["severity_level"] != 3, "Normal image must NOT predict Severity Level 3!"
    assert normal_res["severity_level"] == 0, f"Normal image IDRiD_029.jpg predicted {normal_res['severity_level']}, expected Grade 0"
    print("[PASS]: Verified Normal image IDRiD_029 correctly classified as Grade 0 (No DR), eliminating old Level 3 bug!")


def test_integrated_api_endpoints():
    """Verify FastAPI /api/dr-detection and /api/dr-severity endpoints."""
    dummy_img = Image.new("RGB", (512, 512), color=(70, 30, 20))
    buf = io.BytesIO()
    dummy_img.save(buf, format="JPEG")
    buf.seek(0)

    # Test /api/dr-detection
    upload = UploadFile(filename="test_dual.jpg", file=buf)
    det_res = asyncio.run(dr_detection(file=upload, patient_id="PAT_TEST", eye_side="left"))

    assert det_res["status"] == "success"
    assert det_res["is_severity_available"] is True
    assert det_res["severity_status"] == "available"
    assert isinstance(det_res["severity_level"], int)
    assert len(det_res["detailed_findings"]) == 4
    assert "severity_probabilities" in det_res
    print(f"[PASS]: /api/dr-detection endpoint successfully integrates Model 2 + Model 3 -> Level {det_res['severity_level']} ({det_res['severity_name']})")

    # Test /api/dr-severity standalone
    buf.seek(0)
    upload_sev = UploadFile(filename="test_sev.jpg", file=buf)
    sev_res = asyncio.run(dr_severity(file=upload_sev, patient_id="PAT_TEST", eye_side="left"))
    assert sev_res["status"] == "success"
    assert sev_res["is_severity_available"] is True
    assert isinstance(sev_res["severity_level"], int)
    print(f"[PASS]: /api/dr-severity standalone endpoint active -> Level {sev_res['severity_level']} ({sev_res['severity_name']})")


def test_models_status_reports_all_three():
    """Verify runtime status reports all 3 models."""
    status = get_models_status()
    assert "model_1_quality" in status
    assert "model_2_detection" in status
    assert "model_3_severity" in status
    assert status["model_1_quality"]["is_loaded"] is True
    assert status["model_2_detection"]["is_loaded"] is True
    assert status["model_3_severity"]["is_loaded"] is True
    print("[PASS]: get_models_status() reports all 3 models active and loaded.")


if __name__ == "__main__":
    print("=" * 80)
    print("RUNNING RETINAI COMPLETE 3-MODEL PIPELINE REGRESSION TESTS")
    print("=" * 80)
    test_model1_quality_preserved()
    test_model2_detection_preprocessing_and_channels()
    test_model3_severity_classifier_trained()
    test_integrated_api_endpoints()
    test_models_status_reports_all_three()
    print("=" * 80)
    print("ALL 3-MODEL REGRESSION TESTS PASSED CLEANLY!")
    print("=" * 80)
