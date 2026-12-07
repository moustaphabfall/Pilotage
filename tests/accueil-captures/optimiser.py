"""Réduit les captures brutes : largeur 1600 px, WebP qualité 80 et repli PNG en 256 couleurs, chacune sous 250 Ko.
Usage : python3 tests/accueil-captures/optimiser.py <dossier brut> <dossier de sortie>"""
import sys, os
from PIL import Image
src, out = sys.argv[1], sys.argv[2]; os.makedirs(out, exist_ok=True)
NOMS = {'espace':'espace-graphique','planning':'planning','bureau':'fiche-de-calcul','fiche':'fiche-ouvrage'}
for k, nom in NOMS.items():
    im = Image.open(os.path.join(src, k+'.png')).convert('RGB')
    fb = os.path.join(src, k+'-b.png')
    if os.path.exists(fb):
        b2 = Image.open(fb).convert('RGB'); g = 40
        c = Image.new('RGB', (im.size[0], im.size[1]+g+b2.size[1]), 'white'); c.paste(im, (0, 0)); c.paste(b2, (0, im.size[1]+g)); im = c
    w, h = im.size
    if w > 1600: im = im.resize((1600, round(h*1600/w)), Image.LANCZOS)
    im.save(os.path.join(out, nom+'.webp'), 'WEBP', quality=80, method=6)
    q = 80
    while True:
        p = im.quantize(colors=256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
        p.save(os.path.join(out, nom+'.png'), optimize=True)
        if os.path.getsize(os.path.join(out, nom+'.png')) <= 250*1024 or im.size[0] < 1000: break
        im = im.resize((int(im.size[0]*.93), int(im.size[1]*.93)), Image.LANCZOS)
    print(nom, im.size, os.path.getsize(os.path.join(out, nom+'.webp'))//1024, 'Ko webp', os.path.getsize(os.path.join(out, nom+'.png'))//1024, 'Ko png')
