import { Link } from "react-router-dom";
import Navbar from "./Navbar";
import Footer from "./Footer";
import { BUSINESS, isPlaceholder } from "../config/legal";

/** A business detail from config/legal.js; highlighted while still a placeholder. */
export function Detail({ value }) {
  if (isPlaceholder(value)) {
    return <mark className="rounded bg-amber-100 px-1 text-amber-900" title="Fill this in frontend/src/config/legal.js">{value}</mark>;
  }
  return <>{value}</>;
}

export function ContactLine() {
  return (
    <>
      Email us at <Detail value={BUSINESS.supportEmail} /> or use our{" "}
      <Link to="/contact" className="text-flowlime hover:underline">contact form</Link>.
    </>
  );
}

const slug = (title) => title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

/**
 * sections: [{ title, body }] where body is JSX.
 */
export default function LegalPage({ title, intro, sections }) {
  return (
    <div className="min-h-screen bg-flowdark text-flowdark-text">
      <Navbar />
      <main className="mx-auto max-w-3xl px-4 py-14 sm:px-6 lg:px-8">
        <h1 className="text-4xl font-bold text-slate-900">{title}</h1>
        <p className="mt-2 text-sm text-flowdark-muted">Last updated: <Detail value={BUSINESS.lastUpdated} /></p>
        {intro && <p className="mt-6 text-base leading-7 text-flowdark-textSecondary">{intro}</p>}

        <nav aria-label="On this page" className="mt-8 rounded-2xl border border-flowdark-border bg-flowdark-surface p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-flowdark-muted">On this page</p>
          <ol className="mt-3 grid gap-1.5 text-sm sm:grid-cols-2">
            {sections.map((s, i) => (
              <li key={s.title}><a href={`#${slug(s.title)}`} className="text-flowdark-textSecondary hover:text-flowlime">{i + 1}. {s.title}</a></li>
            ))}
          </ol>
        </nav>

        <div className="mt-10 space-y-10">
          {sections.map((s, i) => (
            <section key={s.title} id={slug(s.title)} className="scroll-mt-24">
              <h2 className="text-xl font-bold text-slate-900">{i + 1}. {s.title}</h2>
              <div className="legal-body mt-3 space-y-3 text-[15px] leading-7 text-flowdark-textSecondary">{s.body}</div>
            </section>
          ))}
        </div>

        <p className="mt-14 border-t border-flowdark-border pt-6 text-sm text-flowdark-muted">
          <Detail value={BUSINESS.name} /> · <Detail value={BUSINESS.address} />
        </p>
      </main>
      <Footer />
    </div>
  );
}
