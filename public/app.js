
const API = '';

// Colori per la minimappa (uno per giocatore)
const PLAYER_COLORS = ['#00d4ff','#00ff88','#ffcc00','#ff3355','#bb44ff','#ff7700','#ff69b4','#7fffd4'];

// Stato globale minimappa
let minimapPlayerColors = {}; // { playerId(string): color }
let simWinner = null;

// ─── UTILITY ──────────────────────────────────────────────────────

// Mostra un messaggio toast veloce per feedback all'utente.
function showToast(msg, type = 'info') {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = `show ${type}`;
  clearTimeout(t._timer);
  t._timer = setTimeout(() => { t.className = ''; }, 3500);
}

// Converte il punteggio di sospetto in una classe semantica per la UI.
function scoreClass(score) {
  if (score <= 30) return 'low';
  if (score <= 60) return 'mid';
  return 'high';
}

// Converte il punteggio di sospetto in una classe badge colore.
function scoreBadgeClass(score) {
  if (score <= 30) return 'score-low';
  if (score <= 60) return 'score-mid';
  return 'score-high';
}

// Escapa i caratteri HTML in una stringa per evitare XSS.
function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Formatta una data in italiano con giorno, mese, anno e ora.
function formatDate(value) {
  if (!value) return '—';
  return new Date(value).toLocaleString('it-IT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

// Restituisce un badge HTML usando il tipo di cheat assegnato al giocatore.
function cheatAssignedBadge(cheat) {
  const map = {
    none:     { label: 'PULITO',   cls: 'badge-assigned-none' },
    aimbot:   { label: 'AIMBOT',   cls: 'badge-assigned-aimbot' },
    macro:    { label: 'MACRO',    cls: 'badge-assigned-macro' },
    teleport: { label: 'TELEPORT', cls: 'badge-assigned-teleport' }
  };
  const d = map[cheat] || map.none;
  return `<span class="badge ${d.cls}">${d.label}</span>`;
}

// ─── PANNELLO 1 — GIOCATORI ───────────────────────────────────────

// Carica i giocatori e lo stato della simulazione per popolare la UI.
async function loadPlayers() {
  try {
    const [playersRes, statusRes] = await Promise.all([
      fetch(`${API}/api/players`),
      fetch(`${API}/api/simulation/status`)
    ]);
    const players    = await playersRes.json();
    const statusData = await statusRes.json();

    // Set degli ID dei giocatori nell'ultima sessione (per filtrare i dati di analisi)
    const sessionPlayerIds = new Set(
      (statusData.playerIds || []).map(id => String(id))
    );

    renderPlayersTable(players, sessionPlayerIds);
    renderPlayerSelectList(players);
    assignMinimapColors(players);
  } catch (err) {
    console.error('Errore caricamento giocatori:', err);
  }
}

// Rende la tabella dei giocatori e applica il markup per stato e analisi.
function renderPlayersTable(players, sessionPlayerIds = new Set()) {
  const tbody = document.getElementById('players-tbody');
  if (players.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6"><div class="empty-state">Nessun giocatore. Creane uno!</div></td></tr>`;
    return;
  }

  tbody.innerHTML = players.map(p => {
    const inSession  = sessionPlayerIds.has(String(p._id));
    // Mostra i dati di analisi solo se il giocatore è nella sessione
    // e l'analisi è stata davvero completata
    const hasAnalysis = inSession && p.analysisCompleted === true;

    // Colonna "Cheat rilevati"
    let detectedCell;
    if (!inSession) {
      detectedCell = `<span class="badge-none" style="opacity:0.3">—</span>`;
    } else if (!hasAnalysis) {
      detectedCell = `<span class="badge-none">Non analizzato</span>`;
    } else {
      detectedCell = p.detectedCheats && p.detectedCheats.length > 0
        ? p.detectedCheats.map(c => `<span class="badge badge-${c}">${c.toUpperCase()}</span>`).join('')
        : `<span class="badge-none" style="color:var(--green)">Pulito ✓</span>`;
    }

    // Colonna "Suspicion score"
    let scoreCell;
    if (!inSession) {
      scoreCell = `<span style="opacity:0.3;font-family:var(--mono);font-size:11px">—</span>`;
    } else if (!hasAnalysis) {
      scoreCell = `<span style="font-family:var(--mono);font-size:11px;color:var(--text-dim)">?</span>`;
    } else {
      const scorePct = Math.min((p.suspicionScore / 115) * 100, 100).toFixed(0);
      const cls = scoreClass(p.suspicionScore);
      scoreCell = `
        <div class="score-mini-wrap">
          <span class="score-badge ${scoreBadgeClass(p.suspicionScore)}">${p.suspicionScore}</span>
          <div class="score-mini-track"><div class="score-mini-fill ${cls}" style="width:${scorePct}%"></div></div>
        </div>`;
    }

    // Colonna eventi: mostra solo se in sessione
    const eventsCell = inSession
      ? p.totalEvents
      : `<span style="opacity:0.3">—</span>`;

    return `
      <tr class="${!inSession ? 'row-inactive' : ''}">
        <td class="username-cell">${escHtml(p.username)}</td>
        <td>${cheatAssignedBadge(p.assignedCheat || 'none')}</td>
        <td>${scoreCell}</td>
        <td><div class="cheat-badges">${detectedCell}</div></td>
        <td>${eventsCell}</td>
        <td><button class="delete-btn" onclick="deletePlayer('${p._id}')" title="Elimina">✕</button></td>
      </tr>
    `;
  }).join('');
}

// Mostra la lista dei giocatori selezionabili per avviare la simulazione.
function renderPlayerSelectList(players) {
  const list = document.getElementById('player-select-list');
  if (players.length === 0) {
    list.innerHTML = `<div class="empty-state">Nessun giocatore disponibile</div>`;
    return;
  }
  list.innerHTML = players.map(p => `
    <label class="player-select-item" id="psi-${p._id}">
      <input type="checkbox" class="sim-player-cb" value="${p._id}"
             onchange="toggleSelectItem('${p._id}', this.checked)">
      <span class="player-select-name">${escHtml(p.username)}</span>
      ${cheatAssignedBadge(p.assignedCheat || 'none')}
    </label>
  `).join('');
}

// Evidenzia visivamente le righe selezionate della lista giocatori.
function toggleSelectItem(id, checked) {
  const el = document.getElementById(`psi-${id}`);
  if (el) el.classList.toggle('selected', checked);
}

// Invia la richiesta per creare un nuovo giocatore e aggiorna la lista.
async function createPlayer() {
  const username = document.getElementById('input-username').value.trim();
  const assignedCheat = document.getElementById('input-cheat').value;

  if (!username) { showToast('Inserisci un username', 'error'); return; }

  try {
    const res = await fetch(`${API}/api/players`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, assignedCheat })
    });

    if (!res.ok) {
      const err = await res.json();
      showToast(err.error || 'Errore creazione', 'error');
      return;
    }

    document.getElementById('input-username').value = '';
    document.getElementById('input-cheat').value = 'none';
    showToast(`Giocatore "${username}" aggiunto`, 'success');
    await loadPlayers();
  } catch (err) {
    showToast('Errore di rete', 'error');
  }
}

// Elimina un giocatore dopo conferma e ricarica la lista.
async function deletePlayer(id) {
  if (!confirm('Eliminare questo giocatore e tutti i suoi eventi?')) return;
  try {
    await fetch(`${API}/api/players/${id}`, { method: 'DELETE' });
    showToast('Giocatore eliminato', 'info');
    await loadPlayers();
  } catch (err) {
    showToast('Errore eliminazione', 'error');
  }
}

// ─── PANNELLO 2 — SIMULAZIONE ─────────────────────────────────────

let simPollingInterval = null;
let simStartTime = null;
let simDuration = 0;

// Avvia la simulazione selezionata e resetta lo stato della UI e della minimappa.
async function startSimulation() {
  const playerIds = [...document.querySelectorAll('.sim-player-cb:checked')].map(cb => cb.value);
  const durationSeconds = parseInt(document.getElementById('input-duration').value, 10);

  if (playerIds.length === 0) { showToast('Seleziona almeno un giocatore', 'error'); return; }

  try {
    const res = await fetch(`${API}/api/simulation/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ playerIds, durationSeconds })
    });

    const data = await res.json();
    if (!res.ok) { showToast(data.error || 'Errore avvio simulazione', 'error'); return; }

    showToast(`Simulazione avviata per ${data.players.length} giocatori`, 'success');
    simStartTime = Date.now();
    simDuration = durationSeconds * 1000;

    // ── Reset completo stato minimappa tra una sessione e l'altra ──
    simWinner = null;
    minimapTargetPos  = {};
    minimapCurrentPos = {};
    // Pulisci il canvas
    const canvas = document.getElementById('minimap');
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    }
    document.getElementById('minimap-legend').innerHTML = '';

    // Reset UI
    const bar = document.getElementById('sim-progress-bar');
    if (bar) bar.style.width = '0%';
    const box = document.getElementById('sim-status-box');
    if (box) box.className = 'status-box running';

    document.getElementById('btn-start-sim').disabled = true;
    document.getElementById('progress-wrap-sim').style.display = 'block';
    document.getElementById('minimap-wrap').style.display = 'block';

    // Pulisci i pannello analisi (punto 3: dati effimeri)
    document.getElementById('analysis-cards').innerHTML =
      '<div class="empty-state">Esegui l\'analisi dopo la simulazione</div>';

    startSimPolling();
  } catch (err) {
    showToast('Errore di rete', 'error');
  }
}

// Avvia il polling della simulazione ogni secondo e l'aggiornamento della minimappa.
function startSimPolling() {
  clearInterval(simPollingInterval);
  simPollingInterval = setInterval(pollSimStatus, 1000);
  // Minimap ha il suo loop separato, più veloce
  startMinimapLoop();
}

// Poll periodico dello stato della simulazione per aggiornare progress bar e stato.
async function pollSimStatus() {
  try {
    const res = await fetch(`${API}/api/simulation/status`);
    const data = await res.json();

    const box  = document.getElementById('sim-status-box');
    const icon = document.getElementById('sim-status-icon');
    const text = document.getElementById('sim-status-text');
    const bar  = document.getElementById('sim-progress-bar');

    if (data.status === 'running') {
      box.className = 'status-box running';
      icon.textContent = '◈';

      // Calcola progresso usando startedAt dal server — preciso anche dopo un reload
      const elapsed = Date.now() - new Date(data.startedAt).getTime();
      const total   = (data.durationSeconds || 10) * 1000;
      const pct     = Math.min((elapsed / total) * 100, 99);
      bar.style.width = pct + '%';

      const secsLeft = Math.max(0, Math.ceil((total - elapsed) / 1000));
      text.textContent = `In corso... ${secsLeft}s rimasti (${data.playerCount} giocatori)`;
    } else if (data.status === 'completed') {
      box.className = 'status-box completed';
      icon.textContent = '✓';
      text.textContent = `Completata — ${new Date(data.endedAt).toLocaleTimeString('it-IT')}`;
      bar.style.width = '100%';
      clearInterval(simPollingInterval);
      stopMinimapLoop();
      document.getElementById('btn-start-sim').disabled = false;
      showToast('Simulazione completata! Ora puoi analizzare.', 'success');
      loadPlayers();
      // Ultimo fetch posizioni + vincitore reale dal server
      await fetchAndSetPositions();
    }
  } catch (err) {
    console.error('Polling error:', err);
  }
}

// ─── MINIMAPPA ────────────────────────────────────────────────────

const CANVAS_SIZE = 280;
const WORLD_SIZE  = 1000;
const SCALE       = CANVAS_SIZE / WORLD_SIZE;

// Posizioni target (server) e correnti (interpolate per rAF)
let minimapTargetPos  = {}; // { id: {x, y, alive, isWinner, username} }
let minimapCurrentPos = {}; // { id: {x, y, opacity} }
let minimapFetchInterval = null;
let minimapRafId = null;

// Assegna colori coerenti ai giocatori per il rendering della minimappa.
function assignMinimapColors(players) {
  players.forEach((p, i) => {
    const id = String(p._id);
    if (!minimapPlayerColors[id]) {
      minimapPlayerColors[id] = PLAYER_COLORS[i % PLAYER_COLORS.length];
    }
  });
}

// Avvia il polling delle posizioni e l'animazione continua della minimappa.
function startMinimapLoop() {
  stopMinimapLoop();
  minimapFetchInterval = setInterval(fetchPositions, 600);
  fetchPositions();
  animateMinimap();
}

// Ferma il ciclo di aggiornamento minimappa e il requestAnimationFrame.
function stopMinimapLoop() {
  clearInterval(minimapFetchInterval);
  cancelAnimationFrame(minimapRafId);
}

// Recupera le posizioni corrente dei giocatori dal server e le salva come target.
async function fetchPositions() {
  try {
    const res = await fetch(`${API}/api/simulation/positions`);
    const positions = await res.json();
    if (!Array.isArray(positions)) return;

    positions.forEach(p => {
      const id = String(p.playerId);
      const cx = (p.positionX ?? 500) * SCALE;
      const cy = (p.positionY ?? 500) * SCALE;

      minimapTargetPos[id] = {
        x: cx, y: cy,
        alive: p.alive !== false,
        isWinner: !!p.isWinner,
        username: p.username
      };

      // Prima volta: posizione corrente = target, opacity piena
      if (!minimapCurrentPos[id]) {
        minimapCurrentPos[id] = { x: cx, y: cy, opacity: 1 };
      }
    });

    renderMinimapLegend(positions);
  } catch (err) { /* silenzioso */ }
}

// Recupera le posizioni finali della sessione e aggiorna lo stato della minimappa.
async function fetchAndSetPositions() {
  try {
    const res = await fetch(`${API}/api/simulation/positions`);
    const positions = await res.json();
    if (!Array.isArray(positions) || !positions.length) return;

    positions.forEach(p => {
      const id = String(p.playerId);
      const cx = (p.positionX ?? 500) * SCALE;
      const cy = (p.positionY ?? 500) * SCALE;
      minimapTargetPos[id]  = { x: cx, y: cy, alive: p.alive, isWinner: !!p.isWinner, username: p.username };
      minimapCurrentPos[id] = { x: cx, y: cy, opacity: p.alive ? 1 : 0 };
      if (p.isWinner) simWinner = id;
    });

    renderMinimapLegend(positions);
  } catch (err) { console.error('Minimap final error:', err); }
}

// Interpola la posizione e l'opacità dei punti minimappa ad ogni frame.
function animateMinimap() {
  const LERP = 0.10;

  Object.keys(minimapTargetPos).forEach(id => {
    const target  = minimapTargetPos[id];
    const current = minimapCurrentPos[id] || { x: target.x, y: target.y, opacity: 1 };

    // Interpolazione posizione
    current.x += (target.x - current.x) * LERP;
    current.y += (target.y - current.y) * LERP;

    // Interpolazione opacity: i morti sfumano a 0 gradualmente
    const targetOpacity = target.alive ? 1 : 0;
    current.opacity = current.opacity ?? 1;
    current.opacity += (targetOpacity - current.opacity) * 0.05;

    minimapCurrentPos[id] = current;
  });

  drawMinimap();
  minimapRafId = requestAnimationFrame(animateMinimap);
}

// Disegna il canvas della minimappa con griglia e punti giocatore.
function drawMinimap() {
  const canvas = document.getElementById('minimap');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
  ctx.fillStyle = '#0a0c10';
  ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

  // Griglia
  ctx.strokeStyle = 'rgba(30,42,58,0.8)';
  ctx.lineWidth = 0.5;
  for (let i = 0; i <= CANVAS_SIZE; i += CANVAS_SIZE / 5) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, CANVAS_SIZE); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(CANVAS_SIZE, i); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(0,212,255,0.2)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

  // Disegna ogni giocatore con opacity interpolata
  Object.keys(minimapCurrentPos).forEach(id => {
    const cur     = minimapCurrentPos[id];
    const target  = minimapTargetPos[id];
    if (!cur || cur.opacity < 0.02) return; // completamente sparito, skip

    const color   = minimapPlayerColors[id] || '#ffffff';
    const isWinner = target?.isWinner && simWinner === id;
    const alpha   = cur.opacity;

    ctx.globalAlpha = alpha;

    if (isWinner) {
      // Alone pulsante per il vincitore
      ctx.beginPath();
      ctx.arc(cur.x, cur.y, 14, 0, Math.PI * 2);
      ctx.fillStyle = `${color}22`;
      ctx.fill();
    }

    ctx.beginPath();
    ctx.arc(cur.x, cur.y, isWinner ? 7 : 5, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = isWinner ? 18 : 8;
    ctx.fill();
    ctx.shadowBlur = 0;

    // Croce ✕ per i morti in fase di dissolvenza
    if (!target?.alive && alpha > 0.1) {
      ctx.strokeStyle = '#ff3355';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cur.x - 5, cur.y - 5); ctx.lineTo(cur.x + 5, cur.y + 5);
      ctx.moveTo(cur.x + 5, cur.y - 5); ctx.lineTo(cur.x - 5, cur.y + 5);
      ctx.stroke();
    }

    if (isWinner) {
      ctx.fillStyle = color;
      ctx.font = 'bold 10px "Share Tech Mono", monospace';
      ctx.fillText('WINNER', cur.x + 10, cur.y - 6);
    }

    ctx.globalAlpha = 1;
  });
}

// Mostra la legenda dei giocatori con stato vivo/morto e vincitore.
function renderMinimapLegend(positions) {
  const legend = document.getElementById('minimap-legend');
  legend.innerHTML = positions.map(p => {
    const id = String(p.playerId);
    const color = minimapPlayerColors[id] || '#ffffff';
    const isWinner = p.isWinner || (simWinner && simWinner === id);
    const isDead = p.alive === false;
    return `
      <div class="legend-item ${isWinner ? 'legend-winner' : ''} ${isDead ? 'legend-dead' : ''}">
        <span class="legend-dot" style="background:${isDead ? '#333' : color};box-shadow:0 0 6px ${isDead ? 'transparent' : color}"></span>
        <span class="legend-name" style="${isDead ? 'text-decoration:line-through;opacity:0.4' : ''}">${escHtml(p.username)}</span>
        ${isWinner ? '<span class="legend-crown">👑</span>' : ''}
        ${isDead && !isWinner ? '<span style="font-size:10px;opacity:0.5">✕</span>' : ''}
      </div>
    `;
  }).join('');
}

// ─── PANNELLO 3 — ANALISI ─────────────────────────────────────────

// Esegue l'analisi dei giocatori nell'ultima sessione e aggiorna le card.
async function runAnalysis() {
  const btn = document.querySelector('#panel-analysis .btn');
  btn.disabled = true;
  btn.textContent = '⟳ ANALISI IN CORSO...';

  try {
    const res = await fetch(`${API}/api/analysis/run`, { method: 'POST' });
    const data = await res.json();

    if (!res.ok) { showToast(data.error || 'Errore analisi', 'error'); return; }

    renderAnalysisCards(data.results);
    showToast(`Analisi completata: ${data.analyzed} giocatori`, 'success');
    loadPlayers();
  } catch (err) {
    showToast('Errore di rete', 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = '🔍 ANALIZZA TUTTI';
  }
}

// Costruisce le card grafiche dei risultati di analisi per ogni giocatore.
function renderAnalysisCards(results) {
  const container = document.getElementById('analysis-cards');
  if (!results || results.length === 0) {
    container.innerHTML = `<div class="empty-state">Nessun risultato</div>`;
    return;
  }

  results.sort((a, b) => b.suspicionScore - a.suspicionScore);

  container.innerHTML = results.map((r, i) => {
    if (r.error) {
      return `<div class="analysis-card"><div class="card-header">
        <span class="card-username">${escHtml(r.username)}</span></div>
        <span style="color:var(--red);font-size:11px;font-family:var(--mono)">${r.error}</span></div>`;
    }

    const cls  = scoreClass(r.suspicionScore);
    const pct  = Math.min((r.suspicionScore / 115) * 100, 100).toFixed(1);
    const badges = r.detectedCheats.length > 0
      ? r.detectedCheats.map(c => `<span class="badge badge-${c}">${c.toUpperCase()}</span>`).join('')
      : `<span class="badge-none">Nessun cheat rilevato</span>`;
    const m = r.metrics || {};

    // Serialize metrics safely for data attribute
    const metricsJson = escHtml(JSON.stringify(m));

    return `
      <div class="analysis-card" style="animation-delay:${i * 0.06}s">
        <div class="card-header">
          <span class="card-username">${escHtml(r.username)}</span>
          <div class="cheat-badges">${badges}</div>
        </div>

        <div class="progress-wrap">
          <div class="progress-label">
            <span>SUSPICION SCORE</span>
            <span>${r.suspicionScore} / 115</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill ${cls}" style="width:${pct}%"></div>
          </div>
        </div>

        <div class="metrics-grid">
          <div class="metric-item">
            <div class="metric-label">Avg Accuracy</div>
            <div class="metric-value">${m.avgAccuracy !== undefined ? (m.avgAccuracy * 100).toFixed(1) + '%' : '—'}</div>
          </div>
          <div class="metric-item">
            <div class="metric-label">CV Accuracy</div>
            <div class="metric-value metric-value--small">${m.cvAccuracy !== undefined ? m.cvAccuracy.toFixed(3) : '—'} <span class="metric-hint">(↓=bot)</span></div>
          </div>
          <div class="metric-item">
            <div class="metric-label">Avg Action Δ</div>
            <div class="metric-value">${m.avgActionInterval !== undefined ? m.avgActionInterval.toFixed(0) + 'ms' : '—'}</div>
          </div>
          <div class="metric-item">
            <div class="metric-label">Std Action Δ</div>
            <div class="metric-value metric-value--small">${m.stdActionInterval !== undefined ? m.stdActionInterval.toFixed(1) + 'ms' : '—'} <span class="metric-hint">(↓=macro)</span></div>
          </div>
          <div class="metric-item">
            <div class="metric-label">Max Speed</div>
            <div class="metric-value">${m.maxDeltaRatio !== undefined ? m.maxDeltaRatio.toFixed(2) + ' u/ms' : '—'}</div>
          </div>
          <div class="metric-item">
            <div class="metric-label">Teleport outlier</div>
            <div class="metric-value metric-value--small">${m.teleportCount !== undefined ? m.teleportCount + ' eventi' : '—'} <span class="metric-hint">(IQR)</span></div>
          </div>
        </div>

        <div class="ai-btn-row">
          <button class="btn btn-ai" onclick="generateAIReport('${r.playerId}', this)"
                  data-metrics="${metricsJson}">
            ✦ GENERA REFERTO (Qwen AI)
          </button>
          <button class="btn btn-ai-refresh" onclick="refreshAIReport('${r.playerId}')" title="Rigenera referto">↺</button>
        </div>
        <div class="ai-powered-note">powered by OpenRouter / free router</div>

        <div class="ai-report" id="ai-report-${r.playerId}" style="display:none"></div>
      </div>
    `;
  }).join('');
}

// ─── AI REPORT ────────────────────────────────────────────────────

// Resetta il bilancio del referto AI e rilancia la generazione.
function refreshAIReport(playerId) {
  const reportBox = document.getElementById(`ai-report-${playerId}`);
  const mainBtn   = reportBox?.previousElementSibling?.previousElementSibling?.querySelector('.btn-ai');
  if (mainBtn) {
    mainBtn.disabled = false;
    mainBtn.textContent = '✦ GENERA REFERTO (Qwen AI)';
  }
  if (reportBox) {
    reportBox.style.display = 'none';
    reportBox.textContent = '';
    reportBox.className = 'ai-report';
  }
  // Riattiva il bottone principale e triggera subito
  if (mainBtn) generateAIReport(playerId, mainBtn);
}

// Chiede al backend la generazione del referto AI per un giocatore.
async function generateAIReport(playerId, btn) {
  let metrics = {};
  try { metrics = JSON.parse(btn.dataset.metrics || '{}'); } catch(e) {}

  const reportBox = document.getElementById(`ai-report-${playerId}`);
  btn.disabled = true;
  btn.textContent = '⟳ GENERAZIONE IN CORSO...';
  reportBox.style.display = 'block';
  reportBox.textContent = '';
  reportBox.className = 'ai-report loading';

  try {
    const res = await fetch(`${API}/api/ai/report/${playerId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ metrics })
    });

    const data = await res.json();
    reportBox.className = 'ai-report';

    if (!res.ok) {
      reportBox.textContent = '⚠ ' + (data.error || 'Errore generazione referto');
      reportBox.classList.add('error');
      btn.disabled = false;
      btn.textContent = '✦ RIPROVA';
      return;
    }

    typewriterEffect(reportBox, data.report);
    btn.textContent = '✦ REFERTO GENERATO';
    btn.disabled = false; // riabilita sempre per permettere refresh
  } catch (err) {
    reportBox.className = 'ai-report error';
    reportBox.textContent = '⚠ Errore di rete';
    btn.disabled = false;
    btn.textContent = '✦ RIPROVA';
  }
}

// Mostra il testo del referto AI con un effetto di digitazione progressiva.
function typewriterEffect(el, text, speed = 18) {
  el.textContent = '';
  let i = 0;
  const timer = setInterval(() => {
    el.textContent += text[i++];
    if (i >= text.length) clearInterval(timer);
  }, speed);
}

// ─── INIT ─────────────────────────────────────────────────────────

// Inizializza l'applicazione e ripristina eventuali simulazioni in corso.
document.addEventListener('DOMContentLoaded', async () => {
  loadPlayers();

  // Controlla se c'è una sessione in corso al caricamento della pagina
  try {
    const res  = await fetch(`${API}/api/simulation/status`);
    const data = await res.json();

    if (data.status === 'running') {
      // C'è una sessione attiva: ripristina il polling e la minimappa
      simStartTime = Date.now() - ((data.durationSeconds || 10) * 500); // stima approssimativa
      simDuration  = (data.durationSeconds || 10) * 1000;
      document.getElementById('btn-start-sim').disabled = true;
      document.getElementById('progress-wrap-sim').style.display = 'block';
      document.getElementById('minimap-wrap').style.display = 'block';
      startSimPolling();
    } else if (data.status === 'completed') {
      // Sessione completata: mostra la mappa finale ma non bloccare il bottone
      document.getElementById('minimap-wrap').style.display = 'block';
      document.getElementById('btn-start-sim').disabled = false;
      await fetchAndSetPositions();
    }
    // 'no_session': stato pulito, non fare niente
  } catch (err) {
    console.error('Init status check failed:', err);
  }
});
