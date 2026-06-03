const Player = require('../models/Player');
const Event = require('../models/Event');


// ── Funzioni statistiche di base ───────────────────────────────────────────────


// Calcola la media di un array di numeri
function mean(arr) {
  if (!arr.length) return 0;
  return arr.reduce((s, v) => s + v, 0) / arr.length;
}

// Calcola la deviazione standard degli intervalli di un array di numeri, σ = √[ Σ(valore - media)² / (n-1) ]
function stdDev(arr) {
  if (arr.length < 2) return 0;
  const m = mean(arr);
  return Math.sqrt(arr.reduce((s, v) => s + (v - m) ** 2, 0) / (arr.length - 1)); 
}

// Calcola il coefficiente di variazione (CV) di un array di numeri
function coefficientOfVariation(arr) {
  const m = mean(arr);
  if (m === 0) return 0;
  return stdDev(arr) / m; //CV = deviazione standard / media
}
//prende un gruppo di numeri e restituisce il valore sotto cui cade una certa percentuale dei dati.  
function quantile(sorted, q) { 
  const pos = (sorted.length - 1) * q; 
  const base = Math.floor(pos); 
  const rest = pos - base;
  if (sorted[base + 1] !== undefined)
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  return sorted[base];
}

// Conta il numero di volte che i valori superano il limite

/**
  Q1 = valore al 25° percentile della distribuzione
  Q3 = valore al 75° percentile
  IQR = Q3 - Q1  (il range centrale dove sta il 50% dei valori)

  Soglia = Q3 + 3 × IQR
 */
function countOutliersIQR(values, k = 3.0) {
  if (values.length < 4) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const q1 = quantile(sorted, 0.25);
  const q3 = quantile(sorted, 0.75);
  const iqr = q3 - q1;
  const upper = q3 + k * iqr;
  return values.filter(v => v > upper).length;
}

// Funzione di utilità per generare un numero casuale in un intervallo
function normalize(val, min, max) {
  if (max === min) return 0;
  return Math.max(0, Math.min(1, (val - min) / (max - min)));
}





// Funzione principale di analisi del giocatore, restituisce un oggetto con i risultati
async function analyzePlayer(playerId) {
  const player = await Player.findById(playerId);
  if (!player) throw new Error(`Giocatore ${playerId} non trovato`);

  const shootEvents  = await Event.find({ playerId, eventType: 'shoot' });
  const moveEvents   = await Event.find({ playerId, eventType: 'move' });
  const actionEvents = await Event.find({ playerId, eventType: 'action' });

  const detectedCheats = [];
  let suspicionScore = 0;
  const flags = {};

  // ── 1. AIMBOT — CV accuratezza ───────────────────────────────────  
  const accuracyValues = shootEvents.map(e => e.accuracy || 0).filter(v => v > 0);
  const avgAccuracy = mean(accuracyValues);
  const cvAccuracy  = coefficientOfVariation(accuracyValues);
  const stdAccuracy = stdDev(accuracyValues);
  // Per essere sospettati di aimbot, il giocatore deve avere almeno 5 eventi di tiro per stabilire un pattern
  if (accuracyValues.length >= 5) {
    const aimbotSuspect = avgAccuracy > 0.85 && cvAccuracy < 0.10; //sospetto = media > 85%  AND  CV < 0.10
    if (aimbotSuspect) {
      detectedCheats.push('aimbot');
      const severity = Math.min(
        ((avgAccuracy - 0.85) / 0.15) * 0.5 + ((0.10 - cvAccuracy) / 0.10) * 0.5, 1 
      );
      suspicionScore += Math.round(55 + severity * 25); // 55–80 pt
      flags.aimbot = { avgAccuracy: avgAccuracy.toFixed(3), cvAccuracy: cvAccuracy.toFixed(3) }; 
    } else {
      // Noise umano per accuratezza
      const avgFactor = normalize(avgAccuracy, 0.15, 0.75); // 0=pessimo, 1=ottimo
      const cvFactor  = normalize(0.55, cvAccuracy, 0.55);  // 0=molto variabile, 1=poco variabile
      suspicionScore += Math.round(avgFactor * cvFactor * 8);
    }
  }

  // ── 2. MACRO — std intervalli ────────────────────────────────────  
  const intervalValues = actionEvents.map(e => e.actionInterval || 0).filter(v => v > 0);
  const avgInterval = mean(intervalValues);
  const stdInterval = stdDev(intervalValues);
  const cvInterval  = coefficientOfVariation(intervalValues);
  // Per essere sospettati di macro, il giocatore deve avere almeno 5 eventi di azione per stabilire un pattern
  if (intervalValues.length >= 5) {
    const macroSuspect = stdInterval < 20 && avgInterval < 80;
    if (macroSuspect) {
      detectedCheats.push('macro');
      const severity = Math.min((20 - stdInterval) / 20, 1);
      suspicionScore += Math.round(50 + severity * 20); // 50–70 pt
      flags.macro = { avgInterval: avgInterval.toFixed(1), stdInterval: stdInterval.toFixed(1) };
    } else {
      // Noise umano
      const avgFactor = normalize(avgInterval, 500, 120); // inverso: basso=più sospetto
      const stdFactor = normalize(stdInterval, 140, 20);  // inverso: bassa std=più sospetto
      suspicionScore += Math.round(avgFactor * stdFactor * 7);
    }
  }

  // ── 3. TELEPORT — IQR outlier velocità ──────────────────────────
  //Prendi tutti i movimenti validi del giocatore e, per ognuno, calcola quanto era veloce
  const speedValues = moveEvents
    .filter(e => e.deltaTime && e.deltaTime > 0)
    .map(e => (e.deltaDistance || 0) / e.deltaTime);

  const avgSpeed = mean(speedValues);
  const maxSpeed = speedValues.length ? Math.max(...speedValues) : 0; // ? = se speedValues è vuoto, maxSpeed è 0
  const teleportCount = countOutliersIQR(speedValues, 3.0); //3.0 è un fattore di sensibilità, più basso = più outlier rilevati
  const teleportSuspect = speedValues.length >= 5 && teleportCount >= 2;

  if (teleportSuspect) {
    detectedCheats.push('teleport');
    const severity = Math.min(teleportCount / 5, 1);
    suspicionScore += Math.round(50 + severity * 25); // 50–75 pt
    flags.teleport = { teleportCount, avgSpeed: avgSpeed.toFixed(3), maxSpeed: maxSpeed.toFixed(3) };
  } else if (speedValues.length >= 5) {
    // 1 outlier statistico occasionale capita anche ai giocatori normali (lag spike)
    // 0 outlier = 0 pt, 1 outlier = 4 pt
    suspicionScore += Math.min(teleportCount, 1) * 4;
  }

  const finalScore = Math.min(Math.max(suspicionScore, 0), 115);

  player.suspicionScore = finalScore;
  player.detectedCheats = detectedCheats;
  player.analysisCompleted = true;
  await player.save();

  return {
    playerId: player._id,
    username: player.username,
    suspicionScore: finalScore,
    detectedCheats,
    flags,
    metrics: {
      avgAccuracy:       +avgAccuracy.toFixed(3),
      cvAccuracy:        +cvAccuracy.toFixed(3),
      stdAccuracy:       +stdAccuracy.toFixed(3),
      avgReactionTime:   mean(shootEvents.map(e => e.reactionTime || 0).filter(v => v > 0)),
      avgActionInterval: +avgInterval.toFixed(1),
      stdActionInterval: +stdInterval.toFixed(1),
      maxDeltaRatio:     +maxSpeed.toFixed(3),
      teleportCount,
      totalShootEvents:  shootEvents.length,
      totalMoveEvents:   moveEvents.length,
      totalActionEvents: actionEvents.length
    }
  };
}

module.exports = { analyzePlayer };
