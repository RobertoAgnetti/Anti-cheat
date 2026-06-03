require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/anticheat';


app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));


app.use('/api/players',    require('./routes/players'));
app.use('/api/simulation', require('./routes/simulation'));
app.use('/api/analysis',   require('./routes/analysis'));
app.use('/api/ai',         require('./routes/ai'));

//serve l'index per qualsiasi altra route
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});


// Connessione MongoDB e avvio server
mongoose.connect(MONGO_URI)
  .then(async () => {

    app.listen(PORT, () => {
      console.log(`[Server] Anti-Cheat in ascolto su http://localhost:${PORT}`);
    });
  })
  .catch(err => {
    console.error('[DB] Errore connessione MongoDB:', err.message);
    process.exit(1);
  });
