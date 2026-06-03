# Anti-Cheat Demo System

Sistema demo per simulare partite di gioco e analizzare il comportamento dei giocatori.  
Include minimappa in tempo reale, analisi anti-cheat e referto AI.

## Funzionalità

- Creazione e gestione dei giocatori.
- Avvio di simulazioni con durata personalizzata.
- Minimappa live con posizione e stato dei player.
- Analisi anti-cheat con rilevamento di comportamenti sospetti.
- Generazione di un referto AI.
- Storico delle sessioni.

## Tecnologie

- Node.js
- Express
- MongoDB
- Canvas HTML5
- OpenRouter AI

## Requisiti

- Node.js 
- MongoDB oppure MongoDB Atlas

## Installazione

```bash
npm install
```

## Configurazione

Crea un file `.env` nella root del progetto:

```env
MONGO_URI=la_tua_stringa_mongodb
OPENROUTER_APIKEY=la_tua_chiave_api
PORT=3000
```

## Avvio

```bash
node server.js
```

Poi apri il progetto nel browser.

## Struttura del progetto

- `server.js` avvia il server.
- `models/` contiene i modelli del database.
- `routes/` contiene le route API.
- `services/` contiene la logica di simulazione e analisi.
- `public/` contiene frontend, stile e script.

## Nota

Se il database è vuoto, il progetto può inserire alcuni dati demo al primo avvio.