from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
import socketio
import asyncpg
import asyncio
import json
import sys
import os

# Fix module path so 'proxy' and 'ml' are found from project root
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

# Database pool
db_pool = None

async def get_db():
    global db_pool
    if not db_pool:
        db_pool = await asyncpg.create_pool(
            host='localhost', port=5432,
            user='postgres', password='postgres',
            database='dbshield'
        )
    return db_pool

async def emit_to_dashboard(result):
    await sio.emit('new_alert', result)
    stats = await fetch_stats()
    await sio.emit('stats_update', stats)

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    await get_db()
    import proxy
    proxy.set_alert_callback(emit_to_dashboard)
    asyncio.create_task(proxy.run_proxy())
    print("✅ DBShield started!")
    yield
    # Shutdown
    global db_pool
    if db_pool:
        await db_pool.close()

# Create app with lifespan
app = FastAPI(title="DBShield API", lifespan=lifespan)

app.add_middleware(CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"]
)

# Socket.io
sio = socketio.AsyncServer(async_mode='asgi', cors_allowed_origins='*')
combined_app = socketio.ASGIApp(sio, app)

# ---- API Routes ----

@app.get("/api/alerts")
async def get_alerts():
    pool = await get_db()
    async with pool.acquire() as conn:
        rows = await conn.fetch(
            "SELECT * FROM security_alerts ORDER BY timestamp DESC LIMIT 50"
        )
        return [dict(r) for r in rows]

@app.get("/api/stats")
async def get_stats():
    return await fetch_stats()

async def fetch_stats():
    pool = await get_db()
    async with pool.acquire() as conn:
        total = await conn.fetchval("SELECT COUNT(*) FROM security_alerts") or 0
        blocked = await conn.fetchval("SELECT COUNT(*) FROM security_alerts WHERE blocked=true") or 0
        high = await conn.fetchval("SELECT COUNT(*) FROM security_alerts WHERE risk_level IN ('high','critical')") or 0

        dist_rows = await conn.fetch(
            "SELECT risk_level, COUNT(*) as cnt FROM security_alerts GROUP BY risk_level"
        )
        distribution = {r['risk_level']: r['cnt'] for r in dist_rows}

        return {
            'total_queries': total,
            'blocked_attacks': blocked,
            'high_risk': high,
            'safe_queries': total - high,
            'risk_distribution': distribution
        }

@app.post("/api/simulate")
async def run_simulation():
    from ml.analyzer import analyze

    demo_queries = [
        ("alice", "SELECT balance FROM accounts WHERE user_id = 1"),
        ("alice", "SELECT * FROM transactions WHERE from_account = 1 LIMIT 10"),
        ("attacker", "' OR 1=1 --"),
        ("attacker", "SELECT * FROM users UNION SELECT username,password,3,4 FROM users--"),
        ("attacker", "'; DROP TABLE users; --"),
        ("bob", "SELECT COUNT(*) FROM transactions"),
        ("attacker", "1; EXEC xp_cmdshell('whoami')--"),
        ("charlie", "SELECT balance FROM accounts WHERE user_id = 42"),
    ]

    results = []
    for username, query in demo_queries:
        result = analyze(query, username)

        pool = await get_db()
        async with pool.acquire() as conn:
            await conn.execute('''
                INSERT INTO security_alerts
                (query, username, injection_score, anomaly_score,
                 behavior_score, final_score, risk_level, blocked, reasons)
                VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
            ''', result['query'], result['username'],
                result['injection_score'], result['anomaly_score'],
                result['behavior_score'], result['final_score'],
                result['risk_level'], result['blocked'],
                json.dumps(result['reasons']))

        await sio.emit('new_alert', result)
        await asyncio.sleep(0.8)
        results.append(result)

    return {
        'total': len(results),
        'blocked': sum(1 for r in results if r['blocked']),
        'results': results
    }
from pydantic import BaseModel

class QueryRequest(BaseModel):
    query: str
    username: str = "user"

@app.post("/api/analyze")
async def analyze_query(req: QueryRequest):
    from ml.analyzer import analyze
    result = analyze(req.query, req.username)
    
    pool = await get_db()
    async with pool.acquire() as conn:
        await conn.execute('''
            INSERT INTO security_alerts
            (query, username, injection_score, anomaly_score,
             behavior_score, final_score, risk_level, blocked, reasons)
            VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
        ''', result['query'], result['username'],
            result['injection_score'], result['anomaly_score'],
            result['behavior_score'], result['final_score'],
            result['risk_level'], result['blocked'],
            json.dumps(result['reasons']))
    
    await sio.emit('new_alert', result)
    return result
if __name__ == '__main__':
    import uvicorn
    uvicorn.run(combined_app, host='0.0.0.0', port=8001)  # changed 8000 → 8001