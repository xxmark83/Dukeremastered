"""Compare the stable menu composition and catch blank encounter renders."""
from pathlib import Path
from PIL import Image, ImageChops, ImageStat

for name in ("menu", "mobile"):
    actual = Image.open(f"test-results/{name}.png").convert("RGB")
    reference = Image.open(f"tests/baselines/{name}.png").convert("RGB")
    sample = actual.resize(reference.size, Image.Resampling.LANCZOS)
    difference = ImageStat.Stat(ImageChops.difference(sample, reference)).mean
    assert max(difference) < 9, f"{name} changed by {difference} RGB levels"

frame = Image.open("test-results/encounter.png").convert("RGB")
crop = frame.crop((frame.width // 7, frame.height // 6, frame.width * 6 // 7, frame.height * 5 // 6))
assert max(ImageStat.Stat(crop).stddev) > 18, "Encounter frame lost its scene contrast"
print("Desktop and mobile menu baselines and encounter contrast passed.")

combined = Path("test-results/effect-all.png")
if combined.exists():
    image = Image.open(combined).convert("RGB")
    center = image.crop((image.width//8, image.height//5, image.width*7//8, image.height*4//5))
    assert max(ImageStat.Stat(center).stddev) > 18, "Combined cinematic pass lost scene detail"
