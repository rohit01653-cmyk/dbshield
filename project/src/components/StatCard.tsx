import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';

interface StatCardProps {
  label: string;
  value: number;
  icon: ReactNode;
  accent: 'blue' | 'red' | 'green' | 'amber';
}

const accentMap = {
  blue: {
    icon: 'bg-blue-500/10 border-blue-500/20 text-blue-400',
    value: 'text-blue-400',
  },
  red: {
    icon: 'bg-red-500/10 border-red-500/20 text-red-400',
    value: 'text-red-400',
  },
  green: {
    icon: 'bg-green-500/10 border-green-500/20 text-green-400',
    value: 'text-green-400',
  },
  amber: {
    icon: 'bg-amber-500/10 border-amber-500/20 text-amber-400',
    value: 'text-amber-400',
  },
};

export function StatCard({ label, value, icon, accent }: StatCardProps) {
  const [isUpdating, setIsUpdating] = useState(false);
  const [prevValue, setPrevValue] = useState(value);
  const colors = accentMap[accent];

  useEffect(() => {
    if (value !== prevValue) {
      setIsUpdating(true);
      setPrevValue(value);
      const timer = setTimeout(() => setIsUpdating(false), 600);
      return () => clearTimeout(timer);
    }
  }, [value, prevValue]);

  return (
    <div className={`bg-[#0f172a] border border-[#1e293b] rounded-xl p-5 flex items-center gap-4 transition-all duration-300 ${isUpdating ? 'scale-105 shadow-lg shadow-white/5' : ''}`}>
      <div className={`w-12 h-12 rounded-xl flex items-center justify-center border flex-shrink-0 ${colors.icon}`}>
        {icon}
      </div>
      <div>
        <p className="text-xs text-slate-500 font-medium uppercase tracking-wider mb-1">{label}</p>
        <p className={`text-3xl font-bold ${colors.value} tabular-nums transition-all duration-300 ${isUpdating ? 'scale-110' : ''}`}>{value}</p>
      </div>
    </div>
  );
}
