import { User, Clock } from 'lucide-react';
import type { Alert } from '../types';

interface AlertCardProps {
  alert: Alert;
  isNew?: boolean;
}

const riskConfig = {
  critical: {
    badge: 'bg-red-500/20 text-red-400 border-red-500/40',
    border: 'border-l-4 border-l-red-500',
    glow: 'shadow-[0_0_24px_rgba(239,68,68,0.15)]',
    bar: 'bg-red-500',
    label: 'CRITICAL',
  },
  high: {
    badge: 'bg-orange-500/20 text-orange-400 border-orange-500/40',
    border: 'border-l-4 border-l-orange-500',
    glow: '',
    bar: 'bg-orange-500',
    label: 'HIGH',
  },
  medium: {
    badge: 'bg-amber-500/20 text-amber-400 border-amber-500/40',
    border: 'border-l-4 border-l-amber-500',
    glow: '',
    bar: 'bg-amber-400',
    label: 'MEDIUM',
  },
  low: {
    badge: 'bg-green-500/20 text-green-400 border-green-500/40',
    border: 'border-l-4 border-l-green-500',
    glow: '',
    bar: 'bg-green-500',
    label: 'LOW',
  },
};

function formatTimestamp(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function AlertCard({ alert, isNew = false }: AlertCardProps) {
  const config = riskConfig[alert.risk];
  const truncatedQuery = alert.query.length > 80 ? alert.query.slice(0, 80) + '…' : alert.query;

  return (
    <div
      className={`
        bg-[#0f172a] border border-[#1e293b] ${config.border} rounded-lg p-4
        ${config.glow}
        ${isNew ? 'animate-slide-in' : ''}
        transition-all duration-300
      `}
    >
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex items-center gap-2">
          <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold border ${config.badge}`}>
            {config.label}
          </span>
          <div className="flex items-center gap-1.5 text-slate-400 text-xs">
            <User className="w-3.5 h-3.5" />
            <span className="font-medium text-slate-300">{alert.username}</span>
          </div>
        </div>
        <div className="flex items-center gap-1 text-slate-500 text-xs flex-shrink-0">
          <Clock className="w-3.5 h-3.5" />
          <span>{formatTimestamp(alert.timestamp)}</span>
        </div>
      </div>

      <p className="text-slate-300 text-sm font-mono bg-slate-900/60 rounded px-3 py-2 mb-3 border border-slate-800 truncate">
        {truncatedQuery}
      </p>

      <div className="space-y-2 mb-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-slate-500">Injection</span>
          <div className="flex-1 h-1 bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-red-500 rounded-full transition-all duration-500"
              style={{ width: `${Math.round(alert.injection_score * 100)}%` }}
            />
          </div>
          <span className="text-xs text-slate-400 tabular-nums w-8">{Math.round(alert.injection_score * 100)}%</span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-slate-500">Anomaly</span>
          <div className="flex-1 h-1 bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-amber-500 rounded-full transition-all duration-500"
              style={{ width: `${Math.round(alert.anomaly_score * 100)}%` }}
            />
          </div>
          <span className="text-xs text-slate-400 tabular-nums w-8">{Math.round(alert.anomaly_score * 100)}%</span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-slate-500">Behavior</span>
          <div className="flex-1 h-1 bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-blue-500 rounded-full transition-all duration-500"
              style={{ width: `${Math.round(alert.behavior_score * 100)}%` }}
            />
          </div>
          <span className="text-xs text-slate-400 tabular-nums w-8">{Math.round(alert.behavior_score * 100)}%</span>
        </div>
      </div>

      {alert.reasons.length > 0 && (
        <div className="text-xs text-slate-500 space-y-0.5">
          {alert.reasons.map((reason, i) => (
            <div key={i}>• {reason}</div>
          ))}
        </div>
      )}
    </div>
  );
}
