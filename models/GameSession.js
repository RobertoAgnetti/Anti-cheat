const mongoose = require('mongoose');


const gameSessionSchema = new mongoose.Schema({
  startedAt: {
    type: Date,
    default: Date.now
  },
  endedAt: {
    type: Date,
    default: null
  },
  status: {
    type: String,
    enum: ['running', 'completed'],
    default: 'running'
  },
  playerIds: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Player'
  }],
  durationSeconds: {
    type: Number,
    default: 10
  },
  winnerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Player',
    default: null
  }
});

module.exports = mongoose.model('GameSession', gameSessionSchema);
