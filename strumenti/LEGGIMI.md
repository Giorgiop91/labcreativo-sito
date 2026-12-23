# Aggiornamento automatico dal Registro

`aggiorna.py` allinea le pagine ai dati del Registro LabCreativo (il Registro guida sempre):
orario settimanale, turni delle pagine corso, scelte del modulo di prenotazione, numero di turni
nelle schede, workshop (date, orari, durata, quota, pulsanti Eventbrite e WhatsApp, posti),
home: elenco dei corsi con giorni e prezzo, prossimi workshop (tra i segni HOME-CORSI e HOME-WS).

    python3 strumenti/aggiorna.py . corsi.json workshop.json sito.json [AAAA-MM-GG]

Se accanto a corsi.json c'è chiusure.json (documento config/chiusure del Registro), i giorni di chiusura
finiscono in config.json e il calendario del sito li mostra come chiusi.

Non tocca grafica, testi descrittivi e prezzi dei corsi (che nel Registro non ci sono).
Rieseguirlo con gli stessi dati non cambia nulla.

Modulo di prenotazione: un corso del Registro senza pagina sul sito entra da solo nel modulo con i suoi turni
(voci `data-reg="corso"`); un corso chiuso o senza orari resta nell'HTML ma `ux.js` non lo propone finché non riapre.
