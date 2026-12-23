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
import sys, os, re, json, html, urllib.parse, datetime as dt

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
        out.append({'g': f['giorno'], 'i': f['inizio'], 'f': f['fine'], 'dal': inizio})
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
        firma = tuple((x['i'], x['f'], x['dal']) for x in l)
        firme.setdefault(firma, []).append(g)
    out = []
    for firma, gs in sorted(firme.items(), key=lambda kv: min(kv[1])):
        etich = unisci_giorni(sorted(gs))
        slots = []
        for i, f, dal in firma:
            t = f"{i}–{f}"
            if dal:
                t += f" · dal {dal.day} {MESI[dal.month - 1]}"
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

def main():
    cart, fc, fw, fs = sys.argv[1:5]
    oggi = d(sys.argv[5]) if len(sys.argv) > 5 else dt.date.today()
    corsi = json.load(open(fc, encoding='utf-8'))
    wsl = json.load(open(fw, encoding='utf-8'))
    sito = json.load(open(fs, encoding='utf-8'))
    FASCE_OFF.update(sito.get('fasceOff') or {})

    attivi = {}  # nome -> fasce
    spenti = {n for n, v in (sito.get('corsi') or {}).items() if isinstance(v, dict) and v.get('on') is False}
    for c in corsi.get('lista', []):
        if c.get('chiuso') or c.get('nome') in spenti:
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
            if m and h:
                titoli[m.group(1)] = html.unescape(re.sub(r'<[^>]+>', '', h.group(1))).strip()
    for w in wss:
        t = titoli.get(w['id']) or re.sub(r"(\w)' (\w)", r"\1'\2", w['nome']).strip()
        w['titolo'] = t[:1].upper() + t[1:]

    def pagina(nome):
        return CORSI.get(nome, ('corsi.html', nome, nome))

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
            out.append(t)
        return out

    def meta_turni(nome):
        sc = scelte(nome)
        if not sc:
            return 'Nuove date in arrivo'
        if len(sc) == 1:
            return sc[0].replace(' · ', ' ', 1)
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
                m = re.search(r'<a class="card-c" href="' + re.escape(pg) + r'"[^>]*>(?:(?!</a>).)*?<span class="prezzo-mini">(.*?)</span>\s*(?:</|<)', schede, re.S)
                prezzo = html.unescape(re.sub(r'<[^>]+>', '', m.group(1))).strip() if m else ''
                pag = leggi(pg)
                n = re.search(r'<div class="cifra">.*?<small>[^<]*?(\d+ (?:lezioni|incontri))', pag, re.S)
                if prezzo and n:
                    prezzo += ', ' + n.group(1)
                if 'data-prova' in pag:
                    segni += '<i data-prova>Prova gratuita</i>'
            else:
                pg, voce = 'prenota.html?corso=' + urllib.parse.quote(nome), nome
            if nuovo and oggi <= d(nuovo):
                segni += f'<i data-until="{nuovo}">Nuovo</i>'
            out += (f'<a class="hm-c" href="{esc(pg)}"><img src="img/foto/{foto}.jpg" alt="" width="96" height="96" loading="lazy" style="object-position:{punto}">'
                    f'<span class="hm-t"><b>{esc(voce)}</b>{segni}<small>{esc(home_giorni(nome))}</small>' + (f'<strong>{esc(prezzo)}</strong>' if prezzo else '') + f'</span>{FRECCIA}</a>\n')
        return out.rstrip('\n')

    def home_ws():
        l = [w for w in wss if ws_stato(w) != 'Completo'][:5]
        if not l:
            return ''
        pag = open(pw, encoding='utf-8').read() if os.path.exists(pw) else ''
        date = [d(w['data']) for w in l]
        mesi = {x.month for x in date}
        tit = f"Workshop di {MESI[date[0].month - 1]}" if len(mesi) == 1 else 'I prossimi workshop'
        sotto = 'Il sabato al Lab, un progetto da portare a casa.' if all(x.isoweekday() == 6 for x in date) else 'Poche ore al Lab, un progetto da portare a casa.'
        righe = ''
        for w, x in zip(l, date):
            m = re.search(r'id="ws-([^"]+)" data-ws="' + re.escape(w['id']) + '"', pag)
            t = re.sub(r'^Workshop (di |del |della )?', '', w['titolo'], flags=re.I).strip()
            righe += (f'<a class="hm-w" href="workshop.html#ws-{m.group(1) if m else w["id"]}" data-until="{w["data"]}"><b>{x.day}' + (f'<small>{MESI[x.month - 1][:3]}</small>' if len(mesi) > 1 else '')
                      + f'</b><span>{esc(t[:1].upper() + t[1:])}</span>{FRECCIA}</a>\n')
        return (f'<section class="hm-ws"><div class="wrap"><h2>{tit}</h2><p>{sotto}</p>\n<div class="hm-wl">{righe}</div></div></section>')

    def serali():
        """Pagina corsi-serali-roma.html: turni dal lunedi' al venerdi' che iniziano dalle 18:00, con prezzi dal listino."""
        voci = {}
        for nome, fa in attivi.items():
            l = [f for f in fa if f['g'] <= 5 and f['i'] >= '18:00']
            if l and nome in CORSI:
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
        ordine = sorted(voci, key=lambda n: (-len(voci[n]), list(CORSI).index(n)))
        schede = ''
        for n in ordine:
            pg, voce, _ = CORSI[n]
            foto, frase = SERALI.get(n, ('lab-sala', ''))
            turni = ''.join(f"<li><b>{GIORNI[f['g']]}</b> {f['i']}–{f['f']}" + (f" <small>dal {f['dal'].day} {MESI[f['dal'].month - 1]}</small>" if f['dal'] else '') + '</li>' for f in voci[n])
            schede += (f'<article class="ser-c"><a class="ser-f" href="{pg}" tabindex="-1" aria-hidden="true"><img src="img/foto/{foto}.jpg" alt="" loading="lazy"></a>'
                       f'<div class="ser-t"><h3><a href="{pg}">{esc(voce)}</a></h3>' + (f'<p>{esc(frase)}</p>' if frase else '') +
                       f'<ul class="ser-o">{turni}</ul>{quota(n)}'
                       f'<div class="ctas"><a class="btn" href="{pg}#prenota">Prenota</a><a class="btn ghost" href="{pg}">Scopri il corso</a></div></div></article>')
        giorni = ''
        for g in range(1, 6):
            l = sorted([(f['i'], f['f'], n) for n in voci for f in voci[n] if f['g'] == g])
            if l:
                giorni += f'<li><b>{GIORNI[g]}</b><span>' + ''.join(f'<a href="{CORSI[n][0]}">{esc(CORSI[n][2])} <i>{i}–{f}</i></a>' for i, f, n in l) + '</span></li>'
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

    def aggiorna_articolo(art, w):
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
        art = re.sub(r'<div class="ctas">.*?</div>', lambda m: ws_cta(w), art, count=1, flags=re.S)
        return art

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

    anc = {}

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
            s = re.sub(r'<div class="cifra">.*?</div>', lambda m: applica_mappa(m.group(0), L['mappa']), s, count=1, flags=re.S)
        # schede dei corsi (prezzo piccolo) in tutte le pagine
        for pgc, L in LST.items():
            s = re.sub(r'(<a class="card-c" href="' + re.escape(pgc) + r'"[^>]*>.*?<span class="prezzo-mini">)(.*?)(</span>)',
                       lambda m: m.group(1) + applica_mappa(m.group(2), L['mappa']) + m.group(3), s, flags=re.S)
        # gift card: importi proposti per corso
        if f in ('gift-card.html', 'crea-gift-card.html'):
            for pgc, L in LST.items():
                s = re.sub(r"(<option data-amts=')[^']*('>" + re.escape(L['voce']) + r")",
                           lambda m: m.group(1) + json.dumps(L['amts']) + m.group(2), s)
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
                    xx = {"s": scelte(n), "p": []}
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
            nuovi = []
            for i, w in enumerate(wss):
                rev = i % 2 == 1
                if w['id'] in per_id:
                    a = aggiorna_articolo(per_id[w['id']], w)
                    a = re.sub(r'<article class="ws(?: rev)?"', f'<article class="ws{" rev" if rev else ""}"', a, count=1)
                else:
                    a = articolo_nuovo(w, rev)
                nuovi.append(a)
            m = re.search(r'<div class="ws-list">(.*?</article>)</div>', s, re.S)
            if m:
                s = s[:m.start(1)] + ''.join(nuovi) + s[m.end(1):]
            elif nuovi:
                s = s.replace('<div class="ws-list"></div>', '<div class="ws-list">' + ''.join(nuovi) + '</div>')
            s = sostituisci(s, r'<nav class="arrivo ws-nav"[^>]*>.*?</nav>', nav_ws())
        # home: elenco dei corsi (giorni, prezzo) e prossimi workshop
        if f == 'index.html':
            s = re.sub(r'(<!-- HOME-CORSI -->\n).*?(<!-- /HOME-CORSI -->)', lambda m: m.group(1) + home_corsi() + '\n' + m.group(2), s, count=1, flags=re.S)
            s = re.sub(r'(<!-- HOME-WS -->\n).*?(<!-- /HOME-WS -->)', lambda m: m.group(1) + home_ws() + '\n' + m.group(2), s, count=1, flags=re.S)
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
    cfg = {
        'sezioni': {k: v is not False for k, v in (sito.get('sezioni') or {}).items()},
        'corsiOff': [{'pagina': CORSI[n][0], 'voce': CORSI[n][1]} for n in sorted(spenti) if n in CORSI],
        'avviso': {'testo': _testo(av.get('testo'), 220), 'link': link, 'dal': _testo(av.get('dal'), 10), 'fino': _testo(av.get('fino'), 10)} if av.get('on') and _testo(av.get('testo'), 220) else None,
        'home': {'titolo': _testo(hm.get('titolo'), 90), 'sottotitolo': _testo(hm.get('sottotitolo'), 400)},
    }
    pc = os.path.join(cart, 'config.json')
    fch = os.path.join(os.path.dirname(os.path.abspath(fc)), 'chiusure.json')
    if os.path.exists(fch):
        cfg['chiusure'] = chiusure(json.load(open(fch, encoding='utf-8')) or {}, oggi)
    elif os.path.exists(pc):
        cfg['chiusure'] = json.load(open(pc, encoding='utf-8')).get('chiusure') or []
    nuovo_cfg = json.dumps(cfg, ensure_ascii=False, indent=1, sort_keys=True) + '\n'
    vecchio_cfg = open(pc, encoding='utf-8').read() if os.path.exists(pc) else ''
    if nuovo_cfg != vecchio_cfg:
        open(pc, 'w', encoding='utf-8').write(nuovo_cfg)
        cambiate.append('config.json')
    print(json.dumps({'cambiate': cambiate, 'corsi': {k: len(v) for k, v in attivi.items()}, 'workshop': [w['nome'] for w in wss]}, ensure_ascii=False))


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
