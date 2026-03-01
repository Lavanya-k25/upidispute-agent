import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

type DecisionType = "AUTO_REFUND" | "MANUAL_REVIEW" | "FRAUD_FLAG" | "ALREADY_SETTLED";

interface Resolution {
  decision: DecisionType;
  confidence: number;
  reasoning: string;
  action: string;
}

interface Dispute {
  id: number;
  txn_id: string;
  amount: number;
  bank_data: { status?: string } | null;
  merchant_data: { status?: string } | null;
  resolution: Resolution;
  created_at: string;
}

export default function BankDashboardPage() {
  const [disputes, setDisputes] = useState<Dispute[]>([]);
  const [error, setError] = useState<string | null>(null);

  const fetchDisputes = async () => {
    try {
      const res = await fetch("http://127.0.0.1:5000/api/disputes");
      if (!res.ok) {
        throw new Error(`Failed to fetch disputes: ${res.status}`);
      }
      const data = (await res.json()) as Dispute[];
      setDisputes(data);
      setError(null);
    } catch (err: any) {
      setError(err.message || "Unable to load disputes.");
    }
  };

  useEffect(() => {
    fetchDisputes();
    const interval = setInterval(fetchDisputes, 3000);
    return () => clearInterval(interval);
  }, []);

  const todayStats = useMemo(() => {
    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);

    const todaysDisputes = disputes.filter((d) =>
      d.created_at ? d.created_at.slice(0, 10) === todayStr : false
    );

    const autoResolved = todaysDisputes.filter(
      (d) => d.resolution.decision === "AUTO_REFUND"
    );
    const pendingManual = todaysDisputes.filter(
      (d) => d.resolution.decision === "MANUAL_REVIEW"
    );
    const refundedAmount = autoResolved.reduce((sum, d) => sum + (d.amount || 0), 0);

    return {
      total: todaysDisputes.length,
      autoResolved: autoResolved.length,
      pendingManual: pendingManual.length,
      refundedAmount,
    };
  }, [disputes]);

  const decisionBadgeClasses = (decision: DecisionType) => {
    switch (decision) {
      case "AUTO_REFUND":
        return "bg-emerald-500/20 text-emerald-300 border-emerald-500/40";
      case "MANUAL_REVIEW":
        return "bg-amber-500/20 text-amber-200 border-amber-500/40";
      case "FRAUD_FLAG":
        return "bg-rose-500/20 text-rose-200 border-rose-500/40";
      case "ALREADY_SETTLED":
        return "bg-slate-500/20 text-slate-200 border-slate-500/40";
      default:
        return "bg-slate-700/40 text-slate-200 border-slate-600/60";
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <header className="border-b border-slate-800 bg-slate-950/80 backdrop-blur">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between">
          <h1 className="text-xl font-semibold text-[#0088FF]">
            Bank Operations Dashboard
          </h1>
          <nav className="flex gap-4 text-sm">
            <Link href="/" className="text-slate-300 hover:text-[#0088FF]">
              Main Dashboard
            </Link>
            <Link href="/customer" className="text-slate-300 hover:text-[#0088FF]">
              Customer
            </Link>
            <Link href="/bank" className="text-[#0088FF] font-medium">
              Bank
            </Link>
            <Link href="/merchant" className="text-slate-300 hover:text-[#0088FF]">
              Merchant
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1 max-w-6xl mx-auto px-4 py-8 space-y-6">
        <section className="grid gap-4 md:grid-cols-4">
          <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-4 py-3">
            <p className="text-xs text-slate-400">Total disputes today</p>
            <p className="mt-1 text-2xl font-semibold text-[#0088FF]">
              {todayStats.total}
            </p>
          </div>
          <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-4 py-3">
            <p className="text-xs text-slate-400">Auto-resolved</p>
            <p className="mt-1 text-2xl font-semibold text-emerald-400">
              {todayStats.autoResolved}
            </p>
          </div>
          <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-4 py-3">
            <p className="text-xs text-slate-400">Pending manual review</p>
            <p className="mt-1 text-2xl font-semibold text-amber-300">
              {todayStats.pendingManual}
            </p>
          </div>
          <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-4 py-3">
            <p className="text-xs text-slate-400">Money refunded (₹)</p>
            <p className="mt-1 text-2xl font-semibold text-emerald-300">
              {todayStats.refundedAmount.toFixed(2)}
            </p>
          </div>
        </section>

        <section className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden shadow-lg shadow-[#0088FF]/15">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
            <div>
              <h2 className="text-sm font-semibold text-[#0088FF]">
                Live Dispute Feed
              </h2>
              <p className="text-xs text-slate-400">
                Auto-refreshing every 3 seconds from the dispute resolution engine.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span className="inline-flex h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              Live
            </div>
          </div>

          {error && (
            <div className="px-4 py-3 text-xs text-rose-200 bg-rose-950/60 border-b border-rose-500/40">
              {error}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="min-w-full text-xs">
              <thead className="bg-slate-900/90 border-b border-slate-800 text-[11px] uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="px-3 py-2 text-left">TXN ID</th>
                  <th className="px-3 py-2 text-left">Customer UPI</th>
                  <th className="px-3 py-2 text-right">Amount (₹)</th>
                  <th className="px-3 py-2 text-left">Status</th>
                  <th className="px-3 py-2 text-left">AI Decision</th>
                  <th className="px-3 py-2 text-left">Action Taken</th>
                </tr>
              </thead>
              <tbody>
                {disputes.length === 0 && (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-3 py-6 text-center text-slate-500 text-xs"
                    >
                      No disputes yet. They will appear here as customers file disputes
                      from the portal.
                    </td>
                  </tr>
                )}

                {disputes.map((d) => {
                  const decision = d.resolution.decision;
                  const isAutoRefund = decision === "AUTO_REFUND";
                  const isManual = decision === "MANUAL_REVIEW";
                  const status = d.bank_data?.status ?? "—";

                  return (
                    <tr
                      key={d.id}
                      className="border-b border-slate-800/80 hover:bg-slate-900/70"
                    >
                      <td className="px-3 py-2 font-medium text-slate-100">
                        {d.txn_id}
                      </td>
                      <td className="px-3 py-2 text-slate-300">—</td>
                      <td className="px-3 py-2 text-right text-slate-100">
                        {d.amount.toFixed(2)}
                      </td>
                      <td className="px-3 py-2 text-slate-200">{status}</td>
                      <td className="px-3 py-2">
                        <span
                          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${decisionBadgeClasses(
                            decision
                          )}`}
                        >
                          {decision}
                        </span>
                      </td>
                      <td className="px-3 py-2">
                        {isAutoRefund && (
                          <span className="inline-flex items-center rounded-full bg-emerald-500/15 border border-emerald-500/50 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                            REFUND TRIGGERED
                          </span>
                        )}
                        {isManual && (
                          <span className="inline-flex items-center rounded-full bg-amber-500/15 border border-amber-500/50 px-2 py-0.5 text-[11px] font-semibold text-amber-200">
                            REVIEW REQUIRED
                          </span>
                        )}
                        {!isAutoRefund && !isManual && (
                          <span className="text-[11px] text-slate-300">
                            {d.resolution.action}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}

