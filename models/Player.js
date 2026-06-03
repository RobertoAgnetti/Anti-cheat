const mongoose = require('mongoose');

const playerSchema = new mongoose.Schema({
  username: {
    type: String,
    required: true,
    unique: true,
    trim: true
  },
  assignedCheat: {
    type: String,
    enum: ['none', 'aimbot', 'macro', 'teleport'],
    default: 'none'
  },
  isCheater: {
    type: Boolean,
    default: false
  },
  suspicionScore: {
    type: Number,
    default: 0,
    min: 0,
    max: 115
  },
  detectedCheats: {
    type: [String],
    default: []
  },
  totalEvents: {
    type: Number,
    default: 0
  },
  analysisCompleted: {
    type: Boolean,
    default: false
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

module.exports = mongoose.model('Player', playerSchema);
