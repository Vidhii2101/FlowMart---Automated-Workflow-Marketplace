import { useState } from "react";
import { Building2, CheckCircle2, Clock3, Mail, MessageSquare, Send } from "lucide-react";
import Navbar from "../Components/Navbar";
import Footer from "../Components/Footer";
import api from "../Services/api";
import { Detail } from "../Components/LegalPage";
import { BUSINESS } from "../config/legal";

function storedUser() {
  const raw = localStorage.getItem("user") || sessionStorage.getItem("user");
  try { return raw ? JSON.parse(raw) : null; } catch { return null; }
}

const TOPICS = ["General question", "Payment or billing", "Credits and wallet", "A workflow isn't working", "Request a new workflow", "Other"];

export default function Contact() {
  const user = storedUser();
  const [form, setForm] = useState({ name: user?.name || "", email: user?.email || "", subject: TOPICS[0], message: "" });
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState("");
  const [error, setError] = useState("");

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setSending(true);
    try {
      const { data } = await api.post("/contact", form);
      setSent(data.message);
      setForm({ ...form, message: "" });
    } catch (err) {
      const detail = err.response?.data?.detail;
      setError(Array.isArray(detail) ? detail.map((d) => d.msg).join(", ") : detail || "Could not send your message. Please try again.");
    } finally {
      setSending(false);
    }
  };

  const input = "mt-1.5 w-full rounded-lg border border-flowdark-border bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-flowlime";

  return (
    <div className="min-h-screen bg-flowdark text-flowdark-text">
      <Navbar />
      <main className="mx-auto max-w-5xl px-4 py-14 sm:px-6 lg:px-8">
        <h1 className="text-4xl font-bold text-slate-900">Contact us</h1>
        <p className="mt-3 max-w-2xl text-flowdark-textSecondary">
          Questions about a workflow, a payment or your credits? Send us a message and we will reply by email.
        </p>

        <div className="mt-10 grid gap-6 lg:grid-cols-[1fr_1.6fr]">
          <div className="space-y-4">
            <Info icon={MessageSquare} title="What to include" text="The workflow name, and your order number (like #ORD0012) if it's about a purchase." />
            <Info icon={Clock3} title="Who reads it" text="Your message goes straight to the FlowMart team." />
            <Info icon={Mail} title="Email" text={<Detail value={BUSINESS.supportEmail} />} />
            <Info icon={Building2} title={<Detail value={BUSINESS.name} />} text={<Detail value={BUSINESS.address} />} />
          </div>

          <form onSubmit={submit} className="rounded-2xl border border-flowdark-border bg-white p-6">
            {sent ? (
              <div className="py-10 text-center">
                <CheckCircle2 className="mx-auto h-10 w-10 text-green-600" />
                <p className="mt-4 text-lg font-semibold text-slate-900">Message sent</p>
                <p className="mt-1 text-sm text-flowdark-textSecondary">{sent}</p>
                <button type="button" onClick={() => setSent("")} className="mt-6 text-sm font-medium text-flowlime hover:underline">Send another message</button>
              </div>
            ) : (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block text-sm font-medium text-slate-700">Name
                    <input required minLength={2} maxLength={100} value={form.name} onChange={set("name")} className={input} />
                  </label>
                  <label className="block text-sm font-medium text-slate-700">Email
                    <input required type="email" value={form.email} onChange={set("email")} className={input} />
                  </label>
                </div>
                <label className="mt-4 block text-sm font-medium text-slate-700">Topic
                  <select value={form.subject} onChange={set("subject")} className={input}>
                    {TOPICS.map((t) => <option key={t}>{t}</option>)}
                  </select>
                </label>
                <label className="mt-4 block text-sm font-medium text-slate-700">Message
                  <textarea required minLength={10} maxLength={5000} rows={6} value={form.message} onChange={set("message")} placeholder="How can we help?" className={input} />
                </label>
                {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
                <button type="submit" disabled={sending} className="mt-5 inline-flex items-center gap-2 rounded-xl bg-flowlime px-5 py-3 text-sm font-semibold text-white hover:bg-flowlime-hover disabled:opacity-60">
                  <Send className="h-4 w-4" /> {sending ? "Sending..." : "Send message"}
                </button>
              </>
            )}
          </form>
        </div>
      </main>
      <Footer />
    </div>
  );
}

function Info({ icon: Icon, title, text }) {
  return (
    <div className="flex gap-4 rounded-2xl border border-flowdark-border bg-white p-5">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-flowlime/10 text-flowlime"><Icon className="h-5 w-5" /></span>
      <div><h3 className="font-semibold text-slate-900">{title}</h3><p className="mt-1 text-sm text-flowdark-textSecondary">{text}</p></div>
    </div>
  );
}
