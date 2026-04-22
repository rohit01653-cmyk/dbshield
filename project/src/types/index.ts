export interface Alert {
  id: string;
  query: string;
  username: string;
  injection_score: number;
  anomaly_score: number;
  behavior_score: number;
  risk: 'critical' | 'high' | 'medium' | 'low';
  reasons: string[];
  timestamp: string;
}

export interface Stats {
  totalQueries: number;
  blockedAttacks: number;
  highRisk: number;
  safeQueries: number;
}

export interface HistoryPoint {
  timestamp: Date;
  id: string;
  injection_score: number;
  anomaly_score: number;
  behavior_score: number;
}

export type Page = 'dashboard' | 'monitor' | 'simulate';
