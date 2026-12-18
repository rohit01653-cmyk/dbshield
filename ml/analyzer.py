# ml/analyzer.py
import pickle
import numpy as np
import os
import re
from datetime import datetime
from sklearn.base import BaseEstimator, TransformerMixin
import logging
logger = logging.getLogger('DBShield-Proxy')

class ManualFeatureExtractor(BaseEstimator, TransformerMixin):
    def fit(self, X, y=None):
        return self

    def transform(self, X):
        return np.array([self._extract(q) for q in X])

    def _extract(self, query):
        q = query.lower()
        return [
            len(query),
            len(query.split()),
            int('union' in q),
            int('or 1=1' in q or "or '1'='1'" in q),
            int('--' in query or '/*' in query),
            int('sleep(' in q or 'waitfor' in q),
            int('drop' in q and 'table' in q),
            int('information_schema' in q),
            query.count(';'),
            query.count("'"),
            len(re.findall(r'[^a-zA-Z0-9\s,.*]', query)) / max(len(query), 1),
            q.count('select'),
            q.count('(select'),
        ]

print("Loading ML models...")
BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

try:
    injection_model = pickle.load(
        open(os.path.join(BASE, 'models/injection_model.pkl'), 'rb'))
    print("✓ Injection model loaded")
except Exception as e:
    print(f"✗ Injection model failed: {e}")
    injection_model = None

try:
    anomaly_data = pickle.load(
        open(os.path.join(BASE, 'models/anomaly_model.pkl'), 'rb'))
    anomaly_model = anomaly_data['model']
    anomaly_scaler = anomaly_data['scaler']
    print("✓ Anomaly model loaded")
except Exception as e:
    print(f"✗ Anomaly model failed: {e}")
    anomaly_model = None
    anomaly_scaler = None

from ml.behavior_monitor import behavior_monitor

def vectorize_for_anomaly(query):
    q = query.upper()
    return [
        len(query), query.count(';'), query.count('('),
        query.count("'"), q.count('SELECT'), q.count('JOIN'),
        q.count('WHERE'), q.count('UNION'), q.count('FROM'),
        q.count('INSERT'), q.count('UPDATE'), q.count('DELETE'),
        len(query.split()), query.count('*'),
        sum(c.isdigit() for c in query) / max(len(query), 1),
        sum(not c.isalnum() and c != ' ' for c in query) / max(len(query), 1),
    ]

def analyze(query, username):
    timestamp = datetime.now()

    if injection_model is None:
        injection_score = 0.0
    else:
        injection_score = float(injection_model.predict_proba([query])[0][1])

    q_lower = query.lower()
    if any([
        "or '1'='1'" in q_lower,
        'or 1=1' in q_lower,
        "' or '" in q_lower,
        'union select' in q_lower,
        "'; drop" in q_lower,
        "'; insert" in q_lower,
        '--' in query and ("'" in query or 'or' in q_lower),
    ]):
        injection_score = max(injection_score, 0.95)

    if anomaly_model is None or anomaly_scaler is None:
        anomaly_score = 0.0
    else:
        vec = np.array([vectorize_for_anomaly(query)])
        scaled = anomaly_scaler.transform(vec)
        raw = float(anomaly_model.decision_function(scaled)[0])
        anomaly_score = float(np.clip(1 - (raw + 0.5), 0, 1))

    behavior_score, behavior_reasons = behavior_monitor.score(username, query, timestamp)
    behavior_monitor.record(username, query, timestamp)

    final_score = injection_score * 0.60 + anomaly_score * 0.25 + behavior_score * 0.15
    logger.info(f"Scores inj={injection_score:.2f} anom={anomaly_score:.2f} beh={behavior_score:.2f} final={final_score:.2f}")

    if final_score >= 0.65:
        risk_level = 'critical'
    elif final_score >= 0.60:
        risk_level = 'high'
    elif final_score >= 0.35:
        risk_level = 'medium'
    else:
        risk_level = 'low'

    reasons = []
    if injection_score > 0.60:
        reasons.append(f"Injection model: {injection_score:.0%} confidence")
    if anomaly_score > 0.60:
        reasons.append("Query structure is anomalous")
    reasons.extend(behavior_reasons)

    return {
        'query':           query,
        'username':        username,
        'timestamp':       timestamp.isoformat(),
        'injection_score': round(injection_score, 3),
        'anomaly_score':   round(anomaly_score, 3),
        'behavior_score':  round(behavior_score, 3),
        'final_score':     round(final_score, 3),
        'risk_level':      risk_level,
        'blocked':         risk_level == 'critical',
        'reasons':         reasons,
    }