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

Locandine: hanno orari e prezzi stampati nell'immagine. `data-mostra` dice quali dati contengono, `data-vale` l'impronta
dei dati con cui erano giuste: se il Registro cambia la locandina si nasconde da sola (nei workshop va una foto del Lab).
Quando metti una locandina nuova svuota `data-vale=""`: l'impronta si riscrive al primo giro.

Non tocca grafica e testi descrittivi (programma, materiali, numero massimo di partecipanti, domande frequenti).
Rieseguirlo con gli stessi dati non cambia nulla.

Modulo di prenotazione: un corso del Registro senza pagina sul sito entra da solo nel modulo con i suoi turni
(voci `data-reg="corso"`); un corso chiuso o senza orari resta nell'HTML ma `ux.js` non lo propone finché non riapre.

Foto: nelle pagine si vedono versioni leggere in WebP (`img/web`), nella misura giusta per lo schermo; toccandole si apre
l'originale. Quando aggiungi o sostituisci una foto lancia `python3 strumenti/foto.py` (serve Pillow) e poi `aggiorna.py`,
che mette da solo le versioni leggere. Una foto senza versione leggera si vede lo stesso, in JPG.
