#!/usr/bin/env python3
"""Controlli del sito che non hanno bisogno del Registro. Li lancia GitHub a ogni pubblicazione; a mano:

    python3 -I strumenti/verifica.py .

Con --json stampa {"pagine", "errori"}: lo usa il giro di notte per mostrarli nel Registro (config/sito.verifica).
Stampa gli errori ed esce con 1 se ce n'e' almeno uno. Solo libreria standard, piu' node se c'e'.
Il confronto con i dati del Registro lo fa invece controlla.py.
"""
import sys, os, re, json, glob, shutil, subprocess
from html.parser import HTMLParser
from urllib.parse import unquote, urlparse

ARG = [a for a in sys.argv[1:] if a != '--json']
R = os.path.abspath(ARG[0] if ARG else '.')
SITO = 'https://www.labcreativo.it/'
err = []


class Pagina(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.link, self.id, self.h1, self.ld, self._ld = [], [], 0, [], False

    def handle_starttag(self, tag, at):
        a = {k: v or '' for k, v in at}
        if a.get('id'):
            self.id.append(a['id'])
        self.h1 += tag == 'h1'
        self._ld = tag == 'script' and a.get('type') == 'application/ld+json'
        if self._ld:
            self.ld.append('')
        if tag in ('a', 'link', 'img', 'script', 'source', 'video'):
            for k in ('href', 'src', 'poster'):
                if a.get(k) and a.get('rel') != 'canonical':
                    self.link.append(a[k])
            self.link += [x.split()[0] for x in re.split(r',\s+', a.get('srcset', '')) if x.strip()]

    def handle_endtag(self, tag):
        self._ld = self._ld and tag != 'script'

    def handle_data(self, d):
        if self._ld:
            self.ld[-1] += d


testi, P = {}, {}
for f in sorted(glob.glob(os.path.join(R, '*.html'))):
    n = os.path.basename(f); testi[n] = open(f, encoding='utf-8').read()
    P[n] = Pagina(); P[n].feed(testi[n])
rinvio = {n for n, t in testi.items() if re.search(r'http-equiv="refresh"', t, re.I)}   # pagine che portano altrove

for n in ('index.html', 'corsi.html', 'workshop.html', 'prenota.html', 'contatti.html'):
    if n not in testi:
        err.append(f'manca la pagina {n}')
if '<div class="settimana">' not in testi.get('index.html', ''):
    err.append("index.html: manca l'orario settimanale")

versioni, rotti = {}, {}
for n, t in testi.items():
    p = P[n]
    if n not in rinvio:
        if len(t) < 2500 or '</html>' not in t[-200:]:
            err.append(f'{n}: pagina vuota o tagliata')
        if not p.h1:
            err.append(f'{n}: manca il titolo principale')
        if not re.search(r'<title>[^<]{5,}</title>', t):
            err.append(f'{n}: manca il titolo per Google')
    for i in sorted({i for i in p.id if p.id.count(i) > 1}):
        err.append(f'{n}: id ripetuto «{i}»')
    for j in p.ld:
        try:
            json.loads(j)
        except ValueError:
            err.append(f'{n}: dati per Google non validi')
    for f, v in re.findall(r'(?:href|src)="/?((?:style\.css|main\.js|ux\.js|gift\.js|crea-gift\.js))(?:\?v=([\w.-]+))?"', t):
        versioni.setdefault(f, {}).setdefault(v, []).append(n)
    for l in dict.fromkeys(p.link):
        if l.startswith(SITO):
            l = l[len(SITO):] or 'index.html'
        u = urlparse(l)
        if u.scheme or u.netloc:
            continue
        via = unquote(u.path).lstrip('/') or ('index.html' if u.path == '/' else n)
        if not os.path.exists(os.path.join(R, via)):
            rotti.setdefault(via, []).append(n)
        elif u.fragment and via in P and via not in rinvio and unquote(u.fragment) not in P[via].id and f'data-f="{u.fragment}"' not in testi[via]:   # data-f = filtri della gallery
            err.append(f'{n}: collegamento a «{via}#{u.fragment}», punto che non esiste')
for f, v in rotti.items():   # una voce sola per ogni file che manca
    v = list(dict.fromkeys(v))
    err.append(f'{f}: non esiste, ma ci portano {len(v)} pagine ({", ".join(v[:4])}{"…" if len(v) > 4 else ""})' if len(v) > 1 else f'{v[0]}: collegamento a «{f}», che non esiste')
# ogni workshop in programma deve stare anche nei dati per Google (il 24/12/2026 erano spariti senza che nessuno se ne accorgesse)
ws = testi.get('workshop.html', '')
prog = len(re.findall(r'<article class="ws[^>]* data-ws="', ws))
ev = len(re.findall(r'"@type":\s*"Event"', ws))
if prog != ev:
    err.append(f'workshop.html: {prog} workshop in programma ma {ev} nei dati per Google')
for f, v in versioni.items():
    if len(v) > 1:
        err.append(f'{f}: numero ?v= diverso tra le pagine ({", ".join(f"{k or chr(45)}: {len(x)}" for k, x in v.items())})')

try:
    if not isinstance(json.load(open(os.path.join(R, 'config.json'), encoding='utf-8')), dict):
        err.append('config.json: contenuto non valido')
except (OSError, ValueError) as e:
    err.append(f'config.json: non si legge ({e})')

for u in re.findall(r'<loc>([^<]+)</loc>', open(os.path.join(R, 'sitemap.xml'), encoding='utf-8').read()):
    n = u.replace(SITO, '') or 'index.html'
    if n not in testi:
        err.append(f'sitemap.xml: pagina {n} che non esiste')
    elif re.search(r'name="robots" content="[^"]*noindex', testi[n]):
        err.append(f'sitemap.xml: {n} e\' nascosta a Google')

# ogni cartolina deve dire a gift.js se ha righe da compilare (il 29/12/2026 le Gift Card dei corsi uscivano con Per, Valore… vuoti)
gj = open(os.path.join(R, 'gift.js'), encoding='utf-8').read() if os.path.exists(os.path.join(R, 'gift.js')) else ''
for m in sorted(set(re.findall(r'data-src="img/gift-card/([^"]+)"', testi.get('crea-gift-card.html', '')))):
    if not m.startswith('gift-card-corso-') and not re.search(r"'%s'(?::\{l:|[,\]])" % re.escape(m), gj[gj.find('var FRONTE'):gj.find('function righe')]):
        err.append(f'crea-gift-card.html: la cartolina «{m}» non è in FRONTE né in SENZA_RIGHE di gift.js: le sue righe resterebbero vuote')

if shutil.which('node'):
    for f in sorted(glob.glob(os.path.join(R, '*.js'))):
        r = subprocess.run(['node', '--check', f], capture_output=True, text=True)
        if r.returncode:
            err.append(f'{os.path.basename(f)}: errore nel codice ({(r.stderr.strip().splitlines() or [""])[-1][:120]})')
for f in glob.glob(os.path.join(R, 'strumenti', '*.py')):
    try:
        compile(open(f, encoding='utf-8').read(), f, 'exec')
    except SyntaxError as e:
        err.append(f'{os.path.basename(f)}: errore nel codice (riga {e.lineno})')

err = list(dict.fromkeys(err))
if '--json' in sys.argv:
    print(json.dumps({'pagine': len(testi), 'errori': err}, ensure_ascii=False))
    sys.exit(0)
su_github = os.environ.get('GITHUB_ACTIONS') == 'true'
for e in err:
    print(('::error::' if su_github else '- ') + e)
print(f'{len(testi)} pagine controllate, ' + (f'{len(err)} errori' if err else 'tutto a posto'))
sys.exit(bool(err))
