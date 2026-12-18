import { Database, ShieldOff, AlertTriangle, CheckCircle } from 'lucide-react';
import { LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { StatCard } from './StatCard';
import { AlertCard } from './AlertCard';
import type { Alert, Stats, HistoryPoint } from '../types';

interface DashboardProps {
  alerts: Alert[];
  stats: Stats;
  history: HistoryPoint[];
  newAlertIds: Set<string>;
}

export function Dashboard({ alerts, stats, history, newAlertIds }: DashboardProps) {
  const displayAlerts = alerts.slice(0, 15);

  const pieData = [
    { name: 'Critical', value: alerts.filter(a => a.risk === 'critical').length, fill: '#ef4444' },
    { name: 'High', value: alerts.filter(a => a.risk === 'high').length, fill: '#f97316' },
    { name: 'Medium', value: alerts.filter(a => a.risk === 'medium').length, fill: '#f59e0b' },
    { name: 'Low', value: alerts.filter(a => a.risk === 'low').length, fill: '#22c55e' },
  ].filter(item => item.value > 0);

  const totalAlerts = pieData.reduce((sum, item) => sum + item.value, 0);

  const chartData = history.slice(-30).map(point => ({
    timestamp: new Date(point.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    injection: Math.round(point.injection_score * 100),
    anomaly: Math.round(point.anomaly_score * 100),
    behavior: Math.round(point.behavior_score * 100),
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white mb-1">Security Dashboard</h1>
        <p className="text-sm text-slate-500">Real-time database security monitoring</p>
      </div>

      <div className="grid grid-cols-4 gap-4">
        <StatCard label="Total Queries" value={stats.totalQueries} icon={<Database className="w-5 h-5" />} accent="blue" />
        <StatCard label="Blocked Attacks" value={stats.blockedAttacks} icon={<ShieldOff className="w-5 h-5" />} accent="red" />
        <StatCard label="High Risk" value={stats.highRisk} icon={<AlertTriangle className="w-5 h-5" />} accent="amber" />
        <StatCard label="Safe Queries" value={stats.safeQueries} icon={<CheckCircle className="w-5 h-5" />} accent="green" />
      </div>

      <div className="grid grid-cols-[60%_40%] gap-6">
        <div className="bg-[#0f172a] border border-[#1e293b] rounded-xl p-5">
          <h2 className="text-sm font-semibold text-white mb-4">Query Score Timeline</h2>
          {chartData.length > 0 ? (
            <ResponsiveContainer width="100%" height={280}>
              <LineChart data={chartData} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                <XAxis dataKey="timestamp" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} domain={[0, 100]} />
                <Tooltip contentStyle={{ backgroundColor: '#0f172a', border: '1px solid #1e293b', borderRadius: '8px' }} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Line type="monotone" dataKey="injection" stroke="#ef4444" isAnimationActive={false} strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="anomaly" stroke="#f59e0b" isAnimationActive={false} strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="behavior" stroke="#3b82f6" isAnimationActive={false} strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-[280px] flex items-center justify-center text-slate-600">No data yet</div>
          )}
        </div>

        <div className="bg-[#0f172a] border border-[#1e293b] rounded-xl p-5 flex flex-col items-center justify-center">
          <h2 className="text-sm font-semibold text-white mb-4 w-full">Risk Distribution</h2>
          {pieData.length > 0 ? (
            <>
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie data={pieData} cx="50%" cy="50%" innerRadius={60} outerRadius={90} dataKey="value" isAnimationActive={false}>
                    {pieData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.fill} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <div className="text-center text-2xl font-bold text-white mt-2">{totalAlerts}</div>
              <div className="text-xs text-slate-500">alerts</div>
            </>
          ) : (
            <div className="h-[220px] flex items-center justify-center text-slate-600">No alerts</div>
          )}
        </div>
      </div>

      <div className="bg-[#0f172a] border border-[#1e293b] rounded-xl p-5">
        <h2 className="text-sm font-semibold text-white mb-4">Alert Feed (Last 15)</h2>
        <div className="space-y-3">
          {displayAlerts.length === 0 ? (
            <div className="text-center py-8 text-slate-500">No alerts yet</div>
          ) : (
            displayAlerts.map(alert => (
              <AlertCard key={alert.id} alert={alert} isNew={newAlertIds.has(alert.id)} />
            ))
          )}
        </div>
      </div>
    </div>
  );
}
