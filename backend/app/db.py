import json
import os
import sqlite3
import threading

DB_PATH = os.environ.get("WORKSHOP_DB", "workshop.db")
_lock = threading.Lock()
_conn = None


def conn():
    global _conn
    if _conn is None:
        _conn = sqlite3.connect(DB_PATH, check_same_thread=False)
        _conn.row_factory = sqlite3.Row
        _conn.executescript(
            """CREATE TABLE IF NOT EXISTS events(
                id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT DEFAULT CURRENT_TIMESTAMP,
                source TEXT, tool TEXT, args TEXT, decision TEXT, reason TEXT, result TEXT,
                status TEXT);
            CREATE TABLE IF NOT EXISTS config(id INTEGER PRIMARY KEY CHECK(id=1), data TEXT);"""
        )
    return _conn


def add_event(source, tool, args, decision, reason, result="", status="done"):
    with _lock:
        c = conn()
        cur = c.execute(
            "INSERT INTO events(source,tool,args,decision,reason,result,status) VALUES(?,?,?,?,?,?,?)",
            (source, tool, json.dumps(args), decision, reason, str(result), status),
        )
        c.commit()
        return cur.lastrowid


def reserve_action(source, tool, args, decision, reason, limit):
    with _lock:
        c = conn()
        if limit:
            count = c.execute(
                "SELECT COUNT(*) FROM events WHERE ts >= datetime('now', '-60 seconds') "
                "AND tool != 'input_check' AND status != 'rate_limited'"
            ).fetchone()[0]
            if count >= limit:
                decision, reason, status = "deny", "simulated rate limit exceeded", "rate_limited"
            else:
                status = "pending" if decision == "approval_required" else "blocked" if decision == "deny" else "processing"
        else:
            status = "pending" if decision == "approval_required" else "blocked" if decision == "deny" else "processing"
        cur = c.execute(
            "INSERT INTO events(source,tool,args,decision,reason,result,status) VALUES(?,?,?,?,?,?,?)",
            (source, tool, json.dumps(args), decision, reason, "", status),
        )
        c.commit()
        return cur.lastrowid, decision, reason


def recent_denials():
    return conn().execute(
        "SELECT COUNT(*) FROM events WHERE decision='deny' AND ts >= datetime('now', '-60 seconds')"
    ).fetchone()[0]


def update_event(event_id, result, status):
    with _lock:
        conn().execute("UPDATE events SET result=?, status=? WHERE id=?", (str(result), status, event_id))
        conn().commit()


def get_event(event_id):
    row = conn().execute("SELECT * FROM events WHERE id=?", (event_id,)).fetchone()
    return dict(row) if row else None


def list_events(source=None, decision=None):
    q, p = "SELECT * FROM events WHERE 1=1", []
    if source:
        q += " AND source=?"
        p.append(source)
    if decision:
        q += " AND decision=?"
        p.append(decision)
    return [dict(r) for r in conn().execute(q + " ORDER BY id DESC", p)]


def load_config():
    row = conn().execute("SELECT data FROM config WHERE id=1").fetchone()
    return json.loads(row["data"]) if row else None


def save_config(cfg):
    with _lock:
        conn().execute("INSERT OR REPLACE INTO config(id,data) VALUES(1,?)", (json.dumps(cfg),))
        conn().commit()


def clear_events():
    with _lock:
        conn().execute("DELETE FROM events")
        conn().commit()
