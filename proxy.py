# proxy.py
import asyncio
import struct
import json
import logging
import socket
import numpy as np
import re
from datetime import datetime
from sklearn.base import BaseEstimator, TransformerMixin
from ml.analyzer import analyze
from ml.behavior_monitor import behavior_monitor

# ---- Logging ----
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s [%(levelname)s] %(message)s'
)
logger = logging.getLogger('DBShield-Proxy')

# ---- Configuration ----
PROXY_PORT = 5433
PG_HOST = 'localhost'
PG_PORT = 5432
PG_DATABASE = 'dbshield'
PG_USER = 'postgres'
PG_PASSWORD = 'postgres'

# Alert callback - set by api/server.py
alert_callback = None

def set_alert_callback(fn):
    global alert_callback
    alert_callback = fn

# ---- Feature Extractor (needed to load the model) ----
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


# ---- Helper Functions ----
def extract_query(data):
    """Extract SQL text from PostgreSQL wire protocol packet"""
    if not data or len(data) < 5:
        return None
    msg_type = chr(data[0])
    if msg_type == 'Q':
        try:
            query = data[5:].rstrip(b'\x00').decode('utf-8', errors='ignore').strip()
            return query if query else None
        except Exception:
            return None
    return None

def build_error_packet(message):
    """Build PostgreSQL error response packet to send back to client"""
    error_body = (
        b'S' + b'ERROR\x00' +
        b'C' + b'42501\x00' +
        b'M' + message.encode('utf-8') + b'\x00' +
        b'\x00'
    )
    length = len(error_body) + 4
    packet = struct.pack('!cI', b'E', length) + error_body
    ready = struct.pack('!cIc', b'Z', 5, b'I')
    return packet + ready

async def save_to_database(result):
    """Save alert to PostgreSQL security_alerts table"""
    import asyncpg
    try:
        conn = await asyncpg.connect(
            host=PG_HOST, port=PG_PORT,
            user=PG_USER, password=PG_PASSWORD,
            database=PG_DATABASE
        )
        await conn.execute('''
            INSERT INTO security_alerts
            (query, username, injection_score, anomaly_score,
             behavior_score, final_score, risk_level, blocked, reasons)
            VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
        ''',
            result['query'], result['username'],
            result['injection_score'], result['anomaly_score'],
            result['behavior_score'], result['final_score'],
            result['risk_level'], result['blocked'],
            json.dumps(result['reasons'])
        )
        await conn.close()
    except Exception as e:
        logger.error(f"Failed to save alert: {e}")

# ---- Main Connection Handler ----
async def handle_connection(client_reader, client_writer):
    client_address = client_writer.get_extra_info('peername')
    logger.info(f"New connection from {client_address}")

    pg_reader = pg_writer = None
    username = 'unknown'

    try:
        # Connect to real PostgreSQL
        pg_reader, pg_writer = await asyncio.open_connection(PG_HOST, PG_PORT)

        # Set TCP keepalive so connection stays alive
        sock = pg_writer.get_extra_info('socket')
        if sock:
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_KEEPALIVE, 1)

        # Read startup packet from client
        startup_data = await client_reader.read(4096)
        logger.info(f"Startup bytes: {startup_data[:20].hex()}")

        # Handle SSL negotiation - client may ask for SSL first
        if len(startup_data) == 8 and startup_data[4:8] == b'\x04\xd2\x16\x2f':
            client_writer.write(b'N')  # Tell client: no SSL
            await client_writer.drain()
            startup_data = await client_reader.read(4096)
            logger.info(f"Post-SSL startup bytes: {startup_data[:20].hex()}")

        # Extract username from startup packet
        try:
            payload = startup_data[8:]
            parts = payload.split(b'\x00')
            for i, part in enumerate(parts):
                if part == b'user' and i + 1 < len(parts):
                    username = parts[i+1].decode('utf-8', errors='ignore')
                    break
        except Exception:
            pass

        logger.info(f"User connecting: {username}")

        # Forward startup to PostgreSQL
        pg_writer.write(startup_data)
        await pg_writer.drain()

   # Handle authentication exchange
        while True:
            pg_data = await pg_reader.read(4096)
            if not pg_data:
                return

            client_writer.write(pg_data)
            await client_writer.drain()

            logger.info(f"Auth packet type: {pg_data[0:1]} hex: {pg_data[:10].hex()}")

            # Check if ReadyForQuery is anywhere in this chunk
            if b'Z' in pg_data:
                break
            if pg_data[0:1] == b'E':
                return

            if pg_data[0:1] == b'R':
                auth_type = struct.unpack('!I', pg_data[5:9])[0] if len(pg_data) >= 9 else 0
                logger.info(f"Auth type code: {auth_type}")
                if auth_type not in (0, 12):
                    try:
                        auth_response = await asyncio.wait_for(
                            client_reader.read(4096), timeout=5.0
                        )
                        if auth_response:
                            pg_writer.write(auth_response)
                            await pg_writer.drain()
                    except asyncio.TimeoutError:
                        pass

        logger.info(f"Auth complete for: {username}")

        # ---- Main query loop ----
        while True:
            # Read query from client
            try:
                client_data = await asyncio.wait_for(
                    client_reader.read(65536),
                    timeout=300.0
                )
            except asyncio.TimeoutError:
                logger.info(f"Session timeout for {username}")
                break
            except ConnectionResetError:
                logger.info(f"Client {username} disconnected normally")
                break

            if not client_data:
                break

            # Try to extract SQL from packet
            query = extract_query(client_data)

            if query:
                logger.info(f"Query [{username}]: {query[:80]}")

                # Run ML analysis
                result = analyze(query, username)

                # Save to DB asynchronously
                asyncio.create_task(save_to_database(result))

                # Emit to dashboard asynchronously
                if alert_callback:
                    asyncio.create_task(alert_callback(result))

                # Block if critical
                if result['blocked']:
                    logger.warning(f"BLOCKED [{username}]: {query[:60]}")
                    reason = result['reasons'][0] if result['reasons'] else 'Threat detected'
                    error_msg = f"DBShield: Query blocked. Risk={result['final_score']:.0%}. {reason}"
                    try:
                        client_writer.write(build_error_packet(error_msg))
                        await client_writer.drain()
                    except Exception:
                        break
                    continue  # don't forward to PostgreSQL

            # Forward safe query to PostgreSQL
            try:
                pg_writer.write(client_data)
                await pg_writer.drain()
            except Exception:
                break

            # Get full response from PostgreSQL (read until ReadyForQuery 'Z')
            try:
                while True:
                    pg_response = await asyncio.wait_for(
                        pg_reader.read(65536),
                        timeout=30.0
                    )
                    if not pg_response:
                        break
                    client_writer.write(pg_response)
                    await client_writer.drain()
                    if b'Z' in pg_response[-6:]:  # ReadyForQuery = response complete
                        break
            except asyncio.TimeoutError:
                logger.info(f"PostgreSQL response timeout for {username}")
                break

    except ConnectionResetError:
        logger.info(f"Client disconnected: {username}")
    except asyncio.IncompleteReadError:
        logger.info(f"Client closed connection: {username}")
    except Exception as e:
        if 'WinError 64' in str(e) or 'WinError 10054' in str(e):
            logger.info(f"Client {username} closed connection (Windows reset)")
        else:
            logger.error(f"Unexpected error for {username}: {e}")

    finally:
        if pg_writer:
            try:
                pg_writer.close()
                await pg_writer.wait_closed()
            except Exception:
                pass
        try:
            client_writer.close()
            await client_writer.wait_closed()
        except Exception:
            pass
        logger.info(f"Connection closed for {username}")

# ---- Start Proxy ----
async def run_proxy():
    server = await asyncio.start_server(
        handle_connection, '0.0.0.0', PROXY_PORT
    )
    logger.info(f"DBShield proxy started on port {PROXY_PORT}")
    logger.info(f"Forwarding to PostgreSQL on port {PG_PORT}")
    logger.info("Waiting for connections...")
    async with server:
        await server.serve_forever()

if __name__ == '__main__':
    asyncio.run(run_proxy())