const express = require('express');
const router  = express.Router();
const Player  = require('../models/Player');


//POST /api/ai/report/:playerId 
router.post('/report/:playerId', async (req, res) => {
  try {
    // Trova il giocatore da analizzare
    const player = await Player.findById(req.params.playerId);
    if (!player) return res.status(404).json({ error: 'Giocatore non trovato' });
    
    const apiKey = process.env.OPENROUTER_API_KEY; // Assicurati di avere questa chiave nel tuo .env
    if (!apiKey) return res.status(500).json({ error: 'OPENROUTER_API_KEY non configurata nel .env' });

    const { metrics } = req.body; //oggetto che contiene le metriche calcolate durante l'analisi del giocatore 

    const prompt = `Sei un analista di sicurezza di un sistema anti-cheat per videogiochi online.
Hai ricevuto i seguenti dati comportamentali di un giocatore e devi scrivere un referto investigativo breve (3-4 frasi), professionale e diretto.

DATI GIOCATORE:
- Username: ${player.username}
- Suspicion Score: ${player.suspicionScore} / 115
- Cheat rilevati: ${player.detectedCheats.length > 0 ? player.detectedCheats.join(', ') : 'nessuno'}
- Accuratezza media colpi: ${metrics?.avgAccuracy !== undefined ? (metrics.avgAccuracy * 100).toFixed(1) + '%' : 'N/D'}
- Tempo di reazione medio: ${metrics?.avgReactionTime !== undefined ? metrics.avgReactionTime.toFixed(0) + 'ms' : 'N/D'}
- Intervallo medio tra azioni: ${metrics?.avgActionInterval !== undefined ? metrics.avgActionInterval.toFixed(0) + 'ms' : 'N/D'}
- Rapporto distanza/tempo massimo: ${metrics?.maxDeltaRatio !== undefined ? metrics.maxDeltaRatio.toFixed(3) + ' u/ms' : 'N/D'}
- Totale eventi analizzati: ${player.totalEvents}

Scrivi il referto in italiano. Se non ci sono cheat rilevati, concludi con una valutazione positiva. Se ci sono cheat, spiega brevemente cosa suggeriscono i dati e raccomanda un'azione (ban, monitoraggio, ecc.). Sii conciso e usa un tono tecnico-formale. Non includere titoli o intestazioni, solo il testo del referto.`;

    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
        'HTTP-Referer': 'http://localhost:3000',
        'X-Title': 'Anti-Cheat Demo'
      },
      body: JSON.stringify({
        model: 'openrouter/free',
        max_tokens: 300, 
        messages: [{ role: 'user', content: prompt }]
      })
    });

    if (!response.ok) {
      const err = await response.json();
      return res.status(502).json({ error: 'Errore API Qwen: ' + (err.error?.message || response.status) });
    }

    const data = await response.json();
    // Formato OpenAI: choices[0].message.content
    const report = data.choices?.[0]?.message?.content?.trim() || 'Nessuna risposta generata.'; //.trim() rimuove spazi bianchi iniziali e finali

    res.json({ playerId: player._id, username: player.username, report });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
