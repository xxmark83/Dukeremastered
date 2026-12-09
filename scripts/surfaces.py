"""Bake approximate height, roughness and crevice occlusion from authored albedo."""
from PIL import Image, ImageFilter
import numpy as np
from pathlib import Path
art = Path(__file__).resolve().parents[1] / "public" / "art"
image = Image.open(art / "materials.webp").convert("L")
value = np.asarray(image).astype(float) / 255
wide = np.asarray(image.filter(ImageFilter.GaussianBlur(6))).astype(float) / 255
height = np.clip(.45 + (value-wide)*1.6 + (value-.4)*.3, .04, .96)
occlusion = np.clip(1-np.maximum(wide-value,0)*1.45,.55,1)
roughness = np.clip(.50+(value-.4)*.6+(height-.5)*.24,.16,.89)
packed = np.stack((roughness,occlusion,height),axis=2)
Image.fromarray(np.uint8(packed*255)).save(art / "surface-properties.webp",lossless=True)
