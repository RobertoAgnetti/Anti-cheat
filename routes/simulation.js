const express = require('express');
const router = express.Router();
const Player = require('../models/Player');
const GameSession = require('../models/GameSession');
const Event = require('../models/Event');
const { simulateSession, getAliveState } = require('../services/simulationEngine');

// POST /api/simulation/start
router.post('/start', async (req, res) => {
  try {
    const { playerIds, durationSeconds = 10 } = req.body;
    if (!playerIds || playerIds.length === 0)
      return res.status(400).json({ error: 'Seleziona almeno un giocatore' });


    const running = await GameSession.findOne({ status: 'running' });
    if (running)
      return res.status(409).json({ error: "C'è già una simulazione in corso", sessionId: running._id });

    
    const players = await Player.find({ _id: { $in: playerIds } }); //$in è un operatore di MongoDB che significa "dove il valore è uno di questi"
    if (players.length === 0)
      return res.status(404).json({ error: 'Nessun giocatore trovato' });

    //Pulisce eventi e resetta stato dei giocatori coinvolti
    await Event.deleteMany({ playerId: { $in: players.map(p => p._id) } });

  //reset completo dello stato del giocatore
    await Player.updateMany(
      { _id: { $in: players.map(p => p._id) } },
      { $set: { suspicionScore: 0, detectedCheats: [], totalEvents: 0, analysisCompleted: false } } //$set serve per aggiornare solo i campi specificati
    );
    // Crea la sessione di gioco
    const session = await GameSession.create({
      playerIds: players.map(p => p._id),
      durationSeconds
    });
    
    const freshPlayers = await Player.find({ _id: { $in: playerIds } });
    
    simulateSession(freshPlayers, durationSeconds, session._id).catch(err => {
      console.error('[Simulation] Errore fatale:', err.message);
    });

    res.status(201).json({
      message: 'Simulazione avviata',
      sessionId: session._id,
      players: players.map(p => p.username),
      durationSeconds
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/simulation/status
router.get('/status', async (req, res) => {
  try {
    const session = await GameSession.findOne().sort({ startedAt: -1 }); //trova l'ultima sessione avviata
    if (!session) return res.json({ status: 'no_session' });

    res.json({
      sessionId: session._id,
      status: session.status,
      startedAt: session.startedAt,
      endedAt: session.endedAt,
      durationSeconds: session.durationSeconds,
      playerCount: session.playerIds.length,
      playerIds: session.playerIds
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/simulation/positions - posizione per la minimappa

router.get('/positions', async (req, res) => {
  try {
    const session = await GameSession.findOne().sort({ startedAt: -1 });
    if (!session) return res.json([]);

    const players = await Player.find({ _id: { $in: session.playerIds } }, 'username assignedCheat');
    const aliveState = getAliveState(); //restituisce una mappa con la posizione attuale di ogni giocatore vivo ogni 200ms 

    const positions = await Promise.all(players.map(async (p) => {
      const lastMove = await Event.findOne(
        { playerId: p._id, sessionId: session._id, eventType: 'move' },
        'positionX positionY timestamp'
      ).sort({ timestamp: -1 }); //trova l'ultimo evento di movimento del giocatore nella sessione

      let isAlive; 
      if (session.status === 'running') {
        const pid = p._id.toString();
        isAlive = aliveState.has(pid) ? aliveState.get(pid) : true;
      } else {
        isAlive = String(p._id) === String(session.winnerId);
      } // Se la sessione è in corso, usa lo stato vivo/morto aggiornato in tempo reale.

      return {
        playerId: p._id,
        username: p.username,
        assignedCheat: p.assignedCheat,
        positionX: lastMove?.positionX ?? null,
        positionY: lastMove?.positionY ?? null,
        alive: isAlive,
        isWinner: String(p._id) === String(session.winnerId)
      };
    }));

    res.json(positions);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/simulation/history
// Restituisce tutte le sessioni completate con i dettagli dei giocatori coinvolti.
router.get('/history', async (req, res) => {
  try {
    const sessions = await GameSession.find()
      .sort({ startedAt: -1 })
      .limit(50)
      .lean(); //lean() restituisce oggetti JavaScript semplici invece di documenti Mongoose, più leggeri per operazioni di sola lettura

    const enriched = await Promise.all(sessions.map(async (s) => { // Per ogni sessione, arricchisci con i dettagli dei giocatori e il vincitore
      // Popola username e cheat di ogni giocatore nella sessione
      const players = await Player.find(
        { _id: { $in: s.playerIds } },
        'username assignedCheat suspicionScore detectedCheats analysisCompleted'
      ).lean();

      // Trova il vincitore
      const winner = players.find(p => String(p._id) === String(s.winnerId)) || null;

      // Conta eventi totali della sessione
      const totalEvents = await Event.countDocuments({ sessionId: s._id });

      return {
        sessionId: s._id,
        status: s.status,
        startedAt: s.startedAt,
        endedAt: s.endedAt,
        durationSeconds: s.durationSeconds,
        totalEvents,
        players: players.map(p => ({
          playerId: p._id,
          username: p.username,
          assignedCheat: p.assignedCheat,
          suspicionScore: p.suspicionScore,
          detectedCheats: p.detectedCheats,
          analysisCompleted: p.analysisCompleted,
          isWinner: String(p._id) === String(s.winnerId)
        })),
        winner: winner ? { username: winner.username, assignedCheat: winner.assignedCheat } : null
      };
    }));

    res.json(enriched);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
