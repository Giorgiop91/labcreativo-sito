#!/usr/bin/env python3
"""Confronta le pagine del sito con i dati del Registro e dice solo cio' che non torna.

    python3 -I strumenti/controlla.py . corsi.json workshop.json sito.json [AAAA-MM-GG]

Si lancia dopo aggiorna.py, con gli stessi file. Non cambia nulla: stampa {"voci": [{"k", "l", "t", "dove"}]}, che il compito
notturno scrive in config/sito.controllo; l'app Registro le mostra in Controlli e in Report -> Sito web.
k = nome fisso della segnalazione (resta uguale finche' il problema e' lo stesso), l = bad (dato sbagliato) | warn (manca qualcosa) | info.
"""
import sys, os, re, json, html, importlib.util
import datetime as dt

_sp = importlib.util.spec_from_file_location('aggiorna', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'aggiorna.py'))
sys.dont_write_bytecode = True
A = importlib.util.module_from_spec(_sp)
_sp.loader.exec_module(A)

MES = '|'.join(A.MESI)
SENZA_DATI = ('privacy.html', 'cookie.html', '404.html', 'regalo.html')  # pagine senza orari, prezzi o date da controllare


def testo(s, carte=False):
    """testo che si legge nella pagina, senza menu, piede, moduli e schede degli altri corsi"""
    # data-libero = numeri che non vengono dal Registro (es. costo indicativo dei materiali)
    s = re.sub(r'<span data-libero>.*?</span>|<!--.*?-->|<script.*?</script>|<style.*?</style>|<svg.*?</svg>|<select.*?</select>|<nav.*?</nav>|<footer.*?</footer>|<header.*?</header>', ' ', s, flags=re.S)
    if not carte:
        s = re.sub(r'<a class="card-c".*?</a>', ' ', s, flags=re.S)
    s = re.sub(r'<(p|li|section|figure)\b[^>]*\shidden\b[^>]*>.*?</\1>', ' ', s, flags=re.S)
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s)))


def intorno(t, m, n=38):
    a, b = max(0, m.start() - n), min(len(t), m.end() + n)
    x = t[a:b]
    if a:
        x = x[x.find(' ') + 1:]
    if b < len(t):
        x = x[:x.rfind(' ')]
    return x.strip()


def main():
    cart, fc, fw, fs = sys.argv[1:5]
    oggi = A.d(sys.argv[5]) if len(sys.argv) > 5 else dt.date.today()
    corsi = json.load(open(fc, encoding='utf-8')).get('lista', [])
    wsl = json.load(open(fw, encoding='utf-8'))
    sito = json.load(open(fs, encoding='utf-8'))
    A.FASCE_OFF.update(sito.get('fasceOff') or {})
    A.OCCUPATI.update(sito.get('occupati') or {})
    testi = sito.get('testi') or {}
    voci, visti = [], set()

    def add(k, l, t, dove=''):
        if k not in visti:
            visti.add(k)
            voci.append({'k': k[:120], 'l': l, 't': t[:300], 'dove': dove})

    leggi = lambda n: open(os.path.join(cart, n), encoding='utf-8').read()
    pagine = sorted(f for f in os.listdir(cart) if f.endswith('.html'))

    # ---------- dati validi oggi ----------
    spenti = {n for n, v in (sito.get('corsi') or {}).items() if isinstance(v, dict) and v.get('on') is False}
    attivi, maestre = {}, {}
    for c in corsi:
        for f in c.get('fasce') or []:
            for x in [f] + list(f.get('storico') or []):
                n = (x.get('insegnante') or '').split(' ')[0]
                if len(n) > 2:
                    maestre.setdefault(n, set())
        if (c.get('chiuso') and str(c['chiuso'])[:10] <= oggi.isoformat()) or c.get('nome') in spenti:
            continue
        fa = A.fasce_attive(c, oggi)
        if fa:
            attivi[c['nome']] = fa
            for x in fa:
                if len(x['ins'].split(' ')[0]) > 2:
                    maestre.setdefault(x['ins'].split(' ')[0], set()).add(c['nome'])
    wss = [{'id': w['id'], **w['data']} for w in wsl if w['data'].get('data') and not w['data'].get('annullato') and A.d(w['data']['data']) >= oggi
           and ((sito.get('workshop') or {}).get(w['id']) or {}).get('on') is not False]
    listino = (sito.get('listino') or {}).get('corsi') or {}
    prezzi = {n: {float(v.get('prezzo') or 0) for v in (listino.get(n) or {}).get('voci') or [] if isinstance(v, dict)} - {0.0} for n in listino}
    lezioni = {n: {int(x) for v in (listino.get(n) or {}).get('voci') or [] for x in re.findall(r'(\d+) (?:lezioni|incontri)', str(v.get('voce') or ''))} for n in listino}
    ws_pz = {float(w['prezzo']) for w in wss if w.get('prezzo') not in (None, '')}
    ws_ore = {(w.get('inizio'), w.get('fine')) for w in wss}
    tutte_ore = {(x['i'], x['f']) for fa in attivi.values() for x in fa} | ws_ore
    tutti_pz = set().union(ws_pz, *(prezzi.get(n, set()) for n in attivi)) if attivi else ws_pz
    tutte_lez = set().union(*(lezioni.get(n, set()) for n in attivi)) if attivi else set()
    date = {A.d(w['data']) for w in wss} | {x['dal'] for fa in attivi.values() for x in fa if x['dal']}
    di = {v[0]: n for n, v in A.CORSI.items()}
    nome_pag = lambda f: A.CORSI[di[f]][2] if f in di else {'index.html': 'Home', 'corsi-serali-roma.html': 'Corsi serali'}.get(f, f[:-5].replace('-', ' ').capitalize())

    # ---------- testo delle pagine contro il Registro ----------
    for f in pagine:
        grezzo = leggi(f)
        if 'http-equiv="refresh"' in grezzo:
            continue
        P = nome_pag(f)
        for x in set(re.findall(r'(?:src|data-img|data-loc)="(img/[^"?]+)"', grezzo)):
            if not os.path.exists(os.path.join(cart, x)):
                add(f'foto|{f}|{x}', 'warn', f'{P}: manca la foto {os.path.basename(x)}', f)
        for x in set(re.findall(r'href="([\w-]+\.html)(?:[?#][^"]*)?"', grezzo)):
            if x not in pagine:
                add(f'link|{f}|{x}', 'bad', f'{P}: un collegamento porta a una pagina che non esiste ({x})', f)
        for x in set(re.findall(r'wa\.me/(\d+)|tel:\+?(\d+)', grezzo)):
            n = x[0] or x[1]
            if n not in (A.WA, A.WA[2:]):
                add(f'tel|{f}|{n}', 'bad', f'{P}: c’è un numero di telefono diverso da quello del Lab ({n})', f)
        if f in SENZA_DATI:
            continue
        nome = di.get(f)
        if nome and nome not in attivi:
            continue  # corso chiuso: la pagina non e' piu' collegata
        t = testo(grezzo, carte=not nome)
        ore = {(x['i'], x['f']) for x in attivi[nome]} if nome else ws_ore if f == 'workshop.html' else tutte_ore
        pz = prezzi.get(nome, set()) if nome else ws_pz if f == 'workshop.html' else tutti_pz
        lz = lezioni.get(nome, set()) if nome else tutte_lez

        # orari: coppie "dalle-alle" e ore singole
        resto = t
        for m in re.finditer(r'(?<![\d.,:])(\d{1,2})[:.](\d{2})\s*(?:–|-|—|alle|a)\s*(\d{1,2})[:.](\d{2})(?!\d)(?! ?€)', t):
            a, b = f'{int(m.group(1)):02d}:{m.group(2)}', f'{int(m.group(3)):02d}:{m.group(4)}'
            if (a, b) not in ore and not (f == 'corsi-serali-roma.html' and m.group(0).find('alle') > 0):
                add(f'ora|{f}|{a}-{b}', 'bad', f'{P}: sul sito c’è l’orario {a}–{b}, che nel Registro non c’è («{intorno(t, m)}»)', f)
            resto = resto.replace(m.group(0), ' ', 1)
        singole = {o for c in ore for o in c}
        for m in re.finditer(r'(?<![\d.,:–-])(\d{1,2}):(\d{2})(?!\d)', resto):
            a = f'{int(m.group(1)):02d}:{m.group(2)}'
            if a not in singole:
                add(f'ora|{f}|{a}', 'bad', f'{P}: sul sito c’è l’ora {a}, che nel Registro non c’è («{intorno(resto, m)}»)', f)
        # prezzi
        for m in re.finditer(r'(\d+(?:[.,]\d{1,2})?)\s?€|€\s?(\d+(?:[.,]\d{1,2})?)', t):
            v = float((m.group(1) or m.group(2)).replace(',', '.'))
            if v not in pz:
                add(f'prezzo|{f}|{v:g}', 'bad', f'{P}: sul sito c’è il prezzo {A._prezzo(v)}, che nel Registro non c’è («{intorno(t, m)}»)', f)
        # numero di lezioni
        for m in re.finditer(r'\b(\d+) (lezioni|incontri)\b', t):
            if lz and int(m.group(1)) not in lz:
                add(f'lez|{f}|{m.group(1)}', 'bad', f'{P}: sul sito c’è scritto «{m.group(0)}», nel listino no', f)
        # date con giorno e mese
        for m in re.finditer(rf'\b(\d{{1,2}})°? ({MES})\b(?: (20\d\d))?', t, re.I):
            g, me = int(m.group(1)), A.MESI.index(m.group(2).lower()) + 1
            if not any(x.day == g and x.month == me and (not m.group(3) or x.year == int(m.group(3))) for x in date):
                add(f'data|{f}|{g}-{me}', 'bad', f'{P}: sul sito c’è la data {m.group(0)}, che nel Registro non c’è («{intorno(t, m)}»)', f)
        # periodo: "da gennaio a maggio"
        for m in re.finditer(rf'\bda ({MES})(?: a ({MES}))?\b', t, re.I):
            da = A.MESI.index(m.group(1).lower()) + 1
            fa = attivi.get(nome) or []
            if fa and all(x['dal'] for x in fa) and min(x['dal'] for x in fa).month != da:
                add(f'mese|{f}|{m.group(0).lower()}', 'bad', f'{P}: sul sito c’è scritto «{m.group(0)}», ma nel Registro si parte il {A.data_lunga(min(x["dal"] for x in fa)).lower()}', f)
            elif fa and m.group(2) and not any(x['dal'] for x in fa):
                al = A.MESI.index(m.group(2).lower()) + 1
                if not (da <= oggi.month <= al if da <= al else oggi.month >= da or oggi.month <= al):
                    add(f'mese|{f}|{m.group(0).lower()}', 'warn', f'{P}: sul sito c’è scritto «{m.group(0)}», ma il corso è ancora aperto', f)
        # insegnanti e partecipanti
        if nome:
            for n, dove in maestre.items():
                if nome not in dove and re.search(rf'\b{re.escape(n)}\b', t):
                    add(f'ins|{f}|{n}', 'bad', f'{P}: sul sito si parla di {n}, ma nel Registro non tiene questo corso', f)
            pp = [x['posti'] for x in attivi[nome]]
            m = re.search(r'massimo (\d+) (?:partecipanti|persone|allieve|posti)', t, re.I)
            if m and all(pp) and int(m.group(1)) != max(pp):
                add(f'posti|{f}', 'bad', f'{P}: sul sito c’è scritto «{m.group(0)}», nel Registro i posti sono {max(pp)}', f)
            if '<section hidden class="persone" id="locandina">' in grezzo:
                add(f'loc|{f}', 'warn', f'{P}: la locandina è nascosta perché riporta un numero di lezioni vecchio: va rifatta', f)

    # ---------- cose che mancano ----------
    senza = [A.CORSI[n][2] if n in A.CORSI else n for n, fa in attivi.items() if not all(x['posti'] for x in fa)]
    if senza:
        add('posti', 'warn', f'Mancano i posti nei turni di {", ".join(senza)}: senza, il sito non può scrivere “Ultimi posti” o “Completo”', 'corsi')
    if any(x['posti'] for fa in attivi.values() for x in fa) and not sito.get('occupati'):
        add('occupati', 'info', 'I posti occupati non sono ancora stati contati: basta aprire l’app del Registro', 'corsi')
    for n, fa in attivi.items():
        if n not in A.CORSI:
            add(f'pagina|{n}', 'warn', f'{n}: non ha una pagina sul sito, esce solo una scheda semplice', 'corsi')
        if not prezzi.get(n):
            add(f'listino|{n}', 'warn', f'{n}: manca il prezzo nel listino', 'listino')
        if any((lambda a, b: (int(b[:2]) * 60 + int(b[3:])) - (int(a[:2]) * 60 + int(a[3:])))(x['i'], x['f']) != 120 for x in fa):
            add(f'durata|{n}', 'warn', f'{n}: un turno non dura 2 ore, ma sul sito è scritto che tutte le lezioni durano 2 ore', 'corsi')
        if any(not x['ins'] for x in fa):
            add(f'senzains|{n}', 'info', f'{n}: un turno è senza insegnante', 'corsi')
    schede = A.leggi_schede(cart)
    for w in wss:
        k = w.get('scheda') if w.get('scheda') == '-' or w.get('scheda') in schede else ''
        if w.get('scheda') and not k:
            add(f'wscheda|{w["id"]}', 'warn', f'Workshop “{w["nome"]}”: la scheda del sito scelta non esiste più', 'ws|' + w['id'])
        sua = None if k == '-' else k or A.trova_scheda(w['nome'], schede)
        manca = [x for x, c in (('orario', w.get('inizio') and w.get('fine')), ('quota', w.get('prezzo') not in (None, '', 0)), ('insegnante', w.get('insegnante'))) if not c]
        if manca:
            add(f'wdati|{w["id"]}', 'warn', f'Workshop “{w["nome"]}” di {A.data_lunga(A.d(w["data"])).lower()}: da completare {", ".join(manca)}', 'ws|' + w['id'])
        if not sua and not ((sito.get('workshop') or {}).get(w['id']) or {}).get('desc'):
            add(f'wtesto|{w["id"]}', 'warn', f'Workshop “{w["nome"]}”: sul sito esce con una foto e un testo generici', 'ws|' + w['id'])
    for k, x in (sito.get('schede') or {}).items():
        s = schede.get(k)
        if not s or s.get('chiave') != x.get('chiave') or set(str(s.get('parole') or '').split()) != set(str(x.get('parole') or '').split()):
            add(f'schede|{k}', 'warn', f'La scheda “{x.get("titolo") or k}” è diversa tra sito e Registro')
    for k in schede:
        if k not in (sito.get('schede') or {}):
            add(f'schede|{k}', 'warn', f'La scheda “{k}” c’è sul sito ma non nel Registro')
    # testi scritti nel Registro che la pagina non mostra
    for n, tc in (testi.get('corsi') or {}).items():
        if n in attivi and n in A.CORSI and isinstance(tc, dict):
            s = leggi(A.CORSI[n][0])
            for k, v in tc.items():
                if v and f'data-testo="{k}"' not in s:
                    add(f'testo|{n}|{k}', 'warn', f'{A.CORSI[n][2]}: un testo scritto nel Registro non ha il suo posto nella pagina ({k})', A.CORSI[n][0])
    ordine = {'bad': 0, 'warn': 1, 'info': 2}
    voci.sort(key=lambda x: ordine[x['l']])
    print(json.dumps({'voci': voci[:60]}, ensure_ascii=False))


if __name__ == '__main__':
    main()
