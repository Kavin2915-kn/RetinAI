import sys
from pathlib import Path
from PIL import Image

sys.path.insert(0, str(Path(__file__).parent))
sys.path.insert(0, str(Path(__file__).parent / "src"))

# Import backend model services
from backend.model_service import (
    predict_dr_lesions,
    predict_fundus_quality,
    DRDetectionModel,
    FundusQualityModel,
)

test_dir = Path(r"C:\Users\DELL\OneDrive\Desktop\Model 2\A. Segmentation\A. Segmentation\1. Original Images\b. Testing Set")
test_images = ["IDRiD_55.jpg", "IDRiD_56.jpg", "IDRiD_57.jpg"]
total_pixels = 512 * 512  # 262,144

print("=" * 80)
print("MODEL 2 INFERENCE VALIDATION ON 3 RETINAL IMAGES")
print("=" * 80)

for img_name in test_images:
    img_path = test_dir / img_name
    if not img_path.exists():
        print(f"Error: {img_path} not found!")
        continue

    img = Image.open(img_path)
    res = predict_dr_lesions(img)
    m1_res = predict_fundus_quality(img)

    print(f"\n>>> IMAGE: {img_name} (Dimensions: {img.size[0]}x{img.size[1]})")
    print(f"Model 1 Quality Check: {m1_res['quality']} ({m1_res['class_name']}, confidence: {m1_res['confidence']}%)")
    print(f"Model 2 Severity: Level {res['severity_level']} ({res['severity_name']}), Overall Confidence: {res['confidence']}%")
    print()
    print(f"{'Channel / Lesion':<22} | {'Detected':<12} | {'Active Pixels':<14} | {'Pixel Pct':<10} | {'Max Prob':<10} | {'Threshold':<10}")
    print("-" * 88)

    for f in res["detailed_findings"]:
        det_str = "Detected" if f["detected"] else "Not Detected"
        pct = (f["active_pixels"] / total_pixels) * 100
        print(f"{f['name'] + ' (' + f['code'] + ')':<22} | {det_str:<12} | {f['active_pixels']:<14} | {pct:>8.2f}% | {f['max_probability']:>10.4f} | {f['threshold']:>10.2f}")

    he_finding = [f for f in res["detailed_findings"] if f["code"] == "HE"][0]
    he_pct = (he_finding["active_pixels"] / total_pixels) * 100
    print(f"HE Pixel Activation: {he_pct:.2f}% (Previously with ImageNet norm was ~99%)")
    print("=" * 88)

# Validate FastAPI endpoint function directly
print("\n" + "=" * 80)
print("FASTAPI /api/dr-detection ENDPOINT & RESPONSE STRUCTURE VALIDATION")
print("=" * 80)
import asyncio
from fastapi import UploadFile
import io

test_img_path = test_dir / "IDRiD_57.jpg"
with open(test_img_path, "rb") as f:
    img_bytes = f.read()

from main import dr_detection

upload_file = UploadFile(filename="IDRiD_57.jpg", file=io.BytesIO(img_bytes))
res_api = asyncio.run(dr_detection(file=upload_file, patient_id="TEST_P001", eye_side="right"))

print(f"Status: {res_api['status']}")
print("Findings keys:", list(res_api["findings"].keys()))
print(f"Detailed findings count: {len(res_api['detailed_findings'])}")
for item in res_api["detailed_findings"]:
    print(f"  * {item['id']} ({item['code']}): detected={item['detected']}, pixels={item['active_pixels']}, max_prob={item['max_probability']}, thresh={item['threshold']}, regions={len(item['attention_regions'])}")

