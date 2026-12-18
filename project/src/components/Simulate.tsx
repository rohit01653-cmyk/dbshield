import { useState, useRef, useEffect } from 'react';
import { Play, Zap, Shield } from 'lucide-react';

interface SimulateProps {
  onRunSimulation: () => void;
  onTestNormal: () => void;
  onTestInjection: () => void;
  simRunning: boolean;
  simLog: string[];
  simComplete: boolean;
  blocked: number;
  total: number;
}

export function Simulate({ onRunSimulation, onTestNormal, onTestInjection, simRunning, simLog, simComplete, blocked, total }: SimulateProps) {
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [simLog]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-white mb-1">Attack Simulation Lab</h1>
        <p className="text-sm text-slate-500">Test security detection with various query patterns</p>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <button
          onClick={onRunSimulation}
          disabled={simRunning}
          className={`flex items-center justify-center gap-3 py-4 rounded-xl font-bold text-base transition-all duration-150 ${
            simRunning
              ? 'bg-red-900/30 text-red-700 cursor-not-allowed'
              : 'bg-red-600 hover:bg-red-500 text-white shadow-lg shadow-red-500/20 hover:shadow-red-500/40'
          }`}
        >
          <Play className="w-5 h-5" />
          Run Full Simulation
        </button>
        <button
          onClick={onTestNormal}
          disabled={simRunning}
          className={`flex items-center justify-center gap-3 py-4 rounded-xl font-bold text-base transition-all duration-150 ${
            simRunning
              ? 'bg-green-900/30 text-green-700 cursor-not-allowed'
              : 'bg-green-600 hover:bg-green-500 text-white shadow-lg shadow-green-500/20'
          }`}
        >
          <Shield className="w-5 h-5" />
          Test Normal Query
        </button>
        <button
          onClick={onTestInjection}
          disabled={simRunning}
          className={`flex items-center justify-center gap-3 py-4 rounded-xl font-bold text-base transition-all duration-150 ${
            simRunning
              ? 'bg-red-900/30 text-red-700 cursor-not-allowed'
              : 'bg-red-600 hover:bg-red-500 text-white shadow-lg shadow-red-500/20'
          }`}
        >
          <Zap className="w-5 h-5" />
          Test SQL Injection
        </button>
      </div>

      <div className="bg-[#0f172a] border border-[#1e293b] rounded-xl overflow-hidden">
        <div className="bg-slate-950/50 border-b border-[#1e293b] px-4 py-3 flex items-center justify-between">
          <span className="text-xs font-mono text-green-400">console@dbshield:~$</span>
          {simRunning && <span className="text-xs text-amber-400 animate-pulse">processing...</span>}
        </div>
        <div ref={logRef} className="h-[320px] overflow-y-auto p-4 space-y-1 font-mono text-sm">
          {simLog.length === 0 ? (
            <div className="text-slate-600">Ready for simulation...</div>
          ) : (
            simLog.map((line, i) => (
              <div key={i} className={`${line.startsWith('✓') ? 'text-green-400' : line.startsWith('✗') ? 'text-red-400' : 'text-slate-300'}`}>
                {line}
              </div>
            ))
          )}
        </div>
      </div>

      {simComplete && total > 0 && (
        <div className="bg-gradient-to-r from-red-500/10 to-orange-500/10 border border-red-500/30 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-white">Simulation Summary</h2>
            <div className="text-3xl font-bold text-red-400">{blocked}/{total}</div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-4 text-center">
              <div className="text-2xl font-bold text-red-400">{blocked}</div>
              <div className="text-xs text-slate-500 mt-1">Queries Blocked</div>
            </div>
            <div className="bg-green-500/10 border border-green-500/20 rounded-lg p-4 text-center">
              <div className="text-2xl font-bold text-green-400">{total - blocked}</div>
              <div className="text-xs text-slate-500 mt-1">Safe Queries</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
