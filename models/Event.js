const mongoose = require('mongoose');


const eventSchema = new mongoose.Schema({
  playerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Player',
    required: true
  },
  sessionId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'GameSession',
    required: true
  },
  eventType: {
    type: String,
    enum: ['shoot', 'move', 'action'],
    required: true
  },
  timestamp: {
    type: Date,
    default: Date.now
  },

  // --- Campi per eventType === 'shoot' ---
  accuracy: {
    type: Number, // 0.0 - 1.0 
    default: null
  },
  reactionTime: {
    type: Number, // millisecondi
    default: null
  },

  // --- Campi per eventType === 'move' ---
  positionX: {
    type: Number,
    default: null
  },
  positionY: {
    type: Number,
    default: null
  },
  deltaDistance: {
    type: Number, // unità di distanza percorse rispetto all'evento precedente
    default: null
  },
  deltaTime: {
    type: Number, // ms dall'evento precedente
    default: null
  },

  // --- Campi per eventType === 'action' ---
  actionInterval: {
    type: Number, // ms dall'ultima azione (usato per rilevare macro)
    default: null
  }
});

module.exports = mongoose.model('Event', eventSchema);
