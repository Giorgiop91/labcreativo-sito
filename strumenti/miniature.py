#!/usr/bin/env python3
"""Versioni leggere (640 px di larghezza) delle foto e delle locandine, per le griglie dove l'immagine
si vede piccola (collage della home, gallery, diario del Lab). Le foto originali non vengono toccate:
la foto intera resta per le pagine e per l'ingrandimento (lightbox).

Uso:  python3 strumenti/miniature.py        (crea le miniature mancanti e aggiorna le pagine)
Da rilanciare quando si aggiungono foto nuove: crea solo quelle che mancano."""
import glob, os, re, sys
from PIL import Image

RADICE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LARG = 640
CARTELLE = ['img/foto', 'img/locandine']
# contenitori in cui la foto si vede piccola, con la larghezza a cui si vede (per il browser)
CONTESTI = [
    (r'<div class="collage locs">', '</div>\n', '(max-width:700px) 50vw, 25vw'),
    (r'<div class="masonry"', '</div>\n</section>', '(max-width:700px) 50vw, 25vw'),
    (r'<div class="feed">', '</div>\n', '(max-width:700px) 50vw, 25vw'),
]


def mini(src):
    b, e = os.path.splitext(src)
    return b + '-640' + e


def crea_miniature():
    n = 0
    for c in CARTELLE:
        for f in sorted(glob.glob(os.path.join(RADICE, c, '*.jpg'))):
            if f.endswith('-640.jpg'):
                continue
            m = mini(f)
            if os.path.exists(m) and os.path.getmtime(m) >= os.path.getmtime(f):
                continue
            im = Image.open(f)
            if im.width <= LARG + 60:
                continue
            im = im.convert('RGB').resize((LARG, round(im.height * LARG / im.width)), Image.LANCZOS)
            im.save(m, 'JPEG', quality=88, optimize=True, progressive=True)
            n += 1
    return n


def aggiorna_pagine():
    tocchi = 0
    for p in glob.glob(os.path.join(RADICE, '*.html')):
        s = open(p, encoding='utf-8').read()
        o = s
        for apri, _chiudi, sizes in CONTESTI:
            for ini in reversed([m.start() for m in re.finditer(apri, s)]):
                # tutto il blocco fino alla fine della sezione
                fine = s.find('</section>', ini)
                blocco = s[ini:fine]

                def sost(mm):
                    tag, src = mm.group(0), mm.group(1)
                    if 'srcset=' in tag:
                        return tag
                    piccola = mini(src)
                    if not os.path.exists(os.path.join(RADICE, piccola)):
                        return tag
                    w = Image.open(os.path.join(RADICE, src)).width
                    return tag.replace('src="' + src + '"', 'src="' + src + '" srcset="' + piccola + ' 640w, ' + src + ' ' + str(w) + 'w" sizes="' + sizes + '"', 1)

                nuovo = re.sub(r'<img [^>]*src="(img/(?:foto|locandine)/[^"]+?(?<!-640)\.jpg)"[^>]*>', sost, blocco)
                s = s[:ini] + nuovo + s[fine:]
        if s != o:
            open(p, 'w', encoding='utf-8').write(s)
            tocchi += 1
    return tocchi


if __name__ == '__main__':
    print('miniature create:', crea_miniature())
    print('pagine aggiornate:', aggiorna_pagine())
