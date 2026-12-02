#!/usr/bin/env python3
"""Fabrique un faux scan à partir d'un PDF vectoriel : rend en bitmap (pdftoppm), applique rotation légère, distorsion d'échelle (sx, sy), flou, bruit, ombre, JPEG,
puis réécrit un PDF image seule (sans texte). Usage : planvec-scan.py in.pdf out.pdf dpi [rot_deg] [niveau_bruit 0-3] [sx] [sy]"""
import sys, subprocess, tempfile, os, random
import numpy as np
from PIL import Image, ImageFilter
src, dst, dpi = sys.argv[1], sys.argv[2], int(sys.argv[3])
rot = float(sys.argv[4]) if len(sys.argv) > 4 else 0.0
bruit = int(sys.argv[5]) if len(sys.argv) > 5 else 0
sx = float(sys.argv[6]) if len(sys.argv) > 6 else 1.0
sy = float(sys.argv[7]) if len(sys.argv) > 7 else 1.0
d = tempfile.mkdtemp()
subprocess.run(['pdftoppm', '-r', str(dpi), '-gray', '-png', src, d + '/p'], check=True)
f = [x for x in os.listdir(d) if x.endswith('.png')][0]
im = Image.open(d + '/' + f).convert('L')
rng = np.random.default_rng(42)
if rot:
    im = im.rotate(rot, resample=Image.BICUBIC, fillcolor=255, expand=False)
if sx != 1.0 or sy != 1.0:                                              # distorsion d'échelle du scanner (ancrage en haut à gauche)
    W0, H0 = im.size
    im2 = im.resize((max(1, round(W0 * sx)), max(1, round(H0 * sy))), Image.BICUBIC)
    c = Image.new('L', (W0, H0), 255); c.paste(im2, (0, 0)); im = c
if bruit >= 1:
    im = im.filter(ImageFilter.GaussianBlur(0.6 + 0.3 * bruit))
a = np.asarray(im).astype(np.float32)
if bruit >= 1:
    h, w = a.shape
    yy, xx = np.mgrid[0:h, 0:w]
    a = a * (1.0 - 0.10 * bruit * (xx / w * 0.6 + yy / h * 0.4))       # ombre de scanner (dégradé)
    a += rng.normal(0, 4 * bruit, a.shape)                                # bruit
    m = rng.random(a.shape) < 0.0008 * bruit                              # poussières
    a[m] = 0
a = np.clip(a, 0, 255).astype(np.uint8)
Image.fromarray(a, 'L').save(dst, 'PDF', resolution=dpi, quality=75)
