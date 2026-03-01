import json
import os
import sqlite3
from datetime import datetime

from dotenv import load_dotenv
from flask import Flask, jsonify, request, g
from flask_cors import CORS
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address

import claude_agent
from mock_bank import bank_bp
from mock_merchant import merchant_bp


DB_PATH = os.path.join(os.path.dirname(__file__), "upi_disputes.db")


def create_app() -> Flask:
    load_dotenv()

    app = Flask(__name__)

    # Enable CORS for all routes
    CORS(app)

    # Rate limiter: 20 requests per minute on dispute endpoint
    limiter = Limiter(
        app=app,
        key_func=get_remote_address,
        default_limits=[],
    )

    # Register blueprints
    app.register_blueprint(bank_bp)
    app.register_blueprint(merchant_bp)

    # --- SQLite helpers ---

    def get_db():
        if "db" not in g:
            g.db = sqlite3.connect(DB_PATH)
            g.db.row_factory = sqlite3.Row
        return g.db

    @app.teardown_appcontext
    def close_db(exception=None):
        db = g.pop("db", None)
        if db is not None:
            db.close()

    def init_db():
        conn = sqlite3.connect(DB_PATH)
        cur = conn.cursor()

        # transactions table
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS transactions (
                txn_id TEXT PRIMARY KEY,
                amount REAL NOT NULL,
                status TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """
        )

        # disputes table
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS disputes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                txn_id TEXT NOT NULL,
                amount REAL NOT NULL,
                bank_response TEXT NOT NULL,
                merchant_response TEXT NOT NULL,
                decision TEXT NOT NULL,
                confidence REAL NOT NULL,
                reasoning TEXT NOT NULL,
                action TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """
        )

        # audit_log table
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS audit_log (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                dispute_id INTEGER,
                event_type TEXT NOT NULL,
                details TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """
        )

        # Seed 5 transactions if not already present
        seed_txns = {
            "TXN001": 150.75,
            "TXN002": 299.99,
            "TXN003": 50.00,
            "TXN004": 999.00,
            "TXN005": 10.25,
        }
        now = datetime.utcnow().isoformat()

        for txn_id, amount in seed_txns.items():
            cur.execute(
                "SELECT 1 FROM transactions WHERE txn_id = ?",
                (txn_id,),
            )
            if cur.fetchone() is None:
                # Status here should mirror the mock bank mapping for realism
                if txn_id in ("TXN001", "TXN002", "TXN004"):
                    status = "DEDUCTED"
                elif txn_id == "TXN003":
                    status = "FAILED"
                else:
                    status = "TIMEOUT"
                cur.execute(
                    """
                    INSERT INTO transactions (txn_id, amount, status, created_at)
                    VALUES (?, ?, ?, ?)
                    """,
                    (txn_id, amount, status, now),
                )

        conn.commit()
        conn.close()

    # Initialize database eagerly in an application context (Flask 3.x friendly)
    with app.app_context():
        init_db()

    # --- API routes ---

    @app.route("/api/dispute", methods=["POST"])
    @limiter.limit("20 per minute")
    def create_dispute():
        if not request.is_json:
            return jsonify({"error": "Expected application/json body"}), 400

        data = request.get_json(silent=True) or {}
        txn_id = data.get("txn_id")
        amount = data.get("amount")

        if not txn_id or amount is None:
            return jsonify({"error": "Missing required fields: txn_id, amount"}), 400

        # Call mock bank and merchant APIs internally via Flask test client
        from flask import current_app

        with current_app.test_client() as client:
            bank_resp = client.get(f"/bank/txn/{txn_id}")
            merchant_resp = client.get(f"/merchant/txn/{txn_id}")

        if bank_resp.status_code != 200:
            return jsonify({"error": "Bank transaction not found", "txn_id": txn_id}), 404
        if merchant_resp.status_code != 200:
            return jsonify(
                {"error": "Merchant transaction not found", "txn_id": txn_id}
            ), 404

        bank_data = bank_resp.get_json()
        merchant_data = merchant_resp.get_json()

        # Ask Claude to resolve the dispute
        resolution = claude_agent.resolve_dispute(bank_data, merchant_data)

        db = get_db()
        now = datetime.utcnow().isoformat()

        cur = db.cursor()
        cur.execute(
            """
            INSERT INTO disputes (
                txn_id, amount, bank_response, merchant_response,
                decision, confidence, reasoning, action, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                txn_id,
                float(amount),
                json.dumps(bank_data),
                json.dumps(merchant_data),
                resolution.get("decision", "MANUAL_REVIEW"),
                float(resolution.get("confidence", 0.0)),
                resolution.get("reasoning", "Manual review required."),
                resolution.get("action", "Case routed for manual review."),
                now,
            ),
        )
        dispute_id = cur.lastrowid

        cur.execute(
            """
            INSERT INTO audit_log (dispute_id, event_type, details, created_at)
            VALUES (?, ?, ?, ?)
            """,
            (
                dispute_id,
                "DISPUTE_CREATED",
                json.dumps(
                    {
                        "txn_id": txn_id,
                        "amount": amount,
                        "decision": resolution.get("decision"),
                    }
                ),
                now,
            ),
        )

        db.commit()

        return (
            jsonify(
                {
                    "dispute_id": dispute_id,
                    "txn_id": txn_id,
                    "amount": float(amount),
                    "bank_data": bank_data,
                    "merchant_data": merchant_data,
                    "resolution": resolution,
                    "created_at": now,
                }
            ),
            201,
        )

    @app.route("/api/disputes", methods=["GET"])
    def list_disputes():
        db = get_db()
        cur = db.cursor()
        cur.execute(
            """
            SELECT
                id,
                txn_id,
                amount,
                bank_response,
                merchant_response,
                decision,
                confidence,
                reasoning,
                action,
                created_at
            FROM disputes
            ORDER BY created_at DESC
            """
        )

        rows = cur.fetchall()
        disputes = []
        for row in rows:
            disputes.append(
                {
                    "id": row["id"],
                    "txn_id": row["txn_id"],
                    "amount": row["amount"],
                    "bank_data": json.loads(row["bank_response"]),
                    "merchant_data": json.loads(row["merchant_response"]),
                    "resolution": {
                        "decision": row["decision"],
                        "confidence": row["confidence"],
                        "reasoning": row["reasoning"],
                        "action": row["action"],
                    },
                    "created_at": row["created_at"],
                }
            )

        return jsonify(disputes)

    return app


if __name__ == "__main__":
    app = create_app()
    app.run(host="0.0.0.0", port=5000, debug=True)

