# Aggiornamento automatico dal Registro

`aggiorna.py` allinea le pagine ai dati del Registro LabCreativo (il Registro guida sempre):
orario settimanale, turni delle pagine corso, scelte del modulo di prenotazione, numero di turni
nelle schede, workshop (date, orari, durata, quota, pulsanti Eventbrite e WhatsApp, posti),
riquadri "Novità" della home e buono regalo dopo la scadenza di Natale.

    python3 strumenti/aggiorna.py . corsi.json workshop.json sito.json [AAAA-MM-GG]

Se accanto a corsi.json c'è chiusure.json (documento config/chiusure del Registro), i giorni di chiusura
finiscono in config.json e il calendario del sito li mostra come chiusi.

Non tocca grafica, testi descrittivi e prezzi dei corsi (che nel Registro non ci sono).
Rieseguirlo con gli stessi dati non cambia nulla.
