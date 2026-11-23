"""Greyscale and deuteranopia (Machado 2009, severity 1.0, applied in linear RGB) copies of an image.
usage: python barbara_cvd.py in.png out_prefix"""
import sys
import numpy as np
from PIL import Image

im = np.asarray(Image.open(sys.argv[1]).convert("RGB"), float) / 255
lin = np.where(im <= 0.04045, im / 12.92, ((im + 0.055) / 1.055) ** 2.4)
M = np.array([[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]])
d = np.clip(lin @ M.T, 0, 1)
d = np.where(d <= 0.0031308, d * 12.92, 1.055 * d ** (1 / 2.4) - 0.055)
Image.fromarray((d * 255).astype(np.uint8)).save(sys.argv[2] + "_deuteranopia.png")
Image.open(sys.argv[1]).convert("L").save(sys.argv[2] + "_grey.png")
