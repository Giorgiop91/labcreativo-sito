#!/usr/bin/env python3
"""Versioni leggere (WebP) delle foto del sito.

Uso, dalla cartella del sito: python3 strumenti/foto.py        (serve Pillow)
Si lancia quando si aggiunge o si sostituisce una foto: crea img/web/<cartella>/<nome>-360.webp, -720 e -1100
per ogni foto richiamata nelle pagine. Le originali restano dove sono: si aprono toccando la foto.
Poi aggiorna.py mette da solo le versioni leggere nelle pagine; una foto senza versione leggera resta in JPG.
"""
import glob, os, re, sys
from PIL import Image, ImageOps

LARGHEZZE = (360, 720, 1100)
nomi = set()
for f in glob.glob('*.html') + glob.glob('strumenti/schede/*.html') + ['strumenti/aggiorna.py']:
    s = open(f, encoding='utf-8').read()
    nomi |= set(re.findall(r'img/(?:foto|locandine|gift-card)/[\w-]+\.jpg', s))
    nomi |= {f'img/foto/{n}.jpg' for n in re.findall(r"'([a-z]+(?:-[a-z0-9]+)+)'", s)}
    nomi |= {f'img/{c}/{n}.jpg' for c, n in re.findall(r'img/web/([\w-]+)/([\w-]+)-\d+\.webp', s)}
fatte = 0
for n in sorted({re.sub(r'-640\.jpg$', '.jpg', x) for x in nomi}):
    if not os.path.exists(n):
        continue
    im = None
    for w in LARGHEZZE:
        d = f"img/web/{n.split('/')[1]}/{os.path.basename(n)[:-4]}-{w}.webp"
        if os.path.exists(d) and os.path.getmtime(d) >= os.path.getmtime(n) and '--tutte' not in sys.argv:
            continue
        im = im or ImageOps.exif_transpose(Image.open(n)).convert('RGB')
        if w > im.width and w != LARGHEZZE[0]:
            if w - im.width > 200 or im.width <= LARGHEZZE[LARGHEZZE.index(w) - 1]:
                continue
        os.makedirs(os.path.dirname(d), exist_ok=True)
        k = min(1, w / im.width)
        im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS).save(d, 'WEBP', quality=78, method=6)
        fatte += 1
print('versioni leggere create:', fatte)
