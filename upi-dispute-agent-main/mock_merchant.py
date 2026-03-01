from flask import Blueprint, jsonify


merchant_bp = Blueprint("merchant", __name__, url_prefix="/merchant")


MERCHANT_TRANSACTIONS = {
    "TXN001": {"status": "NOT_RECEIVED", "reason": "Merchant never got the credit"},
    "TXN002": {"status": "CREDITED", "reason": "Payment successfully credited"},
    "TXN003": {"status": "PENDING", "reason": "Awaiting confirmation from gateway"},
    "TXN004": {
        "status": "MULTIPLE_ATTEMPTS",
        "reason": "Customer tried multiple times, partial success suspected",
    },
    "TXN005": {"status": "NOT_RECEIVED", "reason": "No matching order for this UPI ID"},
}


@merchant_bp.get("/txn/<txn_id>")
def get_txn(txn_id: str):
    record = MERCHANT_TRANSACTIONS.get(txn_id)
    if not record:
        return jsonify({"error": "Transaction not found", "txn_id": txn_id}), 404

    response = {
        "txn_id": txn_id,
        "status": record["status"],
        "merchant_ref": f"MER-{txn_id}",
        "reason": record["reason"],
    }
    return jsonify(response)

