from pathlib import Path
from PIL import Image
import sys

sys.path.insert(0, ".")
sys.path.insert(0, "src")
from backend.model_service import DRDetectionModel, preprocess_for_v2_detection
import torch

test_dir = Path(r"C:\Users\DELL\OneDrive\Desktop\Model 2\B. Disease Grading\B. Disease Grading\1. Original Images\b. Testing Set")
m2 = DRDetectionModel.get_instance()

print("=" * 80)
print("INSPECTING RAW MODEL OUTPUTS ON NORMAL AND DISEASED IMAGES")
print("=" * 80)

for name, grade_label in [
    ("IDRiD_029.jpg", "Grade 0: Normal / No DR"),
    ("IDRiD_030.jpg", "Grade 0: Normal / No DR"),
    ("IDRiD_037.jpg", "Grade 0: Normal / No DR"),
    ("IDRiD_063.jpg", "Grade 1: Mild NPDR"),
    ("IDRiD_008.jpg", "Grade 2: Moderate NPDR"),
    ("IDRiD_006.jpg", "Grade 3: Severe NPDR"),
    ("IDRiD_001.jpg", "Grade 4: Proliferative DR"),
]:
    img_path = test_dir / name
    if not img_path.exists():
        print(f"{name} not found")
        continue
    img = Image.open(img_path)
    res = m2.predict(img)
    print(f"\n--- {name} (Ground Truth: {grade_label}) ---")
    print(f"Current Severity Output: Level {res.get('severity_level')} - {res.get('severity_name')}")
    print(f"Findings: {res.get('findings')}")
    for f in res["detailed_findings"]:
        print(f"  {f['code']} ({f['name']}): detected={f['detected']}, active_pixels={f['active_pixels']} ({f['active_pixels']/(512*512)*100:.2f}%), max_prob={f['max_probability']:.4f}")
