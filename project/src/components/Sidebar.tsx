import { Shield, LayoutDashboard, Activity, Zap } from 'lucide-react';
import type { Page } from '../types';

interface SidebarProps {
  currentPage: Page;
  onNavigate: (page: Page) => void;
  connected: boolean;
}

const navItems = [
  { page: 'dashboard' as const, label: 'Dashboard', icon: LayoutDashboard },
  { page: 'monitor' as const, label: 'Live Monitor', icon: Activity },
  { page: 'simulate' as const, label: 'Simulate', icon: Zap },
];

export function Sidebar({ currentPage, onNavigate, connected }: SidebarProps) {
  return (
    <aside className="fixed left-0 top-0 h-screen w-[220px] flex flex-col border-r border-[#1e293b] bg-[#0a0f1e]">
      <div className="flex items-center gap-3 px-5 py-6 border-b border-[#1e293b]">
        <div className="flex items-center justify-center w-9 h-9 rounded-lg bg-blue-500/20 border border-blue-500/30">
          <Shield className="w-5 h-5 text-blue-400" />
        </div>
        <span className="text-sm font-bold text-white tracking-wide">DBShield</span>
      </div>

      <nav className="flex-1 px-3 py-5 space-y-2">
        {navItems.map(({ page, label, icon: Icon }) => (
          <button
            key={page}
            onClick={() => onNavigate(page)}
            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-150 ${
              currentPage === page
                ? 'bg-blue-500/15 text-blue-400 border border-blue-500/20'
                : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
            }`}
          >
            <Icon className="w-4 h-4 flex-shrink-0" />
            {label}
          </button>
        ))}
      </nav>

      <div className="px-5 py-4 border-t border-[#1e293b]">
        <div className="flex items-center gap-2.5">
          <div className={`w-2 h-2 rounded-full flex-shrink-0 ${connected ? 'bg-green-400 shadow-[0_0_8px_#22c55e] animate-pulse' : 'bg-red-400'}`} />
          <span className={`text-xs font-medium ${connected ? 'text-green-400' : 'text-red-400'}`}>
            {connected ? 'Connected' : 'Disconnected'}
          </span>
        </div>
      </div>
    </aside>
  );
}
