import api from "./api";

const CHECKOUT_SRC = "https://checkout.razorpay.com/v1/checkout.js";
let loader;

export function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve(window.Razorpay);
  if (!loader) {
    loader = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = CHECKOUT_SRC;
      script.async = true;
      script.onload = () => (window.Razorpay ? resolve(window.Razorpay) : reject(new Error("Razorpay failed to load")));
      script.onerror = () => { loader = undefined; reject(new Error("Could not load the payment window. Check your connection.")); };
      document.body.appendChild(script);
    });
  }
  return loader;
}

/**
 * Open Razorpay Checkout for a server-created Razorpay order. On success the
 * payment is confirmed through verifyPath; resolves with that response.
 * Rejects with an Error whose `cancelled` flag is set if the window is closed.
 */
async function openCheckout({ order, description, verifyPath, failedPath }) {
  const Razorpay = await loadRazorpay();
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (fn, value) => { if (!settled) { settled = true; fn(value); } };

    const rzp = new Razorpay({
      key: order.key_id,
      amount: order.amount,
      currency: order.currency,
      order_id: order.razorpay_order_id,
      name: "FlowMart",
      description,
      prefill: order.prefill,
      theme: { color: "#2563EB" },
      handler: async (response) => {
        try {
          const verified = await api.post(verifyPath, response);
          finish(resolve, verified.data);
        } catch (err) {
          finish(reject, new Error(err.response?.data?.detail
            || "Payment received but could not be confirmed yet. It will update shortly."));
        }
      },
      modal: {
        ondismiss: () => {
          const error = new Error("Payment cancelled.");
          error.cancelled = true;
          finish(reject, error);
        },
      },
    });

    rzp.on("payment.failed", (response) => {
      const e = response.error || {};
      api.post(failedPath, {
        razorpay_order_id: order.razorpay_order_id,
        razorpay_payment_id: e.metadata?.payment_id,
        error_code: e.code,
        error_description: e.description,
      }).catch(() => {});
      // Razorpay keeps the window open so the buyer can retry; only report the error.
    });

    rzp.open();
  });
}

/** Buy a workflow. Resolves with the completed order. */
export async function purchaseWorkflow(workflowId) {
  const { data } = await api.post(`/orders/workflows/${workflowId}/checkout`);
  if (!data.requires_payment) return { id: data.order_id, status: data.status };
  return openCheckout({
    order: data,
    description: data.workflow_name,
    verifyPath: `/orders/${data.order_id}/verify`,
    failedPath: `/orders/${data.order_id}/payment-failed`,
  });
}

/** Buy wallet credits. Resolves with { credits, status, balance }. */
export async function topUpCredits(credits) {
  const { data } = await api.post("/wallet/topups", { credits });
  return openCheckout({
    order: data,
    description: data.description,
    verifyPath: `/wallet/topups/${data.topup_id}/verify`,
    failedPath: `/wallet/topups/${data.topup_id}/payment-failed`,
  });
}

export const isOwned = (order) => order.status === "completed";

export const ORDER_STATUS_STYLES = {
  completed: "border-green-400/30 bg-green-400/10 text-green-300",
  pending: "border-amber-400/30 bg-amber-400/10 text-amber-300",
  failed: "border-red-400/30 bg-red-400/10 text-red-300",
  refunded: "border-slate-400/30 bg-slate-400/10 text-slate-300",
};
