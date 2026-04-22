# ml/behavior_monitor.py
# This tracks each user's normal behavior
# and scores how suspicious their current query is

from collections import defaultdict
from datetime import datetime
import re

class BehaviorMonitor:
    
    def __init__(self):
        # Store each user's history
        # defaultdict means: if user doesn't exist, create empty profile
        self.profiles = {}
    
    def _get_profile(self, username):
        """Get or create a user's profile"""
        if username not in self.profiles:
            self.profiles[username] = {
                'total_queries': 0,
                'query_history': [],          # list of (time, query)
                'active_hours': defaultdict(int),   # hour → count
                'tables_used': defaultdict(int),    # table → count
                'query_types': defaultdict(int),    # SELECT/UPDATE etc → count
                'avg_length': 0,
            }
        return self.profiles[username]
    
    def record(self, username, query, timestamp=None):
        """
        Call this for EVERY query that passes through.
        Builds up the user's behavioral profile over time.
        """
        ts = timestamp or datetime.now()
        p = self._get_profile(username)
        
        # Update stats
        p['total_queries'] += 1
        p['query_history'].append((ts, query))
        p['active_hours'][ts.hour] += 1
        
        # What type of query is it? (SELECT, UPDATE, etc)
        first_word = query.strip().split()[0].upper() if query.strip() else 'UNKNOWN'
        p['query_types'][first_word] += 1
        
        # Which tables does this user normally access?
        tables = re.findall(r'(?:FROM|JOIN|INTO|UPDATE)\s+(\w+)',
                           query, re.IGNORECASE)
        for table in tables:
            p['tables_used'][table.lower()] += 1
        
        # Running average length
        n = p['total_queries']
        p['avg_length'] = (p['avg_length'] * (n-1) + len(query)) / n
        
        # Keep only last 500 queries to save memory
        if len(p['query_history']) > 500:
            p['query_history'] = p['query_history'][-500:]
    
    def score(self, username, query, timestamp=None):
        """
        Returns (score 0-1, list of reasons)
        Higher score = more suspicious behavior
        """
        ts = timestamp or datetime.now()
        p = self._get_profile(username)
        
        # Not enough history to judge yet
        if p['total_queries'] < 15:
            return 0.1, ["Not enough history to evaluate user"]
        
        suspicion = 0.0
        reasons = []
        
        # --- Check 1: Is this an unusual hour for this user? ---
        # Find their top 5 most active hours
        top_hours = sorted(p['active_hours'],
                          key=p['active_hours'].get,
                          reverse=True)[:5]
        
        if ts.hour not in top_hours:
            suspicion += 0.20
            reasons.append(f"Unusual login hour: {ts.hour}:00")
        
        # --- Check 2: Is this user accessing unusual tables? ---
        tables_in_query = set(re.findall(
            r'(?:FROM|JOIN|INTO|UPDATE)\s+(\w+)',
            query, re.IGNORECASE
        ))
        known_tables = set(p['tables_used'].keys())
        new_tables = tables_in_query - known_tables
        
        if new_tables:
            suspicion += 0.25
            reasons.append(f"Accessing new tables: {new_tables}")
        
        # --- Check 3: Unusual query type? ---
        qtype = query.strip().split()[0].upper() if query.strip() else 'UNKNOWN'
        top_types = sorted(p['query_types'],
                          key=p['query_types'].get,
                          reverse=True)[:3]
        
        if qtype not in top_types:
            suspicion += 0.15
            reasons.append(f"Unusual query type: {qtype}")
        
        # --- Check 4: Too many queries too fast? ---
        recent = [(t, q) for t, q in p['query_history']
                 if (ts - t).total_seconds() < 60]
        
        if len(recent) > 30:
            suspicion += 0.25
            reasons.append(f"Query burst: {len(recent)} queries in 60 seconds")
        
        # --- Check 5: Unusually long query? ---
        if len(query) > p['avg_length'] * 3 and p['avg_length'] > 0:
            suspicion += 0.15
            reasons.append(f"Query unusually long ({len(query)} chars, avg {p['avg_length']:.0f})")
        
        # Cap at 1.0
        return min(suspicion, 1.0), reasons

# Create one global instance used everywhere
behavior_monitor = BehaviorMonitor()