import json
import os
from typing import Any, Dict

from dotenv import load_dotenv

try:
    from groq import Groq
except ImportError:  # pragma: no cover - handled gracefully at runtime
    Groq = None


SYSTEM_PROMPT = (
    "You are a UPI dispute resolution AI. You must respond with ONLY \n"
    "a valid JSON object, no markdown, no backticks, no explanation. \n"
    "Just raw JSON with exactly these 4 keys:\n"
    "{\n"
    '  "decision": "AUTO_REFUND or MANUAL_REVIEW or FRAUD_FLAG or ALREADY_SETTLED",\n'
    '  "confidence": 0.95,\n'
    '  "reasoning": "one sentence explanation",\n'
    '  "action": "what was done"\n'
    "}"
)


def _default_fallback(reason: str) -> Dict[str, Any]:
    return {
        "decision": "MANUAL_REVIEW",
        "confidence": 0.0,
        "reasoning": "We could not automatically classify this case, so it was sent for manual review.",
        "action": f"Case queued for manual review. Details: {reason}",
    }


def resolve_dispute(bank_data: Dict[str, Any], merchant_data: Dict[str, Any]) -> Dict[str, Any]:
    """
    Call Groq (llama-3.3-70b-versatile) to resolve a UPI dispute based on bank and
    merchant transaction states.
    """
    load_dotenv()

    api_key = os.getenv("GROQ_API_KEY")
    if not api_key:
        return _default_fallback("Missing GROQ_API_KEY.")

    if Groq is None:
        return _default_fallback("groq Python SDK is not installed.")

    client = Groq(api_key=api_key)

    user_prompt = (
        "Bank data:\n"
        f"{json.dumps(bank_data, indent=2)}\n\n"
        "Merchant data:\n"
        f"{json.dumps(merchant_data, indent=2)}\n\n"
        "Return the JSON now."
    )

    try:
        completion = client.chat.completions.create(
            model="llama-3.3-70b-versatile",
            messages=[
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": user_prompt},
            ],
            temperature=0.0,
            max_tokens=256,
        )
    except Exception as exc:  # pragma: no cover - network/API failure path
        return _default_fallback(f"Error calling Groq API: {exc}")

    # Extract text content from Groq response
    raw_text = ""
    try:
        raw_text = completion.choices[0].message.content or ""
    except Exception:
        raw_text = ""

    if not raw_text:
        return _default_fallback("Groq response contained no text content.")

    # Cleanup required for strict JSON parsing:
    # - Strip any backticks
    # - Strip "json" prefix
    # - Strip whitespace
    raw_text = raw_text.replace("```", "").replace("`", "").strip()
    if raw_text.lower().startswith("json"):
        raw_text = raw_text[3:].strip()

    try:
        parsed = json.loads(raw_text)
    except json.JSONDecodeError:
        return _default_fallback("Groq response was not valid JSON.")

    # Basic validation and normalization
    decision = parsed.get("decision", "MANUAL_REVIEW")
    confidence = parsed.get("confidence", 0.0)
    reasoning = parsed.get(
        "reasoning",
        "We could not automatically classify this case, so it was sent for manual review.",
    )
    action = parsed.get(
        "action",
        "Case routed for manual review by the support team.",
    )

    try:
        confidence = float(confidence)
    except (TypeError, ValueError):
        confidence = 0.0

    return {
        "decision": decision,
        "confidence": confidence,
        "reasoning": reasoning,
        "action": action,
    }

