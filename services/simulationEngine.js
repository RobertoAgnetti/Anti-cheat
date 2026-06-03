const Player = require('../models/Player');
const Event = require('../models/Event');
const GameSession = require('../models/GameSession');

function rand(min, max) {
  return Math.random() * (max - min) + min;
}
//clamp: limita un valore entro un intervallo min-max, usato per mantenere i giocatori dentro la mappa 1000x1000
function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

// Mappa in memoria per lo stato "alive" dei giocatori, aggiornata in tempo reale durante la simulazione
const _aliveMap = new Map();
function getAliveState() { return _aliveMap; }

// Inizializza lo stato dei giocatori all'inizio della simulazione, posizioni casuali e direzioni di movimento randomiche
function initPlayerState(players) {
  const state = {};
  for (const p of players) {
    const pid = p._id.toString();
    state[pid] = {
      x: rand(100, 900), // posizione iniziale x
      y: rand(100, 900), // posizione iniziale y
      dx: Math.cos(rand(0, Math.PI * 2)), // direzione di movimento x
      dy: Math.sin(rand(0, Math.PI * 2)), // direzione di movimento y
      alive: true,
      dieAtTick: null
    };
    _aliveMap.set(pid, true);
  }
  return state;
}
// Genera un evento per un giocatore in base al suo cheat assegnato e allo stato attuale
function generateEvent(player, state, sessionId) {
  const cheatType = player.assignedCheat;
  const roll = Math.random(); // Determina il tipo di evento: 50% move, 25% shoot, 25% action
  const eventType = roll < 0.5 ? 'move' : roll < 0.75 ? 'shoot' : 'action'; // ? : assegnazione del tipo di evento in base al valore di roll
  const base = { playerId: player._id, sessionId, eventType, timestamp: new Date() }; 

  if (eventType === 'shoot') {
    if (cheatType === 'aimbot') {
      // Aimbot: accuracy altissima (0.88–1.0) e CV(coefficiente di variazione) bassissimo → rilevato con certezza
      return { ...base, accuracy: rand(0.88, 1.0), reactionTime: rand(60, 160) }; // ...base copia i campi comuni
    }
    // Giocatore normale: accuracy variabile 0.15–0.75 con alta dispersione naturale
    return { ...base, accuracy: rand(0.15, 0.75), reactionTime: rand(150, 700) };
  }

  if (eventType === 'action') {
    if (cheatType === 'macro') {
      // Macro: intervallo ultra-preciso 10–35ms, std (deviazione standard) ≈ 5ms → rilevato con certezza
      
      return { ...base, actionInterval: rand(10, 35) };
    }
    // Normale: intervalli irregolari con varianza biologica alta
    return { ...base, actionInterval: rand(120, 500) };
  }

 
  const s = state[player._id.toString()]; // stato attuale del giocatore

  if (cheatType === 'teleport') {
    s._teleportCountdown = (s._teleportCountdown ?? Math.floor(rand(5, 10))); //?? Se il countdown non esiste, inizializza
    s._teleportCountdown--; 
    if (s._teleportCountdown <= 0) {
      const oldX = s.x, oldY = s.y;
      s.x = rand(50, 950);
      s.y = rand(50, 950);
      s._teleportCountdown = Math.floor(rand(5, 10));
      const dist = Math.sqrt((s.x - oldX) ** 2 + (s.y - oldY) ** 2); // distanza enorme in tempo brevissimo → ratio altissimo
      return { ...base, positionX: s.x, positionY: s.y, deltaDistance: dist, deltaTime: rand(40, 70) };
    }
  }

  //calcoli il nuovo movimento e ti assicuri che sia della stessa velocità scelta.
  s.dx += rand(-0.3, 0.3);
  s.dy += rand(-0.3, 0.3);
  const len = Math.sqrt(s.dx * s.dx + s.dy * s.dy) || 1; 
  s.dx /= len; 
  s.dy /= len;

  
  const speed = rand(3, 8);
  const prevX = s.x, prevY = s.y;
  // Applica il movimento e mantieni i giocatori dentro i confini della mappa 1000x1000, rimbalzando sui bordi
  s.x = clamp(s.x + s.dx * speed, 20, 980); 
  s.y = clamp(s.y + s.dy * speed, 20, 980);
  if (s.x <= 20 || s.x >= 980) s.dx *= -1;
  if (s.y <= 20 || s.y >= 980) s.dy *= -1;
  // Calcola la distanza percorsa e il tempo trascorso dall'ultimo evento di movimento
  const deltaDistance = Math.sqrt((s.x - prevX) ** 2 + (s.y - prevY) ** 2);
  return { ...base, positionX: s.x, positionY: s.y, deltaDistance, deltaTime: rand(80, 150) };
}

// Simula una sessione di gioco con i giocatori specificati, generando eventi ogni 200ms per la durata totale, e gestendo le eliminazioni in tempo reale
async function simulateSession(players, durationSeconds, sessionId) {
  const totalTicks = Math.floor((durationSeconds * 1000) / 200); 
  const state = initPlayerState(players);

  // Morti casuali distribuite su tutta la durata della partita
  const shuffled = [...players].sort(() => Math.random() - 0.5); 
  for (let i = 0; i < shuffled.length - 1; i++) { 
    const dieTick = Math.floor(rand(1, totalTicks - 1));
    state[shuffled[i]._id.toString()].dieAtTick = dieTick;
  }
  // L'ultimo giocatore rimane vivo fino alla fine → vincitore
  const winnerId = shuffled[shuffled.length - 1]._id.toString();
  console.log(`[Simulation] Avvio — ${players.length} giocatori, ${durationSeconds}s. Vincitore: ${shuffled[shuffled.length - 1].username}`);

  // Conta degli eventi per ogni giocatore
  const eventCounts = {};
  for (const p of players) eventCounts[p._id.toString()] = 0;

  // Loop principale della simulazione: ogni 200ms genera eventi per i giocatori 
  for (let tick = 0; tick < totalTicks; tick++) {
    const tickDelay = new Promise(r => setTimeout(r, 200));

    const eventInserts = []; 

    for (const player of players) { 
      const pid = player._id.toString();
      const ps = state[pid];

      if (ps.dieAtTick !== null && tick >= ps.dieAtTick && ps.alive) {
        ps.alive = false;
        _aliveMap.set(pid, false); // aggiornamento immediato in memoria
        console.log(`[Simulation] ${player.username} eliminato al tick ${tick}`); // Log dell'eliminazione
      }

      if (!ps.alive) continue; // Se il giocatore è morto, non genera eventi

      eventInserts.push(generateEvent(player, state, sessionId)); 
      eventCounts[pid]++;
    }

    
    // Inserisce gli eventi generati in batch per efficienza 
    const insertPromise = eventInserts.length > 0
      ? Event.insertMany(eventInserts, { ordered: false }).catch(err =>
          console.error(`[Simulation] insertMany tick ${tick}:`, err.message)
        )
      : Promise.resolve();

    await Promise.all([tickDelay, insertPromise]);
  }

  // Aggiornamento totalEvents unico a fine sessione
  await Promise.all(
    players.map(p =>
      Player.findByIdAndUpdate(p._id, { $inc: { totalEvents: eventCounts[p._id.toString()] } })
    )
  );
  // Aggiorna lo stato della sessione a "completed" e registra il vincitore
  await GameSession.findByIdAndUpdate(sessionId, {
    status: 'completed',
    endedAt: new Date(),
    winnerId
  });

  console.log(`[Simulation] Sessione ${sessionId} completata.`);
}

module.exports = { simulateSession, getAliveState };
