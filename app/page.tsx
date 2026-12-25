"use client";
import { useState } from "react";
import { reconcile, rupees, type Files, type Report } from "@/lib/reconcile";

const KINDS = ["orders", "settlements", "bank"] as const;

export default function Home() {
  const [files, setFiles] = useState<Partial<Files>>({});
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState("");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);

  function run(next: Partial<Files>) {
    setFiles(next);
    setAnswer("");
    setError("");
    setReport(null);
    if (!KINDS.every((k) => next[k])) return;
    try {
      setReport(reconcile(next as Files));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function sample() {
    const [orders, settlements, bank] = await Promise.all(
      KINDS.map((k) => fetch(`/sample/${k}.csv`).then((r) => r.text())),
    );
    run({ orders, settlements, bank });
    setTimeout(() => document.getElementById("results")?.scrollIntoView({ behavior: "smooth" }), 50);
  }

  async function ask(q: string) {
    if (!q.trim() || busy) return;
    setQuestion(q);
    setBusy(true);
    setAnswer("");
    try {
      const res = await fetch("/api/ask", { method: "POST", body: JSON.stringify({ question: q, files }) });
      const data = await res.json();
      setAnswer(data.answer ?? data.error);
    } catch {
      setAnswer("Could not reach the server.");
    }
    setBusy(false);
  }

  const max = report ? Math.max(...report.breakdown.map((l) => Math.abs(l.paise)), 1) : 1;

  return (
    <main>
      <nav><span className="logo"><i>₹</i> paisa trace</span></nav>

      <header>
        <div className="stage" aria-hidden="true">
          <span className="chip c1"><b>1</b> Drop your files</span>
          <span className="chip c2"><b>2</b> Match every order</span>
          <svg className="coin" viewBox="0 0 120 120">
            <circle cx="60" cy="60" r="50" fill="#ffd84d" stroke="#17151f" strokeWidth="4" />
            <circle cx="60" cy="60" r="40" fill="none" stroke="#17151f" strokeWidth="2" strokeDasharray="3 7" />
            <circle cx="45" cy="52" r="10" fill="#fff" stroke="#17151f" strokeWidth="3" />
            <circle cx="75" cy="52" r="10" fill="#fff" stroke="#17151f" strokeWidth="3" />
            <circle cx="48" cy="54" r="4" fill="#17151f" /><circle cx="78" cy="54" r="4" fill="#17151f" />
            <path d="M46 78q14 10 28 0" fill="none" stroke="#17151f" strokeWidth="4" strokeLinecap="round" />
          </svg>
          <span className="chip c3"><b>3</b> Find the gap</span>
          <span className="chip c4"><b>4</b> Chase your money</span>
        </div>
        <p className="eyebrow">for shop owners who count every rupee</p>
        <h1>You sold it.<br />So <span className="mark">where is it?</span></h1>
        <p className="lead">Your bank shows less than your sales. Paisa Trace follows each rupee and shows you what to chase.</p>
        <button className="big" onClick={sample}>Try sample data</button>
      </header>

      <section className="dots">
        <h2>Or use your own files</h2>
        <div className="uploads">
          {KINDS.map((k) => (
            <div className={files[k] ? "drop done" : "drop"} key={k}>
              <label>
                <span>{k} {files[k] ? "✓" : "CSV"}</span>
                <input type="file" accept=".csv"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) run({ ...files, [k]: await f.text() });
                  }} />
              </label>
              <a href={`/sample/${k}.csv`} download>sample format</a>
            </div>
          ))}
        </div>
        {error && <p className="error" role="alert">{error}</p>}
      </section>

      {report && (
        <>
          <section className="totals" id="results">
            <div><small>You sold</small><strong>{rupees(report.sales)}</strong></div>
            <div><small>Bank received</small><strong>{rupees(report.received)}</strong></div>
            <div className="gap"><small>Difference</small><strong>{rupees(report.gap)}</strong></div>
          </section>

          <section>
            <h2>Where the difference went</h2>
            {report.breakdown.map((l) => (
              <div className="row" key={l.key}>
                <span>{l.label}</span>
                <span className="bar"><i style={{ width: `${(Math.abs(l.paise) / max) * 100}%` }} /></span>
                <b>{rupees(l.paise)}</b>
              </div>
            ))}
          </section>

          <section>
            <h2>Check these ({report.findings.length})</h2>
            {report.findings.length === 0 && <p>Nothing looks wrong.</p>}
            {report.findings.map((f, i) => (
              <article key={i}>
                <div>
                  <b>{f.kind}</b> <code>{f.ref}</code> <em>{rupees(f.paise)}</em>
                  <p>{f.detail}</p>
                </div>
                <button className="ghost" disabled={busy}
                  onClick={() => {
                    ask(`Draft a support ticket about "${f.kind}" for ${f.ref}.`);
                    document.getElementById("ask")?.scrollIntoView({ behavior: "smooth" });
                  }}>Draft ticket</button>
              </article>
            ))}
          </section>

          <section id="ask">
            <h2>Ask about your money</h2>
            <form onSubmit={(e) => { e.preventDefault(); ask(question); }}>
              <input value={question} maxLength={300} onChange={(e) => setQuestion(e.target.value)}
                placeholder="order_1023 ka paisa kahan hai?" aria-label="Your question" />
              <button disabled={busy}>{busy ? "Thinking…" : "Ask"}</button>
            </form>
            {answer && <div className="answer" aria-live="polite">{answer}</div>}
            <p className="note">Asking sends your report figures to the Claude API. AI can be wrong, so check before acting.</p>
          </section>
        </>
      )}
      <footer>A personal project by Naman. Sample data is made up.</footer>
    </main>
  );
}
