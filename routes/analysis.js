const express = require('express');
const router = express.Router();
const Player = require('../models/Player');
const GameSession = require('../models/GameSession');
const { analyzePlayer } = require('../services/cheatDetector');

// POST /api/analysis/run — analizza solo i giocatori dell'ultima sessione
router.post('/run', async (req, res) => {
  try {
    // Trova l'ultima sessione (completata o in corso)
    const lastSession = await GameSession.findOne().sort({ startedAt: -1 });
    if (!lastSession) {
      return res.status(404).json({ error: 'Nessuna sessione trovata. Avvia prima una simulazione.' });
    }
    // Trova i giocatori coinvolti nell'ultima sessione
    const players = await Player.find({ _id: { $in: lastSession.playerIds } });
    if (players.length === 0) {
      return res.status(404).json({ error: 'Nessun giocatore nella sessione' });
    }
    // Analizza ogni giocatore e raccogli i risultati
    const results = [];
    for (const player of players) {
      try {
        const result = await analyzePlayer(player._id);
        results.push(result);
      } catch (err) {
        results.push({ playerId: player._id, username: player.username, error: err.message });
      }
    }
    // Restituisci i risultati dell'analisi
    res.json({ analyzed: results.length, sessionId: lastSession._id, results });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/analysis/:playerId — dettaglio analisi di un singolo giocatore
router.get('/:playerId', async (req, res) => {
  try {
    const result = await analyzePlayer(req.params.playerId);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
