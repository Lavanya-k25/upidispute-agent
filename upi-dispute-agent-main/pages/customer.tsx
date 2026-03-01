import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

type DecisionType = "AUTO_REFUND" | "MANUAL_REVIEW" | "FRAUD_FLAG" | "ALREADY_SETTLED";

interface Resolution {
  decision: DecisionType;
  confidence: number;
  reasoning: string;
  action: string;
}

interface DisputeResponse {
  dispute_id: number;
  txn_id: string;
  amount: number;
  resolution: Resolution;
  created_at: string;
}

const TXN_AMOUNTS: Record<string, number> = {
  TXN001: 150.75,
  TXN002: 299.99,
  TXN003: 50.0,
  TXN004: 999.0,
  TXN005: 10.25,
};

export default function CustomerPage() {
  const [txnId, setTxnId] = useState<string>("TXN001");
  const [amount, setAmount] = useState<number>(TXN_AMOUNTS["TXN001"]);
  const [upiId, setUpiId] = useState<string>("");
  const [reason, setReason] = useState<string>("Payment failed");
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DisputeResponse | null>(null);

  useEffect(() => {
    setAmount(TXN_AMOUNTS[txnId]);
  }, [txnId]);

  const confidencePercentage = useMemo(() => {
    if (!result) return null;
    return `${Math.round(result.resolution.confidence * 100)}%`;
  }, [result]);

  const estimatedResolutionTime = useMemo(() => {
    if (!result) return "";
    switch (result.resolution.decision) {
      case "AUTO_REFUND":
        return "Estimated resolution: within 2 hours.";
      case "MANUAL_REVIEW":
        return "Estimated resolution: 1–3 business days.";
      case "FRAUD_FLAG":
        return "Estimated resolution: up to 7 business days (fraud investigation).";
      case "ALREADY_SETTLED":
        return "This transaction is already settled; no further action required.";
      default:
        return "";
    }
  }, [result]);

  const badgeClasses = useMemo(() => {
    if (!result) return "bg-slate-700 text-slate-50";
    switch (result.resolution.decision) {
      case "AUTO_REFUND":
        return "bg-emerald-500 text-emerald-950";
      case "MANUAL_REVIEW":
        return "bg-amber-400 text-amber-950";
      case "FRAUD_FLAG":
        return "bg-rose-500 text-rose-50";
      case "ALREADY_SETTLED":
        return "bg-slate-500 text-slate-50";
      default:
        return "bg-slate-700 text-slate-50";
    }
  }, [result]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const response = await fetch("http://127.0.0.1:5000/api/dispute", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          txn_id: txnId,
          amount,
          customer_upi: upiId,
          reason,
        }),
      });

      if (!response.ok) {
        const text = await response.text();
        throw new Error(text || `Request failed with status ${response.status}`);
      }

      const data = (await response.json()) as DisputeResponse;
      setResult(data);
    } catch (err: any) {
      setError(err.message || "Something went wrong while filing the dispute.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <header className="border-b border-slate-800 bg-slate-950/80 backdrop-blur">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between">
          <h1 className="text-xl font-semibold text-teal-300">Customer Dispute Portal</h1>
          <nav className="flex gap-4 text-sm">
            <Link href="/" className="text-slate-300 hover:text-teal-300">
              Main Dashboard
            </Link>
            <Link href="/customer" className="text-teal-300 font-medium">
              Customer
            </Link>
            <Link href="/bank" className="text-slate-300 hover:text-teal-300">
              Bank
            </Link>
            <Link href="/merchant" className="text-slate-300 hover:text-teal-300">
              Merchant
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1 max-w-6xl mx-auto px-4 py-8 grid gap-8 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <section className="bg-slate-900/70 border border-slate-800 rounded-2xl p-6 shadow-lg shadow-teal-500/10">
          <h2 className="text-lg font-semibold mb-1 text-teal-300">File a Dispute</h2>
          <p className="text-sm text-slate-400 mb-6">
            Raise an instant dispute for your UPI transaction. Our AI agent will analyze the
            bank and merchant records and guide the resolution.
          </p>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-1.5">
              <label className="block text-sm text-slate-300">UPI Transaction ID</label>
              <select
                value={txnId}
                onChange={(e) => setTxnId(e.target.value)}
                className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400 focus:border-teal-400"
              >
                {Object.keys(TXN_AMOUNTS).map((id) => (
                  <option key={id} value={id}>
                    {id}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm text-slate-300">
                Amount (₹)&nbsp;
                <span className="text-xs text-slate-500">(auto-filled from transaction)</span>
              </label>
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value) || 0)}
                className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400 focus:border-teal-400"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm text-slate-300">Your UPI ID</label>
              <input
                type="text"
                placeholder="e.g. varsh@upi"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400 focus:border-teal-400"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm text-slate-300">Reason</label>
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400 focus:border-teal-400"
              >
                <option>Payment failed</option>
                <option>Amount deducted no service</option>
                <option>Double charge</option>
              </select>
            </div>

            {error && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-950/60 px-3 py-2 text-xs text-rose-200">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center justify-center rounded-lg bg-teal-500 px-4 py-2.5 text-sm font-medium text-slate-950 shadow-md shadow-teal-500/30 hover:bg-teal-400 disabled:opacity-70 disabled:cursor-not-allowed transition-colors"
            >
              {loading ? "Submitting..." : "File Dispute"}
            </button>
          </form>

          {loading && (
            <div className="mt-6 flex items-center gap-3 text-sm text-slate-300">
              <span className="inline-flex h-4 w-4 animate-spin rounded-full border-2 border-teal-400 border-t-transparent" />
              <span>AI Agent analyzing...</span>
            </div>
          )}
        </section>

        <section className="bg-slate-900/70 border border-slate-800 rounded-2xl p-6 shadow-lg shadow-teal-500/10 flex flex-col">
          <h2 className="text-lg font-semibold mb-1 text-teal-300">Resolution Summary</h2>
          <p className="text-sm text-slate-400 mb-4">
            Once your dispute is filed, the AI will classify the case and trigger the right
            flow for refund or manual review.
          </p>

          {!result && (
            <div className="mt-4 rounded-xl border border-dashed border-slate-700 bg-slate-950/40 px-4 py-6 text-center text-sm text-slate-400">
              Submit a dispute to see the AI-generated outcome here.
            </div>
          )}

          {result && (
            <div className="mt-4 rounded-xl border border-slate-700 bg-slate-950/60 px-4 py-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-xs uppercase tracking-wide text-slate-400">
                    Transaction
                  </p>
                  <p className="text-sm font-medium text-slate-100">
                    {result.txn_id} · ₹{result.amount.toFixed(2)}
                  </p>
                </div>
                <span
                  className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${badgeClasses}`}
                >
                  {result.resolution.decision}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs">
                <div className="space-y-1">
                  <p className="text-slate-400">AI confidence</p>
                  <p className="text-teal-300 font-medium">
                    {confidencePercentage ?? "—"}
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="text-slate-400">Action</p>
                  <p className="text-slate-100">{result.resolution.action}</p>
                </div>
              </div>

              <div className="space-y-1 text-sm">
                <p className="text-slate-400">What this means for you</p>
                <p className="text-slate-100">{result.resolution.reasoning}</p>
              </div>

              {estimatedResolutionTime && (
                <p className="text-xs text-slate-400">{estimatedResolutionTime}</p>
              )}

              {result.resolution.decision === "AUTO_REFUND" && (
                <div className="mt-2 rounded-lg bg-emerald-500/10 border border-emerald-500/40 px-3 py-2 text-xs text-emerald-200">
                  Your refund of ₹{result.amount.toFixed(2)} has been initiated.
                </div>
              )}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

