# Aggiornamento automatico dal Registro

`aggiorna.py` allinea le pagine ai dati del Registro LabCreativo (il Registro guida sempre):
orario settimanale, turni delle pagine corso, scelte del modulo di prenotazione, numero di turni
nelle schede, workshop (date, orari, durata, quota, pulsanti Eventbrite e WhatsApp, posti),
home: elenco dei corsi con giorni e prezzo, prossimi workshop (tra i segni HOME-CORSI e HOME-WS).

    python3 strumenti/aggiorna.py . corsi.json workshop.json sito.json [AAAA-MM-GG]

Se accanto a corsi.json c'è chiusure.json (documento config/chiusure del Registro), i giorni di chiusura
finiscono in config.json e il calendario del sito li mostra come chiusi.

Dal listino (config/sito.listino): listino, riquadro prezzo, schede, home, corsi serali, formule del modulo, Gift Card,
numero di lezioni nei testi, lezione di prova (compare e sparisce con la voce "Lezione di prova" a 0 €), dati per Google.
Dai turni: numero di turni o orario in cima alla pagina e nel riquadro, "Quando", insegnanti (solo nome), "nuovo corso da <mese>".
Workshop: anche i dati per Google (evento, prezzo, posti esauriti) e gli importi Gift Card.
Corsi chiusi o tolti dal Registro: finiscono in config.json (corsiOff) e spariscono da elenchi, menu e modulo.
Corsi nuovi senza pagina: scheda in Corsi, home, orario, serali e modulo.

Locandine: senza date, orari e prezzi (deciso da Giorgio il 24/12/2026), cosi' si riusano. Quei dati si leggono nella pagina e vengono
dal Registro. Fanno eccezione Cucito e Riparazioni, che dicono il numero di lezioni (`data-mostra="lezioni"`): se nel listino cambia,
la locandina si nasconde. Quando ne metti una nuova con quel dato lascia `data-vale=""`: l'impronta si scrive al primo giro.

Schede dei workshop (`strumenti/schede/*.html`): testo e locandina di ogni workshop, senza date. Se nel Registro si crea una nuova
edizione con lo stesso nome (es. "Kokedama", "Workshop di ricamo") la pagina la ritrova da sola, con data, orario, durata, quota,
posti e insegnante dal Registro. La prima riga di ogni scheda dice come riconoscerla: `chiave` (deve esserci nel nome) e `parole`
(le altre ammesse); con parole in piu' (es. "Ricamo natalizio") esce la scheda semplice. Nel Registro si puo' anche scegliere la scheda ("Sul sito" nel modulo del workshop, campo `scheda`): vale prima del nome, che resta
come titolo; `-` = workshop diverso, scheda semplice. L'elenco che si vede nel Registro sta in `config/sito.schede`
(`titolo`, `nome`, `chiave`, `parole`): quando si aggiunge o si cambia una scheda qui va aggiornato anche li'. Le modifiche fatte all'articolo in
workshop.html si salvano da sole nella scheda (serve `data-scheda` nell'articolo). Le schede non in programma compaiono fra le
locandine dei workshop gia' fatti (segni WS-FATTI).

Posti: con i posti nei turni del Registro (`posti`) e gli iscritti contati dall'app (`config/sito.occupati`, solo numeri) escono
"Massimo N partecipanti", "ultimi posti" (2 o meno) e "completo". Un turno completo resta nel modulo come lista d'attesa.

Testi e regole scritti nel Registro (Report -> Sito web, `config/sito.testi`): `corsi.{nome}.nota` (sotto gli orari), `.recuperi`
(pagina e domande frequenti), `.durata`; `giftMesi`; `apertura.lv` e `.sab` (dati per Google). Nelle pagine il posto e' segnato con
`data-testo="..."`; vuoto = non si vede.

`controlla.py` si lancia dopo `aggiorna.py`, con gli stessi file: confronta orari, prezzi, date, lezioni, insegnanti, telefono,
foto e collegamenti delle pagine con il Registro e stampa solo cio' che non torna. Di notte finisce in `config/sito.controllo` e si
vede nell'app (Controlli e Sito web). I numeri che non vengono dal Registro (es. costo dei materiali) vanno in `<span data-libero>`.

Non tocca grafica e testi descrittivi (programma, materiali, domande frequenti non segnate).
Rieseguirlo con gli stessi dati non cambia nulla.

Modulo di prenotazione: un corso del Registro senza pagina sul sito entra da solo nel modulo con i suoi turni
(voci `data-reg="corso"`); un corso chiuso o senza orari resta nell'HTML ma `ux.js` non lo propone finché non riapre.

Turno dal calendario: ogni lezione porta alla pagina del corso con `?turno=Mercoledì 19:00–21:00`; `ux.js` lo riconosce tra i turni del
modulo e salta la domanda "Quando vieni?" (si cambia con "Cambia"). Un turno che non esiste piu' viene ignorato.

Foto: nelle pagine si vedono versioni leggere in WebP (`img/web`), nella misura giusta per lo schermo; toccandole si apre
l'originale. Quando aggiungi o sostituisci una foto lancia `python3 strumenti/foto.py` (serve Pillow) e poi `aggiorna.py`,
che mette da solo le versioni leggere. Una foto senza versione leggera si vede lo stesso, in JPG.

`verifica.py` controlla cio' che non dipende dal Registro (codice, collegamenti, foto mancanti, pagine svuotate, orario in home,
dati per Google, numeri `?v=`, cartoline Gift Card con righe da compilare): `python3 -I strumenti/verifica.py .`. GitHub lo lancia da solo a ogni pubblicazione
(`.github/workflows/verifica.yml`): segnala l'errore, non blocca la pubblicazione. Ogni notte l'esito
va anche nel Registro (`config/sito.verifica`), in Report -> Promozione -> Sito web.

File protetti: chi lavora con Claude Code in questa cartella non puo' modificare a mano `config.json`, `img/web` e le parti di pagina
tra i segni HOME-CORSI, HOME-WS, SERALI e WS-FATTI (`.claude/hooks/proteggi.py`): li riscrive `aggiorna.py` ogni notte.
