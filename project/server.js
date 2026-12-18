import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: '*', methods: ['GET', 'POST'] }
});

const PYTHON_API = 'http://localhost:8001';

app.use(cors());
app.use(express.json());

// Forward alerts storage
let alerts = [];
let queryHistory = [];
let stats = { totalQueries: 0, blockedAttacks: 0, highRisk: 0, safeQueries: 0 };

// ── helpers ──────────────────────────────────────────────
function updateStats(alert) {
  stats.totalQueries++;
  if (alert.blocked)                                      stats.blockedAttacks++;
  if (['high','critical'].includes(alert.risk_level))     stats.highRisk++;
  if (alert.risk_level === 'low')                         stats.safeQueries++;
}

function normalizeAlert(raw) {
  // Python uses risk_level, frontend uses risk — support both
  return {
    id: raw.id || `${Date.now()}-${Math.random().toString(36).substr(2,9)}`,
    query:           raw.query,
    username:        raw.username,
    risk:            raw.risk_level || raw.risk || 'low',
    risk_level:      raw.risk_level || raw.risk || 'low',
    injection_score: raw.injection_score ?? 0,
    anomaly_score:   raw.anomaly_score   ?? 0,
    behavior_score:  raw.behavior_score  ?? 0,
    final_score:     raw.final_score     ?? 0,
    blocked:         raw.blocked         ?? false,
    reasons:         typeof raw.reasons === 'string' ? (() => { try { return JSON.parse(raw.reasons); } catch { return [raw.reasons]; } })() : (Array.isArray(raw.reasons) ? raw.reasons : []),
    timestamp:       raw.timestamp       || new Date().toISOString(),
  };
}

// ── routes ───────────────────────────────────────────────

// Load existing alerts from Python/DB on startup
async function loadInitialData() {
  try {
    const r = await fetch(`${PYTHON_API}/api/alerts`);
    const data = await r.json();
    alerts = data.map(normalizeAlert);
    console.log(`✅ Loaded ${alerts.length} alerts from Python backend`);
  } catch (e) {
    console.warn('⚠️  Could not load initial alerts from Python:', e.message);
  }
  try {
    const r = await fetch(`${PYTHON_API}/api/stats`);
    stats = await r.json();
    // normalize key names
    stats = {
      totalQueries:  stats.total_queries   ?? stats.totalQueries  ?? 0,
      blockedAttacks:stats.blocked_attacks ?? stats.blockedAttacks ?? 0,
      highRisk:      stats.high_risk       ?? stats.highRisk       ?? 0,
      safeQueries:   stats.safe_queries    ?? stats.safeQueries    ?? 0,
    };
  } catch (e) {
    console.warn('⚠️  Could not load stats from Python:', e.message);
  }
}

app.get('/api/alerts', (req, res) => res.json(alerts.slice(0, 50)));
app.get('/api/stats',  (req, res) => res.json(stats));
app.get('/api/history',(req, res) => res.json(queryHistory.slice(-30)));

// Analyze a single query via real Python ML
app.post('/api/analyze', async (req, res) => {
  const { query, username } = req.body;
  if (!query) return res.status(400).json({ error: 'Query required' });

  try {
    const r = await fetch(`${PYTHON_API}/api/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, username: username || 'user' }),
    });
    const raw = await r.json();
    const alert = normalizeAlert(raw);

    alerts.unshift(alert);
    if (alerts.length > 100) alerts.pop();
    queryHistory.push({ ...alert, timestamp: new Date() });
    if (queryHistory.length > 30) queryHistory.shift();

    updateStats(alert);
    io.emit('new_alert',     alert);
    io.emit('stats_update',  stats);
    io.emit('history_update',queryHistory);

    res.json(alert);
  } catch (e) {
    console.error('Python ML error:', e.message);
    res.status(502).json({ error: 'Python backend unavailable', detail: e.message });
  }
});

// Run full simulation via real Python ML
app.post('/api/simulate', async (req, res) => {
  res.json({ message: 'Simulation started' });

  try {
    const r = await fetch(`${PYTHON_API}/api/simulate`, { method: 'POST' });
    const data = await r.json();

    // Stream each result to frontend
    for (const raw of (data.results || [])) {
      const alert = normalizeAlert(raw);
      alerts.unshift(alert);
      if (alerts.length > 100) alerts.pop();
      updateStats(alert);
      io.emit('new_alert',    alert);
      io.emit('stats_update', stats);
      await new Promise(r => setTimeout(r, 600));
    }

    io.emit('sim_complete', {
      blocked: data.blocked ?? 0,
      total:   data.total   ?? 0,
    });
  } catch (e) {
    console.error('Simulation error:', e.message);
    io.emit('sim_complete', { blocked: 0, total: 0 });
  }
});

io.on('connection', socket => {
  console.log('🔌 Client connected:', socket.id);
  // Send current state immediately on connect
  socket.emit('stats_update',  stats);
  socket.emit('history_update',queryHistory);
  socket.on('disconnect', () => console.log('🔌 Client disconnected:', socket.id));
});

httpServer.listen(8000, async () => {
  console.log('🛡️  DBShield Node bridge running on http://localhost:8000');
  await loadInitialData();
});