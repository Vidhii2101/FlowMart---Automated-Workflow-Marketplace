import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Coins, Loader2, Plus, WalletCards } from "lucide-react";
import api from "../Services/api";
import { topUpCredits } from "../Services/razorpay";
import BuyerPageLayout, { Panel } from "../Components/BuyerPageLayout";

const QUICK_AMOUNTS = [5, 10, 25, 50, 100];
const TYPE_LABELS = { signup_bonus: "Welcome bonus", topup: "Top-up", workflow_run: "Workflow run" };

export default function WalletPage() {
  const [wallet, setWallet] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [credits, setCredits] = useState("10");
  const [paying, setPaying] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(() => api.get("/wallet")
    .then((response) => { setWallet(response.data); setLoadError(""); })
    .catch((err) => setLoadError(err.response?.data?.detail || "Could not load your wallet.")), []);

  useEffect(() => { load(); }, [load]);

  const min = wallet?.min_topup_credits ?? 5;
  const max = wallet?.max_topup_credits ?? 10000;
  const price = wallet?.credit_price_inr ?? 5;
  const amount = Number.parseInt(credits, 10);
  const valid = Number.isInteger(amount) && amount >= min && amount <= max;

  const pay = async () => {
    setMessage("");
    setError("");
    if (!valid) {
      setError(`Enter between ${min} and ${max} credits.`);
      return;
    }
    setPaying(true);
    try {
      const result = await topUpCredits(amount);
      setMessage(`${result.credits} credits added. New balance: ${result.balance} credits.`);
      await load();
    } catch (err) {
      if (err.cancelled) setMessage("Payment cancelled. No credits were charged.");
      else setError(err.response?.data?.detail || err.message || "Top-up failed.");
    } finally {
      setPaying(false);
    }
  };

  return (
    <BuyerPageLayout title="Wallet" description="Buy credits and use them to run your workflows.">
      {loadError && <Panel className="mt-8 text-red-600">{loadError}</Panel>}

      <div className="mt-8 grid gap-5 lg:grid-cols-[1fr_1.3fr]">
        <Panel>
          <WalletCards className="text-flowlime" />
          <p className="mt-6 text-sm text-slate-500">Available credits</p>
          <p className="mt-1 text-5xl font-black text-flowlime">{wallet ? wallet.balance : "—"}</p>
          {wallet && (
            <>
              <p className="mt-3 text-sm text-slate-500">
                Each run costs <b>{wallet.run_cost} credits</b>. You need at least <b>{wallet.min_balance_to_run} credits</b> to start a run.
              </p>
              {!wallet.can_run && (
                <p className="mt-4 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800">
                  <AlertTriangle size={17} className="mt-0.5 shrink-0" />
                  Your balance is below {wallet.min_balance_to_run} credits. Top up to run workflows.
                </p>
              )}
            </>
          )}
        </Panel>

        <Panel>
          <div className="flex items-center gap-2"><Plus size={18} className="text-flowlime" /><h2 className="text-xl font-bold">Top up credits</h2></div>
          <p className="mt-1 text-sm text-slate-500">1 credit = ₹{price}. Minimum top-up is {min} credits.</p>

          <div className="mt-5 flex flex-wrap gap-2">
            {QUICK_AMOUNTS.filter((n) => n >= min && n <= max).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setCredits(String(n))}
                className={`rounded-lg border px-4 py-2 text-sm font-semibold transition ${amount === n ? "border-flowlime bg-flowlime/10 text-flowlime" : "border-slate-200 text-slate-600 hover:border-flowlime/60"}`}
              >
                {n} credits
              </button>
            ))}
          </div>

          <label className="mt-5 block text-sm font-medium text-slate-700" htmlFor="topup-credits">Or enter a custom amount</label>
          <div className="mt-2 flex items-center gap-3">
            <input
              id="topup-credits"
              type="number"
              inputMode="numeric"
              min={min}
              max={max}
              step={1}
              value={credits}
              onChange={(e) => setCredits(e.target.value)}
              className={`w-40 rounded-lg border px-3 py-2.5 text-sm outline-none focus:border-flowlime ${credits && !valid ? "border-red-400" : "border-slate-300"}`}
            />
            <span className="text-sm text-slate-500">credits</span>
          </div>
          {credits && !valid && <p className="mt-2 text-xs text-red-600">Enter a whole number from {min} to {max}.</p>}

          <div className="mt-5 flex items-center justify-between rounded-lg bg-slate-100 px-4 py-3 text-sm">
            <span className="text-slate-600">{valid ? amount : 0} credits × ₹{price}</span>
            <span className="text-lg font-bold">₹{((valid ? amount : 0) * price).toFixed(2)}</span>
          </div>

          <button
            type="button"
            onClick={pay}
            disabled={paying || !valid || !wallet}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-flowlime px-5 py-3 text-sm font-bold text-white disabled:opacity-50"
          >
            {paying ? <><Loader2 size={16} className="animate-spin" /> Processing...</> : <><Coins size={16} /> Pay ₹{((valid ? amount : 0) * price).toFixed(2)}</>}
          </button>
          <p className="mt-2 text-center text-xs text-slate-400">Secure payment by Razorpay</p>

          {message && <p className="mt-4 flex items-center gap-2 text-sm text-green-700"><CheckCircle2 size={16} />{message}</p>}
          {error && <p className="mt-4 text-sm text-red-600">{error}</p>}
        </Panel>
      </div>

      <Panel className="mt-5 overflow-hidden p-0">
        <div className="border-b border-slate-200 px-5 py-4"><h2 className="text-lg font-bold">Credit history</h2></div>
        {wallet?.transactions?.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                <tr><th className="px-5 py-3">Date</th><th className="px-5 py-3">Type</th><th className="px-5 py-3">Details</th><th className="px-5 py-3 text-right">Credits</th><th className="px-5 py-3 text-right">Balance</th></tr>
              </thead>
              <tbody>
                {wallet.transactions.map((t) => (
                  <tr key={t.id} className="border-t border-slate-100">
                    <td className="px-5 py-3 text-slate-500">{new Date(t.created_at).toLocaleString()}</td>
                    <td className="px-5 py-3">{TYPE_LABELS[t.type] || t.type}</td>
                    <td className="px-5 py-3 text-slate-600">{t.description}</td>
                    <td className={`px-5 py-3 text-right font-semibold ${t.amount >= 0 ? "text-green-600" : "text-red-600"}`}>{t.amount >= 0 ? `+${t.amount}` : t.amount}</td>
                    <td className="px-5 py-3 text-right text-slate-600">{t.balance_after}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="p-8 text-center text-sm text-slate-500">No credit activity yet.</p>
        )}
      </Panel>
    </BuyerPageLayout>
  );
}
