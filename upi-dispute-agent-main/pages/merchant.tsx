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

export default function MerchantMonitorPage() {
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

  const stats = useMemo(() => {
    const total = disputes.length;
    const cleared = disputes.filter((d) =>
      ["AUTO_REFUND", "ALREADY_SETTLED"].includes(d.resolution.decision)
    );
    const pending = disputes.filter(
      (d) => !["AUTO_REFUND", "ALREADY_SETTLED"].includes(d.resolution.decision)
    );
    const revenueAtRisk = pending.reduce((sum, d) => sum + (d.amount || 0), 0);

    return {
      total,
      cleared: cleared.length,
      pending: pending.length,
      revenueAtRisk,
    };
  }, [disputes]);

  const verdictNeedsMerchantAction = (decision: DecisionType) => {
    return decision === "MANUAL_REVIEW" || decision === "FRAUD_FLAG";
  };

  const decisionColor = (decision: DecisionType) => {
    switch (decision) {
      case "AUTO_REFUND":
        return "text-emerald-300";
      case "MANUAL_REVIEW":
        return "text-amber-300";
      case "FRAUD_FLAG":
        return "text-rose-300";
      case "ALREADY_SETTLED":
        return "text-slate-300";
      default:
        return "text-slate-200";
    }
  };

  const showClearedBanner = stats.total > 0 && stats.pending === 0;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <header className="border-b border-slate-800 bg-slate-950/80 backdrop-blur">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between">
          <h1 className="text-xl font-semibold text-[#8B5CF6]">
            Merchant Transaction Monitor
          </h1>
          <nav className="flex gap-4 text-sm">
            <Link href="/" className="text-slate-300 hover:text-[#8B5CF6]">
              Main Dashboard
            </Link>
            <Link href="/customer" className="text-slate-300 hover:text-[#8B5CF6]">
              Customer
            </Link>
            <Link href="/bank" className="text-slate-300 hover:text-[#8B5CF6]">
              Bank
            </Link>
            <Link href="/merchant" className="text-[#8B5CF6] font-medium">
              Merchant
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1 max-w-6xl mx-auto px-4 py-8 space-y-6">
        {showClearedBanner && (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/60 px-4 py-3 text-sm text-emerald-100 flex items-center justify-between">
            <span className="font-medium">
              No action required - Bank handled all active disputes.
            </span>
          </div>
        )}

        <section className="grid gap-4 md:grid-cols-4">
          <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-4 py-3">
            <p className="text-xs text-slate-400">Total disputes</p>
            <p className="mt-1 text-2xl font-semibold text-[#8B5CF6]">
              {stats.total}
            </p>
          </div>
          <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-4 py-3">
            <p className="text-xs text-slate-400">Cleared</p>
            <p className="mt-1 text-2xl font-semibold text-emerald-400">
              {stats.cleared}
            </p>
          </div>
          <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-4 py-3">
            <p className="text-xs text-slate-400">Pending</p>
            <p className="mt-1 text-2xl font-semibold text-amber-300">
              {stats.pending}
            </p>
          </div>
          <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-4 py-3">
            <p className="text-xs text-slate-400">Revenue at risk (₹)</p>
            <p className="mt-1 text-2xl font-semibold text-rose-300">
              {stats.revenueAtRisk.toFixed(2)}
            </p>
          </div>
        </section>

        <section className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden shadow-lg shadow-[#8B5CF6]/15">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
            <div>
              <h2 className="text-sm font-semibold text-[#8B5CF6]">
                Disputed Transactions
              </h2>
              <p className="text-xs text-slate-400">
                Monitor disputes impacting your orders and revenue.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span className="inline-flex h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              Auto-refreshing every 3 seconds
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
                  <th className="px-3 py-2 text-right">Amount (₹)</th>
                  <th className="px-3 py-2 text-left">Customer Dispute</th>
                  <th className="px-3 py-2 text-left">AI Verdict</th>
                  <th className="px-3 py-2 text-left">Merchant Status</th>
                  <th className="px-3 py-2 text-left">Merchant Action</th>
                </tr>
              </thead>
              <tbody>
                {disputes.length === 0 && (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-3 py-6 text-center text-slate-500 text-xs"
                    >
                      No disputes yet. Once customers raise complaints, impacted
                      transactions will appear here.
                    </td>
                  </tr>
                )}

                {disputes.map((d) => {
                  const needsAction = verdictNeedsMerchantAction(d.resolution.decision);
                  const merchantStatus = d.merchant_data?.status ?? "—";
                  return (
                    <tr
                      key={d.id}
                      className="border-b border-slate-800/80 hover:bg-slate-900/70"
                    >
                      <td className="px-3 py-2 font-medium text-slate-100">
                        {d.txn_id}
                      </td>
                      <td className="px-3 py-2 text-right text-slate-100">
                        {d.amount.toFixed(2)}
                      </td>
                      <td className="px-3 py-2 text-slate-200">
                        {d.resolution.reasoning}
                      </td>
                      <td className={`px-3 py-2 font-medium ${decisionColor(
                        d.resolution.decision
                      )}`}>
                        {d.resolution.decision}
                      </td>
                      <td className="px-3 py-2 text-slate-200">{merchantStatus}</td>
                      <td className="px-3 py-2">
                        {needsAction ? (
                          <span className="inline-flex items-center rounded-full bg-amber-500/15 border border-amber-500/50 px-2 py-0.5 text-[11px] font-semibold text-amber-200">
                            ACTION REQUIRED
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full bg-emerald-500/15 border border-emerald-500/50 px-2 py-0.5 text-[11px] font-semibold text-emerald-200">
                            NO ACTION REQUIRED - BANK HANDLED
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

