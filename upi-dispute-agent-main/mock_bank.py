from datetime import datetime

from flask import Blueprint, jsonify


bank_bp = Blueprint("bank", __name__, url_prefix="/bank")


# Simple in-memory representation of bank-side transactions
BANK_TRANSACTIONS = {
    "TXN001": {"status": "DEDUCTED", "amount": 150.75},
    "TXN002": {"status": "DEDUCTED", "amount": 299.99},
    "TXN003": {"status": "FAILED", "amount": 50.00},
    "TXN004": {"status": "DEDUCTED", "amount": 999.00},
    "TXN005": {"status": "TIMEOUT", "amount": 10.25},
}


@bank_bp.get("/txn/<txn_id>")
def get_txn(txn_id: str):
    record = BANK_TRANSACTIONS.get(txn_id)
    if not record:
        return jsonify({"error": "Transaction not found", "txn_id": txn_id}), 404

    response = {
        "txn_id": txn_id,
        "status": record["status"],
        "amount": record["amount"],
        "bank_ref": f"BANKREF-{txn_id}",
        "timestamp": datetime.utcnow().isoformat(),
    }
    return jsonify(response)


@bank_bp.post("/refund")
def create_refund():
    # For this mock, we ignore request body and always return an initiated refund
    response = {
        "refund_id": f"RFD-{int(datetime.utcnow().timestamp())}",
        "status": "INITIATED",
        "eta": "2 hours",
    }
    return jsonify(response), 201

