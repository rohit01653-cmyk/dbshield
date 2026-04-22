import { useState, useEffect, useRef, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { Sidebar } from './components/Sidebar';
import { Dashboard } from './components/Dashboard';
import { LiveMonitor } from './components/LiveMonitor';
import { Simulate } from './components/Simulate';
import type { Alert, Stats, HistoryPoint, Page } from './types';

function App() {
  const [page, setPage] = useState<Page>('dashboard');
  const [connected, setConnected] = useState(false);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [stats, setStats] = useState<Stats>({ totalQueries: 0, blockedAttacks: 0, highRisk: 0, safeQueries: 0 });
  const [history, setHistory] = useState<HistoryPoint[]>([]);
  const [newAlertIds, setNewAlertIds] = useState<Set<string>>(new Set());

  const [simLog, setSimLog] = useState<string[]>([]);
  const [simRunning, setSimRunning] = useState(false);
  const [simComplete, setSimComplete] = useState(false);
  const [blocked, setBlocked] = useState(0);

  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    fetch('http://localhost:8000/api/alerts')
      .then(r => r.json())
      .then(data => setAlerts(data))
      .catch(() => {});

    fetch('http://localhost:8000/api/stats')
      .then(r => r.json())
      .then(data => setStats(data))
      .catch(() => {});

    fetch('http://localhost:8000/api/history')
      .then(r => r.json())
      .then(data => setHistory(data))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const socket = io('http://localhost:8000', { transports: ['websocket', 'polling'] });
    socketRef.current = socket;

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));

    socket.on('new_alert', (alert: Alert) => {
      setAlerts(prev => [alert, ...prev].slice(0, 100));
      setNewAlertIds(prev => {
        const next = new Set(prev);
        next.add(alert.id);
        setTimeout(() => {
          setNewAlertIds(cur => {
            const upd = new Set(cur);
            upd.delete(alert.id);
            return upd;
          });
        }, 1000);
        return next;
      });
    });

    socket.on('stats_update', (newStats: Stats) => {
      setStats(newStats);
    });

    socket.on('history_update', (newHistory: HistoryPoint[]) => {
      setHistory(newHistory);
    });

    socket.on('sim_complete', (result: { blocked: number; total: number }) => {
      setSimRunning(false);
      setSimComplete(true);
      setBlocked(result.blocked);
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  const handleRunSimulation = useCallback(() => {
    setSimLog(['Starting simulation...']);
    setSimRunning(true);
    setSimComplete(false);
    fetch('http://localhost:8000/api/simulate', { method: 'POST' })
      .catch(() => setSimRunning(false));
  }, []);

  const handleTestNormal = useCallback(async () => {
    setSimLog(prev => [...prev, '> Testing normal query...']);
    try {
      await fetch('http://localhost:8000/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: 'SELECT * FROM users', username: 'testuser' }),
      });
      setSimLog(prev => [...prev, '✓ Normal query analyzed']);
    } catch {
      setSimLog(prev => [...prev, '✗ Error']);
    }
  }, []);

  const handleTestInjection = useCallback(async () => {
    setSimLog(prev => [...prev, '> Testing SQL injection...']);
    try {
      await fetch('http://localhost:8000/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: "SELECT * FROM users WHERE id=1 UNION SELECT username,password FROM admin--", username: 'attacker' }),
      });
      setSimLog(prev => [...prev, '✗ Injection attempt detected']);
    } catch {
      setSimLog(prev => [...prev, '✗ Error']);
    }
  }, []);

  return (
    <div className="min-h-screen bg-[#0a0f1e] text-slate-100">
      <Sidebar currentPage={page} onNavigate={setPage} connected={connected} />
      <main className="ml-[220px] min-h-screen p-8">
        <div className="max-w-7xl">
          {page === 'dashboard' && <Dashboard alerts={alerts} stats={stats} history={history} newAlertIds={newAlertIds} />}
          {page === 'monitor' && <LiveMonitor alerts={alerts} newAlertIds={newAlertIds} />}
          {page === 'simulate' && (
            <Simulate
              onRunSimulation={handleRunSimulation}
              onTestNormal={handleTestNormal}
              onTestInjection={handleTestInjection}
              simRunning={simRunning}
              simLog={simLog}
              simComplete={simComplete}
              blocked={blocked}
              total={alerts.length}
            />
          )}
        </div>
      </main>
    </div>
  );
}

export default App;
