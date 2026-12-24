#!/usr/bin/env python3
"""Allinea il sito labcreativo.it ai dati del Registro LabCreativo.

Uso: python3 strumenti/aggiorna.py CARTELLA_SITO corsi.json workshop.json sito.json [AAAA-MM-GG]

- corsi.json: documento config/corsi del Registro (oggetto con "lista")
- workshop.json: lista [{"id": ..., "data": {...}}] della collezione workshop
- sito.json: documento config/sito del Registro
- chiusure.json (facoltativo, nella stessa cartella di corsi.json): documento config/chiusure del Registro;
  se manca, restano le chiusure gia' presenti in config.json
Il Registro guida sempre: orari, workshop, prezzi dei workshop e date vengono da li'.
Stampa le pagine cambiate. Non tocca grafica e testi descrittivi.
"""
import sys, os, re, json, html, hashlib, unicodedata, urllib.parse, datetime as dt
try:
    from zoneinfo import ZoneInfo
    ROMA = ZoneInfo('Europe/Rome')
    dt.datetime(2027, 1, 1, tzinfo=ROMA).isoformat()
except Exception:
    ROMA = dt.timezone(dt.timedelta(hours=1))

GIORNI = {1: 'Lunedì', 2: 'Martedì', 3: 'Mercoledì', 4: 'Giovedì', 5: 'Venerdì', 6: 'Sabato', 7: 'Domenica'}
MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto',
        'settembre', 'ottobre', 'novembre', 'dicembre']
# nome nel Registro -> (pagina, voce del modulo, etichetta nell'orario)
CORSI = {
    'Sartoria': ('sartoria.html', 'Sartoria e Moda', 'Sartoria'),
    'Cucito': ('cucito-base.html', 'Cucito base', 'Cucito'),
    'Riparazioni sartoriali': ('riparazioni-sartoriali.html', 'Riparazioni sartoriali', 'Riparazioni'),
    'Uncinetto': ('uncinetto-base.html', 'Uncinetto', 'Uncinetto'),
    'Amigurumi': ('amigurumi.html', 'Amigurumi', 'Amigurumi'),
    'Ricamo': ('ricamo.html', 'Ricamo', 'Ricamo'),
    'Acquerello': ('acquerello.html', 'Acquerello per adulti', 'Acquerello'),
    'Pittura ad olio': ('pittura-olio.html', 'Pittura a olio', 'Pittura a olio'),
}
WS_FISSI = ('Workshop – prossimo evento', 'Laboratorio o corso personalizzato')
WA = '393881626760'
FASCE_OFF = {}
OCCUPATI = {}  # turno -> persone iscritte (config/sito.occupati: solo numeri, li scrive l'app Registro)
# pagina dei corsi serali: foto e frase di ogni corso (orari e prezzi arrivano dal Registro)
SERALI = {
    'Cucito': ('cucito-05', 'Per chi parte da zero: impari a usare la macchina e cuci le tue prime borse e pochette.'),
    'Sartoria': ('sartoria-giacca', 'Dal cartamodello al capo finito: ognuna realizza il vestito che ha in mente, al suo ritmo.'),
    'Riparazioni sartoriali': ('riparazioni-01', 'Orli, zip e piccole modifiche: impari a sistemare da sola i tuoi capi.'),
    'Uncinetto': ('poster-uncinetto', 'Dai primi punti ai progetti più elaborati, con un percorso su misura.'),
    'Amigurumi': ('poster-amigurumi', 'Pupazzi, animaletti e piccoli oggetti tridimensionali all\'uncinetto.'),
    'Ricamo': ('ricamo-04', 'Ago, filo e telaio: i punti della tradizione per decorare tessuti e capi in chiave moderna.'),
    'Acquerello': ('poster-acquerello-dipinto', 'Acqua, colore e carta: impari a dosarli e dipingi fin dai primi incontri.'),
    'Pittura ad olio': ('pittura-05', 'Tela, colore e pennelli, con un percorso seguito passo dopo passo.'),
}

# home: foto di ogni corso, punto da tenere nell'inquadratura, fino a quando mostrare "Nuovo"
HOME = {
    'Sartoria': ('sartoria-giacca-640', '50% 20%', ''),
    'Cucito': ('cucito-05', '50% 55%', ''),
    'Riparazioni sartoriali': ('riparazioni-01', '50% 50%', '2027-02-28'),
    'Uncinetto': ('poster-uncinetto', '40% 50%', ''),
    'Amigurumi': ('poster-amigurumi-640', '8% 50%', '2027-01-31'),
    'Ricamo': ('ricamo-04-640', '85% 15%', ''),
    'Acquerello': ('poster-acquerello-dipinto', '50% 50%', ''),
    'Pittura ad olio': ('pittura-05-640', '65% 50%', ''),
}
FRECCIA = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>'


def esc(t):
    return html.escape(t, quote=True)


def d(s):
    return dt.date.fromisoformat(s)


def ora(h):  # "09:30" -> "9:30"
    return h[1:] if h.startswith('0') else h


def data_lunga(x):
    return f"{GIORNI[x.isoweekday()]} {x.day} {MESI[x.month - 1]}"


def primo_giorno(dal, giorno):
    x = d(dal)
    while x.isoweekday() != giorno:
        x += dt.timedelta(days=1)
    return x


def fasce_attive(corso, oggi):
    vis, out = set(), []
    for f in corso.get('fasce', []):
        if f.get('al') and d(f['al']) < oggi:
            continue
        if not f.get('inizio') or not f.get('fine') or not f.get('giorno'):
            continue
        if f.get('id') and FASCE_OFF.get(f['id']):
            continue
        k = (f['giorno'], f['inizio'], f['fine'])
        if k in vis:
            continue
        vis.add(k)
        inizio = None
        if f.get('dal'):
            primo = primo_giorno(f['dal'], f['giorno'])
            if primo > oggi:
                inizio = primo
        # posti: stesse soglie del testo "Orari e workshop" dell'app (2 posti o meno = ultimi posti)
        posti, occ = int(f.get('posti') or 0), OCCUPATI.get(f.get('id'))
        liberi = posti - int(occ) if posti > 0 and isinstance(occ, (int, float)) else None
        out.append({'g': f['giorno'], 'i': f['inizio'], 'f': f['fine'], 'dal': inizio, 'ins': (f.get('insegnante') or '').strip(), 'posti': posti,
                    'st': '' if liberi is None else 'completo' if liberi <= 0 else 'ultimi posti' if liberi <= 2 else ''})
    return sorted(out, key=lambda x: (x['g'], x['i']))


def unisci_giorni(gs):
    nomi = [GIORNI[g] for g in gs]
    if len(nomi) == 1:
        return nomi[0]
    return ', '.join([nomi[0]] + [n.lower() for n in nomi[1:-1]]) + ' e ' + nomi[-1].lower()


def gruppi(fasce):
    """Raggruppa i giorni con gli stessi orari: [(etichetta, [testi orario])]."""
    per = {}
    for f in fasce:
        per.setdefault(f['g'], []).append(f)
    firme = {}
    for g, l in per.items():
        firma = tuple((x['i'], x['f'], x['dal'], x['st']) for x in l)
        firme.setdefault(firma, []).append(g)
    out = []
    for firma, gs in sorted(firme.items(), key=lambda kv: min(kv[1])):
        etich = unisci_giorni(sorted(gs))
        slots = []
        for i, f, dal, st in firma:
            t = f"{i}–{f}"
            if dal:
                t += f" · dal {dal.day} {MESI[dal.month - 1]}"
            if st:
                t += ' · ' + st
            slots.append(t)
        out.append((etich, slots))
    return out


# ---------- giorni di chiusura (Registro -> Calendario -> Festivita' e chiusure) ----------
FESTE = [('01-01', 'Capodanno'), ('01-06', 'Epifania'), ('04-25', 'Festa della Liberazione'), ('05-01', 'Festa del Lavoro'),
         ('06-02', 'Festa della Repubblica'), ('06-29', 'Santi Pietro e Paolo'), ('08-15', 'Ferragosto'), ('11-01', 'Ognissanti'),
         ('12-08', 'Immacolata'), ('12-25', 'Natale'), ('12-26', 'Santo Stefano')]


def pasqua(y):
    a, b, c = y % 19, y // 100, y % 100
    e, f = b % 4, (b + 8) // 25
    g = (b - f + 1) // 3
    h = (19 * a + b - b // 4 - g + 15) % 30
    m = (32 + 2 * e + 2 * (c // 4) - h - c % 4) % 7
    n = (a + 11 * h + 22 * m) // 451
    return dt.date(y, (h + m - 7 * n + 114) // 31, (h + m - 7 * n + 114) % 31 + 1)


def chiusure(ch, oggi):
    """Stesse regole del Registro: periodi inseriti a mano (hanno la precedenza sul nome) e, se attive, le festivita'."""
    out = []
    for p in ch.get('periodi') or []:
        if not isinstance(p, dict) or not p.get('dal'):
            continue
        dal, al = d(p['dal']), d(p.get('al') or p['dal'])
        if al >= oggi:
            out.append({'dal': dal.isoformat(), 'al': al.isoformat(), 'nome': re.sub(r'\s+', ' ', p.get('nome') or '').strip()[:60]})
    if ch.get('festivi') is not False:
        for y in (oggi.year, oggi.year + 1):
            pq = pasqua(y)
            for x, n in [(d(f'{y}-{md}'), n) for md, n in FESTE] + [(pq, 'Pasqua'), (pq + dt.timedelta(days=1), 'Lunedì dell’Angelo')]:
                if x >= oggi:
                    out.append({'dal': x.isoformat(), 'al': x.isoformat(), 'nome': n, 'festa': True})
    # prima i periodi, poi le feste: main/ux.js usa la prima voce che contiene il giorno
    return sorted(out, key=lambda x: (bool(x.get('festa')), x['dal']))


def lezioni_annullate(ch, corsi, oggi):
    """Singole lezioni annullate nel Registro: solo giorno, corso e ora d'inizio (mai il motivo)."""
    fasce = {f['id']: (k['nome'], f) for k in corsi for f in (k.get('fasce') or []) if f.get('id')}
    out = set()
    for a in ch.get('annullate') or []:
        if not isinstance(a, dict) or a.get('fasciaId') not in fasce or (a.get('data') or '') < oggi.isoformat():
            continue
        nome, f = fasce[a['fasciaId']]
        out.add((a['data'], f.get('inizio') or '', CORSI[nome][2] if nome in CORSI else nome))
    return [{'data': x, 'ora': o, 'corso': n} for x, o, n in sorted(out)]


# ---------- schede dei workshop (strumenti/schede): testo e locandina senza date ne' prezzi, si riusano a ogni nuova edizione ----------
GENERICHE = set("""workshop laboratorio corso di del della dei delle con e ed il lo la i gli le un uno una su sul al all allo alla per da in
uncinetto femminile creativo creativa principianti mano lab labcreativo nuova edizione tua tuo""".split())


def leggi_schede(cart):
    out = {}
    cs = os.path.join(cart, 'strumenti', 'schede')
    for f in sorted(os.listdir(cs)) if os.path.isdir(cs) else []:
        if f.endswith('.html'):
            t = open(os.path.join(cs, f), encoding='utf-8').read()
            m = re.match(r'<!-- (\{.*?\}) -->\n(.*)$', t, re.S)
            if m:
                out[f[:-5]] = {**json.loads(m.group(1)), 'art': m.group(2).strip()}
    return out


def trova_scheda(nome, schede):
    """la scheda adatta a un workshop dal suo nome nel Registro; se il nome ha parole in piu' (es. "Ricamo natalizio") nessuna"""
    p = re.sub(r"[^a-z0-9]+", ' ', ''.join(c for c in unicodedata.normalize('NFD', nome.lower()) if not unicodedata.combining(c))).split()
    ok = []
    for k, x in schede.items():
        ch = re.compile(x['chiave'])
        resto = [a for a in p if len(a) > 1 and a not in GENERICHE and not ch.match(a) and a not in x.get('parole', '').split()]
        if x['art'] and any(ch.match(a) for a in p) and not resto:
            ok.append((len([a for a in p if ch.match(a)]) + (1 if '-' in k else 0), k))
    return max(ok)[1] if ok else None


def senza_date(a, k):
    """articolo pronto per essere riusato: via data, orario, durata, quota e pulsanti (li rimette aggiorna_articolo)"""
    a = re.sub(r'<article class="ws(?: rev)?" id="[^"]*"', f'<article class="ws" id="ws-{k}"', a, count=1)
    a = re.sub(r'data-ws="[^"]*"', 'data-ws=""', a, count=1)
    a = re.sub(r'data-until="[^"]*"', 'data-until=""', a, count=1)
    a = re.sub(r'<span class="ws-data">.*?</span>', '<span class="ws-data"></span>', a, count=1, flags=re.S)
    a = re.sub(r'(<dt>(?:Data|Durata)</dt><dd>).*?(</dd>)', r'\1\2', a, flags=re.S)
    a = re.sub(r'(<dt>Quota</dt><dd>)\s*\d+(?:[.,]\d+)?\s*€', r'\1', a)
    return re.sub(r'<div class="ctas">.*?</div>', '<div class="ctas"></div>', a, count=1, flags=re.S)


def sostituisci(s, pat, nuovo, flags=re.S):
    return re.sub(pat, lambda m: nuovo, s, flags=flags)



# ---------- listino prezzi (Registro -> Note -> Listino prezzi, copiato in config/sito.listino) ----------
def _eur(v):
    v = float(v or 0)
    return (f"{v:.2f}".replace('.', ',') if v != int(v) else str(int(v))) + ' €'


def _voce_txt(v):
    t = (v.get('voce') or '').strip()
    n = (v.get('nota') or '').strip()
    return t + (', ' + n if n and n.lower() != 'gratuita' else '')


def _voce_prezzo(v):
    p = float(v.get('prezzo') or 0)
    return 'gratuita' if p <= 0 else _eur(p)


def listino_html(voci):
    return '<div class="listino">' + ''.join(
        f'<div><span>{esc(_voce_txt(v))}</span><b>{esc(_voce_prezzo(v))}</b></div>' for v in voci) + '</div>'


def listino_mappa(vecchio_html, voci):
    """prezzi vecchi -> nuovi, abbinando le voci per testo (o per posizione se il testo e' cambiato);
    un prezzo vecchio che porterebbe a due prezzi nuovi diversi non si tocca"""
    old = [(html.unescape(re.sub(r'<[^>]+>', '', a)).strip(), html.unescape(re.sub(r'<[^>]+>', '', b)).strip())
           for a, b in re.findall(r'<div><span>(.*?)</span><b>(.*?)</b></div>', vecchio_html, re.S)]
    nuovi = [(_voce_txt(v), _voce_prezzo(v)) for v in voci]
    coppie = []
    testi = {t: pz for t, pz in nuovi}
    for i, (t, pz) in enumerate(old):
        if t in testi:
            coppie.append((pz, testi[t]))
        elif i < len(nuovi) and len(old) == len(nuovi):
            coppie.append((pz, nuovi[i][1]))
    m = {}
    for a, b in coppie:
        if a == b or 'gratuit' in a or 'gratuit' in b:
            continue
        m.setdefault(a, set()).add(b)
    return {a: list(b)[0] for a, b in m.items() if len(b) == 1}


def applica_mappa(testo, mappa):
    if not mappa:
        return testo
    return re.sub(r'(\d+(?:,\d+)?) €', lambda m: mappa.get(m.group(0), m.group(0)), testo)

_WEB = {}


def foto_leggere(s, cart):
    """nelle pagine le foto si mostrano in WebP, nella misura giusta (img/web, create da strumenti/foto.py);
    quelle senza versione leggera restano com'erano. Le originali si aprono toccando la foto (data-img)."""
    if cart not in _WEB:
        _WEB[cart] = {}
        for c in ('foto', 'locandine', 'gift-card'):
            d = os.path.join(cart, 'img', 'web', c)
            for f in (os.listdir(d) if os.path.isdir(d) else []):
                m = re.match(r'(.+)-(\d+)\.webp$', f)
                if m:
                    _WEB[cart].setdefault((c, m.group(1)), []).append(int(m.group(2)))

    def img(m):
        t = m.group(0)
        k = re.search(r' src="img/(?:web/)?(foto|locandine|gift-card)/([\w-]+?)(?:-(?:640\.jpg|\d+\.webp)|\.jpg)"', t)
        if not k or 'fetchpriority="high" class="on"' in t:  # la foto in apertura della home ha gia' le sue
            return t
        c, n = k.groups()
        ww = sorted(_WEB[cart].get((c, n), []))
        if not ww:
            return t
        base = f'img/web/{c}/{n}-'
        src = f' src="{base}{ww[0]}.webp"'
        piccola = ' width="96"' in t
        if len(ww) > 1 and not piccola:
            src += ' srcset="' + ', '.join(f'{base}{w}.webp {w}w' for w in ww) + '"'
        t = re.sub(r' srcset="[^"]*"', '', t)
        t = t.replace(re.search(r' src="[^"]*"', t).group(0), src, 1)
        if len(ww) > 1 and not piccola and ' sizes="' not in t:
            t = t.replace(src, src + ' sizes="(max-width:700px) 60vw, 33vw"', 1)
        return t
    return re.sub(r'<img [^>]*>', img, s)


def main():
    cart, fc, fw, fs = sys.argv[1:5]
    oggi = d(sys.argv[5]) if len(sys.argv) > 5 else dt.date.today()
    corsi = json.load(open(fc, encoding='utf-8'))
    wsl = json.load(open(fw, encoding='utf-8'))
    sito = json.load(open(fs, encoding='utf-8'))
    FASCE_OFF.update(sito.get('fasceOff') or {})
    OCCUPATI.update(sito.get('occupati') or {})
    testi = sito.get('testi') or {}  # testi e regole scritti nel Registro (Report -> Sito web)

    attivi = {}  # nome -> fasce
    spenti = {n for n, v in (sito.get('corsi') or {}).items() if isinstance(v, dict) and v.get('on') is False}
    for c in corsi.get('lista', []):
        if (c.get('chiuso') and str(c['chiuso'])[:10] <= oggi.isoformat()) or c.get('nome') in spenti:
            continue
        fa = fasce_attive(c, oggi)
        if fa:
            attivi[c['nome']] = fa

    # workshop futuri, non annullati
    wss = []
    for w in wsl:
        x = w['data']
        if x.get('annullato') or not x.get('data') or d(x['data']) < oggi:
            continue
        on = (sito.get('workshop', {}).get(w['id'], {}) or {}).get('on')
        if on is False:
            continue
        conf = [p for p in (x.get('prenotati') or []) if p and not p.get('attesa')]
        liberi = (x.get('posti') or 0) - len(conf) if x.get('posti') else None
        wss.append({'id': w['id'], **x, 'liberi': liberi,
                    'nota': (sito.get('workshop', {}).get(w['id'], {}) or {}).get('nota', ''),
                    'desc': (sito.get('workshop', {}).get(w['id'], {}) or {}).get('desc', '')})
    wss.sort(key=lambda x: (x['data'], x.get('inizio', '')))

    # titoli scritti sul sito (pagina workshop) per i workshop gia' presenti
    titoli = {}
    pw = os.path.join(cart, 'workshop.html')
    if os.path.exists(pw):
        for a in re.findall(r'<article class="ws[^"]*"[^>]*>.*?</article>', open(pw, encoding='utf-8').read(), re.S):
            m = re.search(r'data-ws="([^"]+)"', a); h = re.search(r'<h3>(.*?)</h3>', a, re.S)
            if m and h and 'data-scheda="' in a and 'data-titolo="registro"' not in a:  # gli altri titoli vengono sempre dal Registro
                titoli[m.group(1)] = (html.unescape(re.sub(r'<[^>]+>', '', h.group(1))).strip(), re.search(r'data-scheda="([^"]*)"', a).group(1))
    schede_ws = leggi_schede(cart)
    for w in wss:
        # scheda scelta nel Registro (campo "scheda"; "-" = workshop diverso, scheda semplice); se manca si riconosce dal nome
        w['scelta'] = w.get('scheda') if w.get('scheda') == '-' or w.get('scheda') in schede_ws else ''
        dal_nome = trova_scheda(w['nome'], schede_ws)
        w['scheda'] = None if w['scelta'] == '-' else w['scelta'] or dal_nome
        w['titolo_suo'] = bool(w['scheda']) and w['scheda'] != dal_nome  # nome diverso dal solito: sul sito resta il suo
        h = re.search(r'<h3>(.*?)</h3>', schede_ws[w['scheda']]['art'], re.S) if w['scheda'] and not w['titolo_suo'] else None
        gia = titoli.get(w['id'])  # titolo gia' in pagina, se la scheda non e' cambiata
        t = (gia[0] if gia and not w['titolo_suo'] and (not w['scelta'] or gia[1] == w['scheda']) else '') or (html.unescape(h.group(1)).strip() if h else '') or re.sub(r"(\w)' (\w)", r"\1'\2", w['nome']).strip()
        w['titolo'] = t[:1].upper() + t[1:]

    def pagina(nome):
        return CORSI.get(nome, ('prenota.html?corso=' + urllib.parse.quote(nome), nome, nome))

    # ---------- quote di ogni corso, ricavate dal listino del Registro ----------
    provaOn = (sito.get('sezioni') or {}).get('prova') is not False
    listino_reg = (sito.get('listino') or {}).get('corsi') or {}

    def quote_corso(nome):
        """dal listino: prezzo da mostrare, riga piccola, numero di lezioni, prova gratuita, formule per il modulo"""
        voci = [v for v in ((listino_reg.get(nome) or {}).get('voci') or []) if isinstance(v, dict) and (v.get('voce') or '').strip()]
        if not voci:
            return None
        pz = lambda v: float(v.get('prezzo') or 0)
        tx = lambda v: re.sub(r'\s+', ' ', v['voce']).strip()
        paga = [v for v in voci if pz(v) > 0]
        if not paga:
            return None
        singola = next((v for v in paga if re.search(r'singol|spot', tx(v), re.I)), None)
        corpo = [v for v in paga if not re.search(r'singol|spot|rinnovo', tx(v), re.I)] or paga
        prova = provaOn and any(pz(v) <= 0 and re.search(r'prova', tx(v), re.I) for v in voci)

        def breve(v):
            t = re.sub(r'\s+(in \d+ settimane|in un anno)$', '', tx(v))
            if ' · ' in t or re.match(r'lezione (spot|singola)', t, re.I):
                t = re.sub(r'\s+da \d+ ore$', '', t)
            return t[:1].lower() + t[1:]
        da = len(corpo) >= 3  # tante formule: si mostra "da ..."
        if da:
            m = min(paga, key=pz)
            sotto = breve(m) + ('' if m in corpo else f' · pacchetti da {_eur(min(pz(v) for v in corpo))}')
            n = None
        else:
            m = corpo[0]
            sotto = breve(m)
            n = re.search(r'(\d+) (?:lezioni|incontri)', tx(m))
        if prova:
            sotto += ' · prova gratuita'
        elif singola and not da and singola is not m:
            sotto += (' · spot ' if re.search('spot', tx(singola), re.I) else ' · singola ') + _eur(pz(singola))
        formule = []
        for v in voci:
            if pz(v) <= 0 and re.search(r'prova', tx(v), re.I):
                if provaOn:
                    formule.append('Lezione di prova gratuita')
            else:
                formule.append(re.sub(r'\s+(in \d+ settimane|in un anno|da \d+ ore)$', '', tx(v)).replace(' · ', ' – '))
        return {'da': da, 'prezzo': pz(m), 'sotto': sotto, 'n': n.group(0) if n else '', 'prova': prova, 'formule': formule}

    Q = {n: quote_corso(n) for n in set(CORSI) | set(attivi)}
    PROVA = [n for n in CORSI if n in attivi and Q.get(n) and Q[n]['prova']]

    def prezzo_txt(q):
        return ('da ' if q['da'] else '') + _eur(q['prezzo'])

    def insegnanti(nome):
        """solo i nomi di battesimo, come sul resto del sito"""
        out = []
        for x in attivi.get(nome, []):
            n = x['ins'].split(' ')[0]
            if n and n not in out:
                out.append(n)
        return out

    def elenco(l):
        return l[0] if len(l) == 1 else ', '.join(l[:-1]) + ' e ' + l[-1]

    # ---------- blocchi HTML ----------
    def settimana():
        celle = []
        for g in range(1, 7):
            parti = []
            for nome in list(CORSI) + [n for n in attivi if n not in CORSI]:
                l = [f for f in attivi.get(nome, []) if f['g'] == g]
                if not l:
                    continue
                pg, _, lab = pagina(nome)
                sp = ''
                for f in l:
                    t = f"{f['i']}–{f['f']}"
                    if f['dal']:
                        t += f" · dal {f['dal'].day} {MESI[f['dal'].month - 1][:3]}"
                    if f['st']:
                        t += ' · ' + f['st']
                    sp += f"<span>{t}</span>"
                parti.append(f'<a href="{pg}"><b>{esc(lab)}</b>{sp}</a>')
            celle.append('<td>' + ''.join(parti) + '</td>')
        testa = ''.join(f'<th>{GIORNI[g]}</th>' for g in range(1, 7))
        return f'<div class="settimana"><table><thead><tr>{testa}</tr></thead><tbody><tr>{"".join(celle)}</tr></tbody></table></div>'

    def orari(nome):
        h = '<div class="orari">'
        for etich, slots in gruppi(attivi.get(nome, [])):
            h += f'<div class="g"><b>{etich}</b><div class="slots">' + ''.join(f'<span>{t}</span>' for t in slots) + '</div></div>'
        return h + '</div>'

    def scelte(nome):
        # un turno per riga, con il suo giorno: chi prenota sceglie il giorno preciso (deciso da Giorgio il 22/12/2026)
        out = []
        for f in attivi.get(nome, []):
            t = f"{GIORNI[f['g']]} · {f['i']}–{f['f']}"
            if f['dal']:
                t += f" · dal {f['dal'].day} {MESI[f['dal'].month - 1]}"
            if f['st']:  # un turno pieno resta nel modulo: chi lo sceglie chiede la lista d'attesa
                t += ' · ' + ("completo, lista d'attesa" if f['st'] == 'completo' else f['st'])
            out.append(t)
        return out

    def pieno(nome):
        fa = attivi.get(nome) or []
        return bool(fa) and all(x['st'] == 'completo' for x in fa)

    def meta_turni(nome):
        sc = scelte(nome)
        if not sc:
            return 'Nuove date in arrivo'
        if len(sc) == 1:
            return sc[0].replace(' · ', ' ', 1).replace(", lista d'attesa", '')
        if pieno(nome):
            return "Al completo: lista d'attesa"
        return f'{len(sc)} turni a scelta'

    def home_giorni(nome):
        fa = attivi[nome]
        gs = sorted({x['g'] for x in fa})
        if len(fa) == 1:
            t = f"{GIORNI[fa[0]['g']]} {fa[0]['i']}–{fa[0]['f']}"
        elif len(gs) >= 4 and gs[-1] - gs[0] == len(gs) - 1:
            t = f"Dal {GIORNI[gs[0]].lower()} al {GIORNI[gs[-1]].lower()}, {len(fa)} turni"
        else:
            t = unisci_giorni(gs)
        if all(x['dal'] for x in fa):
            x = min(x['dal'] for x in fa)
            t += f", dal {x.day} {MESI[x.month - 1]}"
        return t

    def home_corsi():
        def leggi(n):
            q = os.path.join(cart, n)
            return open(q, encoding='utf-8').read() if os.path.exists(q) else ''
        schede = leggi('corsi.html')  # gia' aggiornata: viene prima di index.html in ordine alfabetico
        out = ''
        for nome in list(CORSI) + [n for n in attivi if n not in CORSI]:
            if nome not in attivi:
                continue
            foto, punto, nuovo = HOME.get(nome, ('lab-sala-640', '50% 60%', ''))
            segni = prezzo = ''
            if nome in CORSI:
                pg, voce, _ = CORSI[nome]
                q = Q.get(nome)
                m = None if q else re.search(r'<a class="card-c" href="' + re.escape(pg) + r'"[^>]*>(?:(?!</a>).)*?<span class="prezzo-mini">(.*?)</span>\s*(?:</|<)', schede, re.S)
                prezzo = html.unescape(re.sub(r'<[^>]+>', '', m.group(1))).strip() if m else ''
                pag = leggi(pg)
                n = re.search(r'<div class="cifra">.*?<small>[^<]*?(\d+ (?:lezioni|incontri))', pag, re.S)
                if q:
                    prezzo = prezzo_txt(q) + (', ' + q['n'] if q['n'] else '')
                elif prezzo and n:
                    prezzo += ', ' + n.group(1)
                if (q['prova'] if q else 'data-prova' in pag):
                    segni += '<i data-prova>Prova gratuita</i>'
            else:
                pg, voce, _ = pagina(nome)
                q = Q.get(nome)
                if q:
                    prezzo = prezzo_txt(q) + (', ' + q['n'] if q['n'] else '')
            if pieno(nome):
                segni += '<i>Al completo</i>'
            if nuovo and oggi <= d(nuovo):
                segni += f'<i data-until="{nuovo}">Nuovo</i>'
            out += (f'<a class="hm-c" href="{esc(pg)}"><img src="img/foto/{foto}.jpg" alt="" width="96" height="96" loading="lazy" style="object-position:{punto}">'
                    f'<span class="hm-t"><b>{esc(voce)}</b>{segni}<small>{esc(home_giorni(nome))}</small>' + (f'<strong>{esc(prezzo)}</strong>' if prezzo else '') + f'</span>{FRECCIA}</a>\n')
        return out.rstrip('\n')

    def home_ws():
        l = [w for w in wss if ws_stato(w) != 'Completo'][:5]
        if not l:
            return ''
        date = [d(w['data']) for w in l]
        mesi = {x.month for x in date}
        tit = f"Workshop di {MESI[date[0].month - 1]}" if len(mesi) == 1 else 'I prossimi workshop'
        sotto = 'Il sabato al Lab, un progetto da portare a casa.' if all(x.isoweekday() == 6 for x in date) else 'Poche ore al Lab, un progetto da portare a casa.'
        righe = ''
        for w, x in zip(l, date):
            t = re.sub(r'^Workshop (di |del |della )?', '', w['titolo'], flags=re.I).strip()
            righe += (f'<a class="hm-w" href="workshop.html#ws-{_anc(w)}" data-until="{w["data"]}"><b>{x.day}' + (f'<small>{MESI[x.month - 1][:3]}</small>' if len(mesi) > 1 else '')
                      + f'</b><span>{esc(t[:1].upper() + t[1:])}</span>{FRECCIA}</a>\n')
        return (f'<section class="hm-ws"><div class="wrap"><h2>{tit}</h2><p>{sotto}</p>\n<div class="hm-wl">{righe}</div></div></section>')

    def _desc(n):
        return ((sito.get('corsi') or {}).get(n) or {}).get('desc') or ''

    def schede_nuove():
        """corsi del Registro che non hanno ancora una pagina: scheda semplice nella pagina Corsi"""
        out = ''
        for n in attivi:
            if n in CORSI:
                continue
            q = Q.get(n)
            out += (f'<a class="card-c" href="{esc(pagina(n)[0])}" data-cat="altro" data-reg="corso">\n  <div class="ph t-carta"><span class="badge-new">Nuovo corso</span><img src="img/foto/lab-sala.jpg" alt="{esc(n)}" loading="lazy"></div>\n'
                    f'  <div class="b"><span class="eyebrow">Nuovo al Lab</span><h3>{esc(n)}</h3>' + (f'\n  <p class="c-desc">{esc(_desc(n))}</p>' if _desc(n) else '')
                    + f'\n  <div class="meta"><span>{esc(meta_turni(n))}</span></div>\n  <div class="row-cta"><span class="more">PRENOTA →</span><span class="prezzo-mini">{esc(prezzo_txt(q)) if q else ""}</span></div></div></a>')
        return out

    def quando_lab(s, nome):
        """'nuovo corso da gennaio': il mese segue la data d'inizio del Registro; a corso partito la scritta sparisce"""
        fa = attivi.get(nome) or []
        if not fa:
            return s
        if all(x['dal'] for x in fa):
            x = min(x['dal'] for x in fa)
            mese = MESI[x.month - 1]
            s = re.sub(r'(nuovo corso da )[a-zà-ú]+( 20\d\d)?', lambda m: m.group(1) + mese + (f' {x.year}' if m.group(2) else ''), s, flags=re.I)
            return re.sub(r'(Nuovo · da )[a-z]+(?=</span>)', lambda m: m.group(1) + mese, s)
        s = re.sub(r' · nuovo corso da [a-z]+(?=<)', '', s)
        s = re.sub(r' ?Nuovo corso da [a-z]+( 20\d\d)?\.', '', s)
        return re.sub(r'Nuovo · da [a-z]+(?=</span>)', 'Nuovo', s)

    BADGE = '<span class="badge-new" style="background:var(--salvia-d)">Prova gratuita</span>'

    def scheda(c, nome):
        """una scheda corso (pagina Corsi e "Ti potrebbe interessare"): prezzo, lezioni, prova, insegnante"""
        c = quando_lab(c, nome)
        q = Q.get(nome)
        if q:
            vn = re.search(r'\b\d+ (?:lezioni|incontri)\b', c)
            if q['n'] and vn:
                c = c.replace(vn.group(0), q['n'])
            c = re.sub(r'(<span class="prezzo-mini">).*?(</span>)', lambda m: m.group(1) + esc(prezzo_txt(q)) + m.group(2), c, flags=re.S)
            if q['prova'] and BADGE not in c:
                c = c.replace('<div class="ph t-carta">', '<div class="ph t-carta">' + BADGE, 1)
            elif not q['prova']:
                c = c.replace(BADGE, '').replace(' Prova gratuita.</p>', '</p>')
        return chi_tiene(c, nome)

    def chi_tiene(t, nome):
        ii = insegnanti(nome)
        return re.sub(r'(corso con )[^<]+', lambda m: m.group(1) + esc(elenco(ii)), t) if ii else t

    def vale(cosa, nome):
        """impronta dei dati scritti dentro una locandina: se cambiano nel Registro la locandina si nasconde"""
        q = Q.get(nome) or {}
        parti = []
        if 'turni' in cosa:
            parti += [f"{x['g']}{x['i']}{x['f']}" for x in attivi.get(nome, [])]
        if 'prezzo' in cosa:
            parti.append(str(q.get('prezzo')) + q.get('n', ''))
        if 'lezioni' in cosa:
            parti.append(q.get('n', ''))
        if 'listino' in cosa:
            parti += [f"{v.get('voce')}{v.get('prezzo')}" for v in (listino_reg.get(nome) or {}).get('voci') or []]
        return hashlib.md5('|'.join(parti).encode()).hexdigest()[:10]

    def locandine(s, nome):
        def fig(m):
            t = m.group(0)
            k = re.search(r'data-mostra="([^"]*)"', t)
            if not k:
                return t
            h = vale(k.group(1), nome)
            t = t.replace(' hidden', '', 1) if t.startswith('<figure hidden') else t
            v = re.search(r'data-vale="([^"]*)"', t)
            if not v.group(1):  # locandina appena messa: vale per i dati di oggi
                return t.replace('data-vale=""', f'data-vale="{h}"', 1)
            return t if v.group(1) == h else t.replace('<figure', '<figure hidden', 1)
        def sez(m):
            t = re.sub(r'<figure[^>]*data-mostra=.*?</figure>', fig, m.group(0), flags=re.S)
            tutte = re.findall(r'<figure[^>]*>', t)
            t = t.replace('<section hidden ', '<section ', 1)
            return t.replace('<section ', '<section hidden ', 1) if tutte and all('hidden' in x for x in tutte) else t
        s = re.sub(r'<section (?:hidden )?class="persone" id="locandina">.*?</section>', sez, s, count=1, flags=re.S)
        via = '<section hidden class="persone" id="locandina">' in s  # senza locandina sparisce anche il pulsante in alto
        return re.sub(r'<a (?:hidden )?([^>]*href="#locandina")', lambda m: '<a ' + ('hidden ' if via else '') + m.group(1), s)

    def testi_corso(s, nome):
        """frasi della pagina che si scrivono nel Registro: sotto gli orari, recuperi, durata. Vuota = non si vede; assente = resta quella della pagina"""
        tc = (testi.get('corsi') or {}).get(nome) or {}

        def metti(m):
            tag, att, k = m.group(1), m.group(2), m.group(3)
            if not isinstance(tc.get(k), str):
                return m.group(0)
            t = re.sub(r'\s+', ' ', tc[k]).strip()
            prima = re.search(r'data-prima="([^"]*)"', att)
            att = att.replace(' hidden', '') + ('' if t else ' hidden')
            return f'<{tag}{att}>' + ((prima.group(1) if prima else '') + esc(t) if t else '') + f'</{tag}>'
        s = re.sub(r'<(p|li)((?: [^>]*?)? data-testo="(\w+)"[^>]*)>.*?</\1>', metti, s, flags=re.S)
        return re.sub(r'<div data-se-testo="(\w+)"(?: hidden)?>', lambda m: m.group(0) if not isinstance(tc.get(m.group(1)), str) else
                      f'<div data-se-testo="{m.group(1)}"' + ('' if tc[m.group(1)].strip() else ' hidden') + '>', s)

    def faq_recuperi():
        """domanda sui recuperi (Contatti): le stesse frasi delle pagine dei corsi"""
        h = ''
        for n in CORSI:
            t = re.sub(r'\s+', ' ', str(((testi.get('corsi') or {}).get(n) or {}).get('recuperi') or '')).strip()
            if n in attivi and t:
                h += f'<p><b>{esc(CORSI[n][2])}.</b> {esc(t)}</p>'
        return h or '<p>Si concordano con la segreteria: scrivici appena sai di non poter venire.</p>'

    def apertura(s):
        """orari di apertura nei dati per Google, dal Registro"""
        ap = testi.get('apertura') or {}
        ok = lambda v: isinstance(v, list) and len(v) == 2 and all(re.fullmatch(r'\d\d:\d\d', str(x)) for x in v)
        if not (ok(ap.get('lv')) or ok(ap.get('sab'))):
            return s
        gg = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']
        voci = ([(gg, ap['lv'])] if ok(ap.get('lv')) else []) + ([(['Saturday'], ap['sab'])] if ok(ap.get('sab')) else [])
        nuovo = '"openingHoursSpecification": ' + json.dumps([{'@type': 'OpeningHoursSpecification', 'dayOfWeek': g, 'opens': a, 'closes': b} for g, (a, b) in voci])
        return re.sub(r'"openingHoursSpecification": \[.*?\}\]', lambda m: nuovo, s, flags=re.S)

    def pagina_corso(s, nome):
        """tutto cio' che nella pagina di un corso dipende dal Registro, oltre a orari e listino"""
        carte = []
        def via(m):
            carte.append(m.group(0))
            return f'\x00{len(carte) - 1}\x00'
        s = re.sub(r'<a class="card-c".*?</a>', via, s, flags=re.S)  # le schede degli altri corsi si aggiornano a parte
        q = Q.get(nome)
        s = quando_lab(s, nome)
        s = chi_tiene(s, nome)
        s = locandine(s, nome)
        turni = esc(meta_turni(nome))
        s = re.sub(r'(<div class="meta"><span>[^<]*</span><span>)[^<]*', lambda m: m.group(1) + turni, s, count=1)
        s = re.sub(r'(<aside class="prezzo".*?<ul><li>[^<]*</li><li>)[^<]*', lambda m: m.group(1) + '✓ ' + turni, s, count=1, flags=re.S)

        def riga(titolo, val):
            nonlocal s
            if val:
                s = re.sub(rf'(<h4>{titolo}</h4><p>)[^<]*', lambda m: m.group(1) + esc(val), s, count=1)
        if attivi.get(nome):
            riga('Quando', home_giorni(nome))
        # numero massimo di partecipanti: dai posti dei turni, quando ci sono in tutti
        pp = [x['posti'] for x in attivi.get(nome, [])]
        G0 = r'<div data-reg="gruppi"><h4>Gruppi</h4><p>[^<]*</p></div>'
        if pp and all(pp):
            nuovo = f'<div data-reg="gruppi"><h4>Gruppi</h4><p>Massimo {max(pp)} partecipanti</p></div>'
            for pat in (G0, r'<div><h4>Gruppi</h4><p>[^<]*</p></div>'):
                if re.search(pat, s):
                    s = re.sub(pat, nuovo, s, count=1)
                    break
            else:
                s = re.sub(r'(<div class="schede">.*?<h4>Dove</h4><p>[^<]*</p></div>)', lambda m: m.group(1) + nuovo, s, count=1, flags=re.S)
        else:  # posti tolti dal Registro: via il numero
            s = re.sub(G0, '<div><h4>Gruppi</h4><p>Piccoli gruppi, con supporto individuale</p></div>', s, count=1)
        s = testi_corso(s, nome)
        ii = insegnanti(nome)
        riga('Insegnant[ei]', elenco(ii) if ii else '')
        if len(ii) > 1:
            s = s.replace('<h4>Insegnante</h4>', '<h4>Insegnanti</h4>', 1)
        elif ii:
            s = s.replace('<h4>Insegnanti</h4>', '<h4>Insegnante</h4>', 1)
        if q:
            # numero di lezioni nei testi (descrizioni, durata)
            m = re.search(r'<div class="cifra">.*?<small>[^<]*?(\d+ (?:lezioni|incontri))', s, re.S)
            if m and q['n'] and m.group(1) != q['n']:
                capo, lst, coda = re.split(r'(<div class="listino">.*?</div></div>)', s, maxsplit=1, flags=re.S)
                s = re.sub(rf'\b{m.group(1)}\b(?! entro)', q['n'], capo) + lst + coda
                ore = int(q['n'].split()[0]) * 2
                s = re.sub(r'totale \d+ ore', f'totale {ore} ore', s)
                s = re.sub(r'\d+ ore in tutto', f'{ore} ore in tutto', s)
            pz = ('<span class=da>da</span> ' if q['da'] else '') + _eur(q['prezzo'])
            s = re.sub(r'<div class="cifra">.*?</div>', lambda m: f'<div class="cifra">{pz}<small>{esc(q["sotto"])}</small></div>', s, count=1, flags=re.S)
            # lezione di prova: compare e sparisce con la voce del listino
            SP, BT = '<span>Prova gratuita</span>', '<a class="btn ghost" href="#prenota" data-prova>Prova gratuita</a>'
            if q['prova']:
                if SP not in s:
                    s = re.sub(r'(<div class="meta">(?:<span>[^<]*</span>)*)', lambda m: m.group(1) + SP, s, count=1)
                if BT not in s:
                    s = s.replace('<div class="ctas"><a class="btn" href="#prenota">Prenota</a>', '<div class="ctas"><a class="btn" href="#prenota">Prenota</a>' + BT, 1)
            else:
                s = s.replace(SP, '').replace(BT, '').replace(' Prova gratuita. LabCreativo', ' LabCreativo')
            s = re.sub(r'(<(?:div|span) data-se-prova)( hidden)?>', lambda m: m.group(1) + ('' if q['prova'] else ' hidden') + '>', s)
        # dati per Google
        def ld(m):
            try:
                j = json.loads(m.group(1))
            except ValueError:
                return m.group(0)
            for g in j.get('@graph', []):
                if g.get('@type') == 'Course':
                    if q and 'offers' in g:
                        g['offers']['price'] = f"{q['prezzo']:g}"
                        if pieno(nome):
                            g['offers']['availability'] = 'https://schema.org/SoldOut'
                        else:
                            g['offers'].pop('availability', None)
                    ist = g.get('hasCourseInstance') or {}
                    if ii and 'instructor' in ist:
                        pp = [{'@type': 'Person', 'name': n} for n in ii]
                        ist['instructor'] = pp[0] if len(pp) == 1 else pp
            return _ld(j)
        s = re.sub(LD, ld, s, flags=re.S)
        return re.sub('\x00(\\d+)\x00', lambda m: carte[int(m.group(1))], s)

    def eventi(s):
        """workshop per Google: rifatti ogni notte dagli articoli della pagina e dal Registro"""
        ev = []
        for w in wss:
            m = re.search(r'<article class="ws[^"]*" id="(ws-[^"]+)"[^>]*? data-ws="' + re.escape(w['id']) + r'".*?</article>', s, re.S)
            if not m:
                continue
            a = m.group(0)
            t = re.search(r'<div class="ws-prose"><p>(.*?)</p>', a, re.S)
            img = re.search(r'data-img="([^"]+)"', a) or re.search(r'<img src="([^"]+)"', a)
            quando = lambda h: dt.datetime.fromisoformat(f"{w['data']}T{h}:00").replace(tzinfo=ROMA).isoformat()
            e = {'@type': 'Event', 'name': w['titolo'], 'description': html.unescape(re.sub(r'<[^>]+>', '', t.group(1))) if t else w['titolo'],
                 'startDate': quando(w['inizio']) if w.get('inizio') else w['data']}
            if w.get('fine'):
                e['endDate'] = quando(w['fine'])
            url = 'https://www.labcreativo.it/workshop.html#' + m.group(1)
            e.update({'eventStatus': 'https://schema.org/EventScheduled', 'eventAttendanceMode': 'https://schema.org/OfflineEventAttendanceMode',
                      'location': {'@type': 'Place', 'name': 'LabCreativo', 'address': {'@type': 'PostalAddress', 'streetAddress': 'Via Merulana 198', 'postalCode': '00185',
                                   'addressLocality': 'Roma', 'addressRegion': 'RM', 'addressCountry': 'IT'}},
                      'image': 'https://www.labcreativo.it/' + (re.sub(r'img/web/([\w-]+)/([\w-]+)-\d+\.webp', r'img/\1/\2.jpg', img.group(1)) if img else 'img/og/index.jpg'), 'organizer': {'@id': 'https://www.labcreativo.it/#labcreativo'}})
            if w.get('prezzo') not in (None, ''):
                e['offers'] = {'@type': 'Offer', 'price': f"{float(w['prezzo']):g}", 'priceCurrency': 'EUR',
                               'availability': 'https://schema.org/' + ('SoldOut' if ws_stato(w) == 'Completo' else 'InStock'), 'url': url}
            ev.append(e)

        def ld(m):
            try:
                j = json.loads(m.group(1))
            except ValueError:
                return m.group(0)
            j['@graph'] = [g for g in j.get('@graph', []) if g.get('@type') != 'Event'] + ev
            return _ld(j)
        return re.sub(LD, ld, s, count=1, flags=re.S)

    def locandina_ws(a, w):
        """locandina con data (e prezzo) stampati: se il Registro cambia, al suo posto va una foto del Lab"""
        k = re.search(r'data-mostra="([^"]*)" data-vale="([^"]*)" data-loc="([^"]*)"', a)
        if not k:
            return a
        h = w['data'] + (' ' + (w.get('inizio') or '') if 'ora' in k.group(1) else '') + (' ' + _prezzo(w.get('prezzo')) if 'prezzo' in k.group(1) else '')
        if not k.group(2):
            a = a.replace('data-vale=""', f'data-vale="{esc(h)}"', 1)
        img = k.group(3) if k.group(2) in ('', h) else 'img/foto/lab-sala.jpg'
        return re.sub(r'(<button class="locandina" data-img=")[^"]*("[^>]*>\s*<img src=")[^"]*', lambda m: m.group(1) + img + m.group(2) + img, a, count=1)

    def serali():
        """Pagina corsi-serali-roma.html: turni dal lunedi' al venerdi' che iniziano dalle 18:00, con prezzi dal listino."""
        voci = {}
        for nome, fa in attivi.items():
            l = [f for f in fa if f['g'] <= 5 and f['i'] >= '18:00']
            if l:
                voci[nome] = l
        if not voci:
            return ('<section id="corsi-sera"><div class="wrap"><p class="lead">In questo momento non ci sono turni serali aperti. '
                    '<a href="corsi.html">Guarda tutti i corsi</a> o scrivici: ti avvisiamo appena partono.</p></div></section>')
        listino = (sito.get('listino') or {}).get('corsi') or {}

        def quota(nome):
            for v in (listino.get(nome) or {}).get('voci') or []:
                if isinstance(v, dict) and float(v.get('prezzo') or 0) > 0:
                    return f'<p class="ser-q"><b>{esc(_eur(v["prezzo"]))}</b><span>{esc((v.get("voce") or "").strip())}</span></p>'
            return ''
        # il corso con piu' turni serali per primo
        ordine = sorted(voci, key=lambda n: (-len(voci[n]), (list(CORSI) + [x for x in attivi if x not in CORSI]).index(n)))
        schede = ''
        for n in ordine:
            pg, voce, _ = pagina(n)
            foto, frase = SERALI.get(n, ('lab-sala', _desc(n)))
            turni = ''.join(f"<li><b>{GIORNI[f['g']]}</b> {f['i']}–{f['f']}" + (f" <small>dal {f['dal'].day} {MESI[f['dal'].month - 1]}</small>" if f['dal'] else '') + (f" <small>{f['st']}</small>" if f['st'] else '') + '</li>' for f in voci[n])
            schede += (f'<article class="ser-c"><a class="ser-f" href="{pg}" tabindex="-1" aria-hidden="true"><img src="img/foto/{foto}.jpg" alt="" loading="lazy"></a>'
                       f'<div class="ser-t"><h3><a href="{pg}">{esc(voce)}</a></h3>' + (f'<p>{esc(frase)}</p>' if frase else '') +
                       f'<ul class="ser-o">{turni}</ul>{quota(n)}'
                       + (f'<div class="ctas"><a class="btn" href="{pg}#prenota">Prenota</a><a class="btn ghost" href="{pg}">Scopri il corso</a></div>' if n in CORSI else f'<div class="ctas"><a class="btn" href="{pg}">Prenota</a></div>') + '</div></article>')
        giorni = ''
        for g in range(1, 6):
            l = sorted([(f['i'], f['f'], n) for n in voci for f in voci[n] if f['g'] == g])
            if l:
                giorni += f'<li><b>{GIORNI[g]}</b><span>' + ''.join(f'<a href="{pagina(n)[0]}">{esc(pagina(n)[2])} <i>{i}–{f}</i></a>' for i, f, n in l) + '</span></li>'
        inizio = min(f['i'] for l in voci.values() for f in l)
        fine = max(f['f'] for l in voci.values() for f in l)
        return (f'<section id="corsi-sera" style="padding-top:40px"><div class="wrap"><span class="eyebrow">Dalle {inizio} alle {fine}</span>'
                f'<h2 class="h-sec" style="margin-top:14px">I corsi della <em>sera</em></h2><div class="ser-l">{schede}</div></div></section>'
                f'<section class="persone"><div class="wrap"><span class="eyebrow">Quando sei libera?</span>'
                f'<h2 class="h-sec" style="margin-top:14px">Scegli la tua <em>serata</em></h2><ul class="ser-g">{giorni}</ul></div></section>')

    def ws_testo_data(w):
        x = d(w['data'])
        t = data_lunga(x)
        if w.get('inizio'):
            t += f", ore {ora(w['inizio'])}"
            if w.get('fine'):
                t += f"–{ora(w['fine'])}"
        return t

    def ws_durata(w):
        if not (w.get('inizio') and w.get('fine')):
            return None
        a = dt.datetime.strptime(w['inizio'], '%H:%M'); b = dt.datetime.strptime(w['fine'], '%H:%M')
        m = int((b - a).total_seconds() // 60)
        if m <= 0:
            return None
        h, r = divmod(m, 60)
        if r == 0:
            return f"{h} ore" if h != 1 else "1 ora"
        return f"{h} ore e {r} minuti" if h else f"{r} minuti"

    def ws_stato(w):
        if w['liberi'] is not None and w['liberi'] <= 0:
            return 'Completo'
        if w['liberi'] is not None and w['liberi'] <= 3:
            return 'Ultimi posti'
        return w.get('nota') or ''

    def ws_cta(w):
        url = (w.get('eventbrite') or {}).get('url')
        tt = w['titolo'] if w['titolo'].lower().startswith('workshop') else 'workshop ' + w['titolo']
        testo = f"Buongiorno, vorrei prenotare il {tt} di {data_lunga(d(w['data'])).lower()}. (SITO-WORKSHOP)"
        h = '<div class="ctas">'
        # iscrizioni solo su WhatsApp, come per i corsi (deciso da Giorgio il 20/12/2026: niente link a Eventbrite sul sito)
        h += f'<a class="btn wa" href="https://wa.me/{WA}?text={_q(testo)}" target="_blank" rel="noopener">{"Lista d&#x27;attesa su WhatsApp" if ws_stato(w) == "Completo" else "Iscriviti su WhatsApp"} ↗</a>'
        if ws_stato(w) != 'Completo':  # apre il modulo della pagina Prenota con questo workshop gia' scelto
            h += f'<a class="btn ghost" href="prenota.html?corso={urllib.parse.quote(w["titolo"] + " – " + data_lunga(d(w["data"])).lower())}">Usa il modulo</a>'
        h += '</div>'
        return h

    def ws_data_span(w):
        x = d(w['data'])
        t = data_lunga(x)
        if w.get('inizio'):
            t += f" · ore {ora(w['inizio'])}"
        st = ws_stato(w)
        if st:
            t += f" · {st}"
        pr = f"<b>{_prezzo(w.get('prezzo'))}</b>" if w.get('prezzo') not in (None, '') else ''
        return f'<span class="ws-data">{t}{pr}</span>'

    def rifare(a, w):
        """l'articolo gia' in pagina non va piu' bene: era una scheda semplice e ora c'e' quella pronta, o nel Registro se n'e' scelta un'altra"""
        k = re.search(r'data-scheda="([\w-]+)"', a)
        if not k:
            return bool(w['scheda']) and '<div class="ws-loc"><img' in a
        return bool(w['scelta']) and (w['scheda'] != k.group(1) or w['titolo_suo'] != ('data-titolo="registro"' in a))

    def aggiorna_articolo(art, w):
        if 'data-titolo="registro"' in art or 'data-scheda="' not in art:
            art = re.sub(r'<h3>.*?</h3>', lambda m: f'<h3>{esc(w["titolo"])}</h3>', art, count=1, flags=re.S)
        art = re.sub(r'data-until="[^"]*"', f'data-until="{w["data"]}"', art, count=1)
        art = re.sub(r'<span class="ws-data">.*?</span>', lambda m: ws_data_span(w), art, count=1, flags=re.S)

        def dd(nome, val, dopo=None):
            nonlocal art
            pat = rf'(<div><dt>{nome}</dt><dd>)(.*?)(</dd></div>)'
            if re.search(pat, art, re.S):
                if val is None:
                    return
                art = re.sub(pat, lambda m: m.group(1) + val + m.group(3), art, count=1, flags=re.S)
            elif val is not None and dopo:
                art = re.sub(rf'(<div><dt>{dopo}</dt><dd>.*?</dd></div>)',
                             lambda m: m.group(1) + f'<div><dt>{nome}</dt><dd>{val}</dd></div>', art, count=1, flags=re.S)
        dd('Data', ws_testo_data(w))
        dd('Durata', ws_durata(w), dopo='Data')
        q = re.search(r'<div><dt>Quota</dt><dd>(.*?)</dd></div>', art, re.S)
        if q and w.get('prezzo') not in (None, ''):
            resto = re.sub(r'^\s*\d+(?:[.,]\d+)?\s*€', '', q.group(1))
            dd('Quota', _prezzo(w['prezzo']) + resto)
        elif q and not re.match(r'\s*\d', q.group(1)):  # scheda riusata e prezzo non ancora scritto nel Registro
            art = art.replace(q.group(0), '', 1)
        if w.get('insegnante'):
            dd('Con', esc(w['insegnante']))
        art = re.sub(r'<div class="ctas">.*?</div>', lambda m: ws_cta(w), art, count=1, flags=re.S)
        return locandina_ws(art, w)

    def articolo_da_scheda(w):
        """nuova edizione di un workshop gia' fatto: stesso testo e stessa locandina, date e prezzi dal Registro"""
        k = w['scheda']
        a = schede_ws[k]['art'].replace('data-ws=""', f'data-ws="{w["id"]}"', 1)
        a = a.replace(f'id="ws-{k}"', f'id="ws-{_anc(w)}"', 1)
        if w['titolo_suo']:
            a = a.replace(f' data-scheda="{k}"', f' data-scheda="{k}" data-titolo="registro"', 1)
        return aggiorna_articolo(a, w)

    def ws_fatti(in_programma):
        """locandine dei workshop gia' fatti, tranne quelli di nuovo in programma"""
        h = ''
        for k, x in schede_ws.items():
            b = re.search(r'<button class="locandina".*?</button>', x['art'], re.S)
            t = re.search(r'<h3>(.*?)</h3>', x['art'], re.S)
            if k not in in_programma and b and t:
                h += f'<figure data-scheda="{k}">{b.group(0)}<figcaption>{t.group(1)}<small>{esc(x.get("didascalia", ""))}</small></figcaption></figure>'
        return h

    def articolo_nuovo(w, rev):
        x = d(w['data'])
        desc = w.get('desc') or 'Un laboratorio creativo di poche ore: si prova una tecnica nuova e si torna a casa con un lavoro finito.'
        info = f'<div><dt>Data</dt><dd>{ws_testo_data(w)}</dd></div>'
        if ws_durata(w):
            info += f'<div><dt>Durata</dt><dd>{ws_durata(w)}</dd></div>'
        if w.get('prezzo') not in (None, ''):
            info += f'<div><dt>Quota</dt><dd>{_prezzo(w["prezzo"])}</dd></div>'
        if w.get('insegnante'):
            info += f'<div><dt>Con</dt><dd>{esc(w["insegnante"])}</dd></div>'
        info += '<div><dt>Dove</dt><dd>LabCreativo, Via Merulana 198 · Metro Vittorio Emanuele</dd></div>'
        img = 'img/foto/lab-sala.jpg'
        return (f'<article class="ws{" rev" if rev else ""}" id="ws-{w["id"]}" data-ws="{w["id"]}" data-until="{w["data"]}">\n'
                f'  <div class="ws-loc"><img src="{img}" alt="{esc(w["titolo"])} al LabCreativo" loading="lazy"></div>\n'
                f'  <div class="ws-txt">\n    {ws_data_span(w)}\n    <h3>{esc(w["titolo"])}</h3>\n'
                f'    <div class="ws-prose"><p>{esc(desc)}</p></div>\n'
                f'    <dl class="ws-info">{info}</dl>\n    {ws_cta(w)}\n  </div>\n</article>')

    def nav_ws():
        h = '<nav class="arrivo ws-nav" aria-label="Workshop in programma">'
        for w in wss:
            h += f'<a href="#ws-{_anc(w)}" data-until="{w["data"]}"><span>{data_lunga(d(w["data"]))}</span><b>{esc(w["titolo"])}</b></a>'
        return h + '</nav>'

    # indirizzo di ogni workshop nella pagina (#ws-...): quello che ha gia', o quello della scheda se e' libero
    anc = {}
    if os.path.exists(pw):
        for t in re.findall(r'<article class="ws[^>]*>', open(pw, encoding='utf-8').read()):
            m = re.search(r'data-ws="([^"]+)"', t)
            if m and m.group(1) in {w['id'] for w in wss}:
                anc[m.group(1)] = re.search(r'id="ws-([^"]+)"', t).group(1)
    for w in wss:
        if w['id'] not in anc and w['scheda'] and w['scheda'] not in anc.values():
            anc[w['id']] = w['scheda']

    def _anc(w):
        return anc.get(w['id'], w['id'])

    # listino: per ogni pagina di corso le voci nuove e i prezzi vecchi -> nuovi (per riquadro prezzo e schede)
    LST = {}
    for nome, c in ((sito.get('listino') or {}).get('corsi') or {}).items():
        if nome not in CORSI or not isinstance(c, dict):
            continue
        voci = [v for v in (c.get('voci') or []) if isinstance(v, dict) and (v.get('voce') or '').strip()]
        if not voci:
            continue
        pg = os.path.join(cart, CORSI[nome][0])
        vecchio = ''
        if os.path.exists(pg):
            mm = re.search(r'<div class="listino">.*?</div></div>', open(pg, encoding='utf-8').read(), re.S)
            vecchio = mm.group(0) if mm else ''
        prezzi = sorted({float(v.get('prezzo') or 0) for v in voci if float(v.get('prezzo') or 0) > 0})
        LST[CORSI[nome][0]] = {'voci': voci, 'mappa': listino_mappa(vecchio, voci), 'voce': CORSI[nome][1],
                               'amts': [int(x) if x == int(x) else x for x in prezzi[:4]]}

    cambiate = []
    for f in sorted(os.listdir(cart)):
        if not f.endswith('.html'):
            continue
        p = os.path.join(cart, f)
        s = open(p, encoding='utf-8').read()
        o = s
        # listino prezzi della pagina del corso e riquadro "riservati ora il tuo posto"
        if f in LST:
            L = LST[f]
            s = sostituisci(s, r'<div class="listino">.*?</div></div>', listino_html(L['voci']), flags=re.S)
        # schede dei corsi in tutte le pagine, e il resto della pagina del corso
        s = re.sub(r'<a class="card-c" href="([^"]+)".*?</a>',
                   lambda m: next((scheda(m.group(0), n) for n, v in CORSI.items() if v[0] == m.group(1)), m.group(0)), s, flags=re.S)
        for nome, v in CORSI.items():
            if f == v[0]:
                s = pagina_corso(s, nome)
        if f == 'corsi.html':  # corsi nuovi senza pagina
            s = re.sub(r'<a class="card-c"[^>]*data-reg="corso">.*?</a>', '', s, flags=re.S)
            s = re.sub(r'(<div class="catalogo" id="catalogo">(?:<a class="card-c".*?</a>)*)', lambda m: m.group(1) + schede_nuove(), s, count=1, flags=re.S)
        # frasi sulla lezione di prova (pagina Corsi, domande frequenti)
        np = elenco([CORSI[n][2].lower() for n in PROVA]) if PROVA else ''
        s = re.sub(r'(<span data-reg="prova">).*?(</span>)', lambda m: m.group(1) + (f'Per {np} puoi fare una prova gratuita.' if np else '') + m.group(2), s, flags=re.S)
        s = re.sub(r'(<span data-reg="prova-faq">).*?(</span>)', lambda m: m.group(1) + (f'Sì, per {np} la prima lezione è gratuita: se continui, conta come la prima del pacchetto. Prenotala dal modulo.' if np else
                   'Al momento non ci sono lezioni di prova: scrivici e ti aiutiamo a scegliere il corso giusto.') + m.group(2), s, flags=re.S)
        s = apertura(s)
        s = re.sub(r'(<div data-reg="recuperi">).*?(</div>)', lambda m: m.group(1) + faq_recuperi() + m.group(2), s, count=1, flags=re.S)
        mesi_gc = int(testi.get('giftMesi') or 0)
        if mesi_gc:
            txt = f"{mesi_gc} mes{'e' if mesi_gc == 1 else 'i'}"
            s = re.sub(r'(<span data-testo="gift-mesi">)[^<]*', lambda m: m.group(1) + txt, s)
            if f == 'regalo.html':
                s = re.sub(r"(Valida )\d+ mes[ei]( dall)", lambda m: m.group(1) + txt + m.group(2), s)
        # gift card: importi proposti per corso
        if f in ('gift-card.html', 'crea-gift-card.html'):
            for pgc, L in LST.items():
                s = re.sub(r"(<option data-amts=')[^']*('>" + re.escape(L['voce']) + r")",
                           lambda m: m.group(1) + json.dumps(L['amts']) + m.group(2), s)
            pp = sorted({int(float(w['prezzo'])) for w in wss if w.get('prezzo') not in (None, '') and float(w['prezzo']) > 0})
            if pp:
                s = re.sub(r"(<option data-amts=')[^']*('>Un workshop)", lambda m: m.group(1) + json.dumps(pp[:4]) + m.group(2), s)
        # orario settimanale
        if '<div class="settimana">' in s:
            s = sostituisci(s, r'<div class="settimana">.*?</table></div>', settimana())
        # pagina del corso: turni e orari + scelta orario del modulo
        for nome, (pg, voce, lab) in CORSI.items():
            if f == pg:
                if '<div class="orari">' in s:
                    s = sostituisci(s, r'<div class="orari">(?:<div class="g">.*?</div></div>)*</div>', orari(nome))
                opts = ''.join(f'<option>{esc(t)}</option>' for t in scelte(nome)) + '<option>Da concordare con la segreteria</option>'
                s = re.sub(r'(<select id="p-[a-z-]+-orario" name="orario" data-orario>).*?(</select>)',
                           lambda m: m.group(1) + opts + m.group(2), s, flags=re.S)
                if Q.get(nome):  # formule gia' in elenco nel modulo della pagina
                    fo = '<option>Vorrei un consiglio</option>' + ''.join(f'<option>{esc(t)}</option>' for t in Q[nome]['formule'])
                    s = re.sub(r'(<select id="p-[a-z-]+-pack"[^>]*>).*?(</select>)', lambda m: m.group(1) + fo + m.group(2), s, flags=re.S)
        # schede corso: turni
        def meta(m):
            href = m.group(1)
            nome = next((n for n, v in CORSI.items() if v[0] == href), None)
            if not nome:
                return m.group(0)
            return re.sub(r'(<div class="meta"><span>[^<]*</span><span>)[^<]*(</span></div>)',
                          lambda k: k.group(1) + esc(meta_turni(nome)) + k.group(2), m.group(0), count=1)
        s = re.sub(r'<a class="card-c" href="([^"]+)"[^>]*>(?:(?!</a>).)*</a>', meta, s, flags=re.S)
        # modulo: turni dei corsi
        def dx(m):
            val = html.unescape(m.group(1)); x = json.loads(html.unescape(m.group(2)))
            nome = next((n for n, v in CORSI.items() if v[1] == val), None)
            if nome:
                x['s'] = scelte(nome)
                if Q.get(nome):
                    x['p'] = Q[nome]['formule']
            return f'<option value="{esc(val)}" data-x="{esc(json.dumps(x, ensure_ascii=False))}"{m.group(3) or ""}>'
        # anche la voce gia' selezionata nelle pagine dei singoli corsi (" selected")
        s = re.sub(r'<option value="([^"]*)" data-x="([^"]*)"( selected)?>', dx, s)
        # modulo: workshop
        if 'Workshop – prossimo evento' in s:
            s = re.sub(r'<option value="([^"]*)" data-x="[^"]*"( data-reg="ws")?>[^<]*</option>',
                       lambda m: m.group(0) if (html.unescape(m.group(1)) in WS_FISSI or not (m.group(2) or 'Data del workshop' in html.unescape(m.group(0)))) else '', s)
            nuove = ''
            for w in wss:
                if ws_stato(w) == 'Completo':
                    continue
                val = f"{w['titolo']} – {data_lunga(d(w['data'])).lower()}"
                xx = {"s": [ws_testo_data(w)], "p": ["Workshop / evento singolo"]}
                nuove += f'<option value="{esc(val)}" data-x="{esc(json.dumps(xx, ensure_ascii=False))}" data-reg="ws">{esc(val)}</option>'
            # corsi del Registro che non hanno ancora una pagina sul sito: entrano nel modulo con i loro turni
            s = re.sub(r'<option value="[^"]*" data-x="[^"]*" data-reg="corso">[^<]*</option>', '', s)
            extra = ''
            for n in attivi:
                if n not in CORSI and n not in WS_FISSI:
                    xx = {"s": scelte(n), "p": Q[n]['formule'] if Q.get(n) else []}
                    extra += f'<option value="{esc(n)}" data-x="{esc(json.dumps(xx, ensure_ascii=False))}" data-reg="corso">{esc(n)}</option>'
            s = s.replace('<option value="Workshop – prossimo evento"', extra + nuove + '<option value="Workshop – prossimo evento"', 1)
        # pagina dei corsi serali
        if f == 'corsi-serali-roma.html':
            s = re.sub(r'(<!-- SERALI:[^>]*-->\n).*?(<!-- /SERALI -->)', lambda m: m.group(1) + serali() + '\n' + m.group(2), s, count=1, flags=re.S)
        # pagina workshop
        if f == 'workshop.html':
            arts = re.findall(r'<article class="ws[^"]*"[^>]*>.*?</article>', s, re.S)
            per_id = {}
            for a in arts:
                m = re.search(r'data-ws="([^"]+)"', a)
                if m:
                    per_id[m.group(1)] = a
                    anc[m.group(1)] = re.search(r'id="ws-([^"]+)"', a).group(1)
            # la scheda di ogni workshop della pagina si salva senza date: cosi' una nuova edizione la ritrova pronta
            for a in arts:
                k = re.search(r'data-scheda="([\w-]+)"', a)
                if k and k.group(1) in schede_ws:
                    k = k.group(1)
                    if 'data-titolo="registro"' in a:  # il titolo di questa edizione non cambia quello della scheda
                        h = re.search(r'<h3>.*?</h3>', schede_ws[k]['art'], re.S).group(0)
                        a = re.sub(r'<h3>.*?</h3>', lambda m: h, a.replace(' data-titolo="registro"', '', 1), count=1, flags=re.S)
                    n = foto_leggere(senza_date(a, k), cart)
                    if n != schede_ws[k]['art']:
                        schede_ws[k]['art'] = n
                        meta_s = json.dumps({x: v for x, v in schede_ws[k].items() if x != 'art'}, ensure_ascii=False)
                        open(os.path.join(cart, 'strumenti', 'schede', k + '.html'), 'w', encoding='utf-8').write(f'<!-- {meta_s} -->\n{n}\n')
                        cambiate.append(f'strumenti/schede/{k}.html')
            nuovi = []
            for i, w in enumerate(wss):
                rev = i % 2 == 1
                if w['id'] in per_id and not rifare(per_id[w['id']], w):
                    a = aggiorna_articolo(per_id[w['id']], w)
                    a = re.sub(r'<article class="ws(?: rev)?"', f'<article class="ws{" rev" if rev else ""}"', a, count=1)
                elif w['scheda']:
                    a = articolo_da_scheda(w)
                    a = re.sub(r'<article class="ws(?: rev)?"', f'<article class="ws{" rev" if rev else ""}"', a, count=1)
                else:
                    a = articolo_nuovo(w, rev)
                nuovi.append(a)
            m = re.search(r'<div class="ws-list">(.*?</article>)</div>', s, re.S)
            if m:
                s = s[:m.start(1)] + ''.join(nuovi) + s[m.end(1):]
            elif nuovi:
                s = s.replace('<div class="ws-list"></div>', '<div class="ws-list">' + ''.join(nuovi) + '</div>')
            in_prog = set(re.findall(r'data-scheda="([\w-]+)"', ''.join(nuovi)))
            s = re.sub(r'(<!-- WS-FATTI:[^>]*-->).*?(<!-- /WS-FATTI -->)', lambda m: m.group(1) + ws_fatti(in_prog) + m.group(2), s, count=1, flags=re.S)
            s = sostituisci(s, r'<nav class="arrivo ws-nav"[^>]*>.*?</nav>', nav_ws())
            s = eventi(s)
        # home: elenco dei corsi (giorni, prezzo) e prossimi workshop
        if f == 'index.html':
            s = re.sub(r'(<!-- HOME-CORSI -->\n).*?(<!-- /HOME-CORSI -->)', lambda m: m.group(1) + home_corsi() + '\n' + m.group(2), s, count=1, flags=re.S)
            s = re.sub(r'(<!-- HOME-WS -->\n).*?(<!-- /HOME-WS -->)', lambda m: m.group(1) + home_ws() + '\n' + m.group(2), s, count=1, flags=re.S)
        s = foto_leggere(s, cart)
        if s != o:
            open(p, 'w', encoding='utf-8').write(s)
            cambiate.append(f)
    # pannello di controllo del Registro (Report -> Sito web): sezioni, corsi nascosti, avviso, testi della home.
    # Lo legge main.js a ogni visita (config.json), cosi' non serve toccare le pagine.
    def _testo(v, n):
        return re.sub(r'\s+', ' ', str(v or '')).strip()[:n]
    av = sito.get('avviso') or {}
    link = _testo(av.get('link'), 300)
    if link and not re.match(r'^(https://|[a-z0-9-]+\.html(#[\w-]+)?$)', link):
        link = ''
    hm = sito.get('home') or {}
    # corsi spenti dal pannello, chiusi o tolti dal Registro: spariscono da elenchi, menu e modulo
    vivi = {c.get('nome') for c in corsi.get('lista', []) if not (c.get('chiuso') and str(c['chiuso'])[:10] <= oggi.isoformat())}
    fuori = {n for n in CORSI if n in spenti or (vivi and n not in vivi)}
    cfg = {
        'sezioni': {k: v is not False for k, v in (sito.get('sezioni') or {}).items()},
        'corsiOff': [{'pagina': CORSI[n][0], 'voce': CORSI[n][1]} for n in sorted(fuori)],
        'avviso': {'testo': _testo(av.get('testo'), 220), 'link': link, 'dal': _testo(av.get('dal'), 10), 'fino': _testo(av.get('fino'), 10)} if av.get('on') and _testo(av.get('testo'), 220) else None,
        'home': {'titolo': _testo(hm.get('titolo'), 90), 'sottotitolo': _testo(hm.get('sottotitolo'), 400)},
    }
    pc = os.path.join(cart, 'config.json')
    fch = os.path.join(os.path.dirname(os.path.abspath(fc)), 'chiusure.json')
    if os.path.exists(fch):
        ch = json.load(open(fch, encoding='utf-8')) or {}
        cfg['chiusure'] = chiusure(ch, oggi)
        cfg['annullate'] = lezioni_annullate(ch, (json.load(open(fc, encoding='utf-8')) or {}).get('lista') or [], oggi)
    elif os.path.exists(pc):
        vc = json.load(open(pc, encoding='utf-8'))
        cfg['chiusure'] = vc.get('chiusure') or []
        cfg['annullate'] = [a for a in vc.get('annullate') or [] if a.get('data', '') >= oggi.isoformat()]
    nuovo_cfg = json.dumps(cfg, ensure_ascii=False, indent=1, sort_keys=True) + '\n'
    vecchio_cfg = open(pc, encoding='utf-8').read() if os.path.exists(pc) else ''
    if nuovo_cfg != vecchio_cfg:
        open(pc, 'w', encoding='utf-8').write(nuovo_cfg)
        cambiate.append('config.json')
    print(json.dumps({'cambiate': cambiate, 'corsi': {k: len(v) for k, v in attivi.items()}, 'workshop': [w['nome'] for w in wss]}, ensure_ascii=False))


LD = r'<script type="application/ld\+json">(.*?)</script>'


def _ld(j):
    return '<script type="application/ld+json">' + json.dumps(j, ensure_ascii=False).replace('</', '<\\/') + '</script>'


def _prezzo(p):
    try:
        v = float(p)
        return (f"{int(v)} €" if v == int(v) else f"{v:.2f}".replace('.', ',') + ' €')
    except Exception:
        return f"{p} €"


def _q(t):
    from urllib.parse import quote
    return quote(t, safe='')


if __name__ == '__main__':
    main()
