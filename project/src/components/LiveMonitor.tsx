import { useState } from 'react';
import { AlertCard } from './AlertCard';
import type { Alert } from '../types';

interface LiveMonitorProps {
  alerts: Alert[];
  newAlertIds: Set<string>;
}

type RiskFilter = 'all' | 'low' | 'medium' | 'high' | 'critical';

const filterButtons: { value: RiskFilter; label: string; color: string }[] = [
  { value: 'all', label: 'All', color: 'bg-slate-600' },
  { value: 'low', label: 'Low', color: 'bg-green-600' },
  { value: 'medium', label: 'Medium', color: 'bg-amber-600' },
  { value: 'high', label: 'High', color: 'bg-orange-600' },
  { value: 'critical', label: 'Critical', color: 'bg-red-600' },
];

export function LiveMonitor({ alerts, newAlertIds }: LiveMonitorProps) {
  const [filter, setFilter] = useState<RiskFilter>('all');

  const filtered = filter === 'all' ? alerts : alerts.filter(a => a.risk === filter);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white mb-1">Live Monitor</h1>
          <p className="text-sm text-slate-500">Real-time alert streaming</p>
        </div>
        <div className="flex items-center gap-1.5 px-3 py-1.5 bg-red-500/10 border border-red-500/30 rounded-lg">
          <div className="w-2 h-2 bg-red-400 rounded-full animate-pulse" />
          <span className="text-xs font-semibold text-red-400">LIVE</span>
        </div>
      </div>

      <div className="flex gap-2 flex-wrap">
        {filterButtons.map(btn => (
          <button
            key={btn.value}
            onClick={() => setFilter(btn.value)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all duration-150 ${
              filter === btn.value
                ? `${btn.color} text-white`
                : 'bg-slate-900/50 text-slate-400 hover:text-slate-200 border border-slate-800 hover:border-slate-700'
            }`}
          >
            {btn.label} ({alerts.filter(a => btn.value === 'all' || a.risk === btn.value).length})
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="text-center py-12 text-slate-500">
            {filter === 'all' ? 'No alerts yet' : `No ${filter} risk alerts`}
          </div>
        ) : (
          filtered.map(alert => (
            <AlertCard key={alert.id} alert={alert} isNew={newAlertIds.has(alert.id)} />
          ))
        )}
      </div>
    </div>
  );
}
