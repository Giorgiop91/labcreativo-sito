#!/usr/bin/env python3
"""Ferma le modifiche a mano ai file e alle parti di pagina che strumenti/aggiorna.py riscrive ogni notte dal Registro."""
import sys, os, re, json

R = os.path.realpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
try:
    x = json.load(sys.stdin).get('tool_input') or {}
except ValueError:
    sys.exit(0)
p = os.path.realpath(os.path.join(R, x.get('file_path') or ''))
rel = os.path.relpath(p, R)


def ferma(cosa):
    print(f'{cosa} viene riscritto ogni notte dal Registro: correggi il dato nel Registro oppure strumenti/aggiorna.py, poi rilancia lo script.', file=sys.stderr)
    sys.exit(2)


if rel == 'config.json':
    ferma('config.json')
if rel.startswith('img/web' + os.sep):
    print('img/web si crea con strumenti/foto.py: cambia la foto originale e rilancialo.', file=sys.stderr)
    sys.exit(2)
if rel.endswith('.html') and os.sep not in rel and os.path.exists(p):
    s = open(p, encoding='utf-8').read()
    zone = [(m.group(1), m.start(2), m.end(2)) for m in re.finditer(r'<!-- (HOME-CORSI|HOME-WS|SERALI|WS-FATTI)\b[^>]*-->(.*?)<!-- /\1 -->', s, re.S)]
    if 'content' in x:   # pagina riscritta intera: quelle parti devono restare uguali
        for n, a, b in zone:
            if s[a:b] not in x['content']:
                ferma(f'La parte {n} di {rel}')
    for e in x.get('edits') or [x]:
        v = e.get('old_string') or ''
        i = s.find(v) if v else -1
        while i >= 0:
            for n, a, b in zone:
                if i < b and i + len(v) > a:
                    ferma(f'La parte {n} di {rel}')
            i = s.find(v, i + 1) if e.get('replace_all') else -1
