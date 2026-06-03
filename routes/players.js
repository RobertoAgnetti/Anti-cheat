const express = require('express');
const router = express.Router();
const Player = require('../models/Player');

// POST /api/players — crea un nuovo giocatore
router.post('/', async (req, res) => {
  try {
    const { username, assignedCheat = 'none' } = req.body;
    if (!username) return res.status(400).json({ error: 'Username obbligatorio' });

    const validCheats = ['none', 'aimbot', 'macro', 'teleport'];
    if (!validCheats.includes(assignedCheat)) {
      return res.status(400).json({ error: 'assignedCheat non valido' });
    }

    const player = await Player.create({
      username,
      assignedCheat,
      isCheater: assignedCheat !== 'none'
    });
    res.status(201).json(player);
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: 'Username già esistente' }); //conflitto 
    }
    res.status(500).json({ error: err.message });
  }
});

// GET /api/players — lista tutti i giocatori
router.get('/', async (req, res) => {
  try {
    const players = await Player.find().sort({ createdAt: -1 }); //-1 = decrescente
    res.json(players);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/players/:id — elimina un giocatore e i suoi eventi
router.delete('/:id', async (req, res) => {
  try {
    const Event = require('../models/Event');
    await Event.deleteMany({ playerId: req.params.id });
    await Player.findByIdAndDelete(req.params.id);
    res.json({ message: 'Giocatore eliminato' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
