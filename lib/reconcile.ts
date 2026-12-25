import Papa from "papaparse";

// All money is held as integer paise, so totals never drift.
export type Files = { orders: string; settlements: string; bank: string };
export type Line = { key: string; label: string; paise: number };
export type Finding = { kind: string; ref: string; paise: number; detail: string };
export type Report = {
  sales: number; received: number; gap: number;
  breakdown: Line[]; findings: Finding[]; otherCredits: number;
};

export const CONTRACT_FEE_RATE = 0.02;
const SETTLE_DAYS = 3;

export const rupees = (p: number) =>
  (p < 0 ? "-₹" : "₹") + (Math.abs(p) / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 });

function parse(text: string, name: string, cols: string[]) {
  const out = Papa.parse<Record<string, string>>(text.trim(), {
    header: true, skipEmptyLines: true, transformHeader: (h) => h.trim().toLowerCase(),
  });
  const missing = cols.filter((c) => !out.meta.fields?.includes(c));
  if (missing.length) throw new Error(`${name}: missing column(s) ${missing.join(", ")}`);
  if (!out.data.length) throw new Error(`${name}: no rows found`);
  return out.data.map((r, i) => ({ ...r, _row: `${name} row ${i + 2}` }) as Record<string, string>);
}

function money(r: Record<string, string>, col: string) {
  const v = (r[col] ?? "").replace(/[,₹\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(v)) throw new Error(`${r._row}: "${r[col]}" is not a valid ${col}`);
  return Math.round(Number(v) * 100);
}

function time(r: Record<string, string>, col: string) {
  const t = Date.parse(r[col]);
  if (!/^\d{4}-\d{2}-\d{2}/.test(r[col] ?? "") || Number.isNaN(t))
    throw new Error(`${r._row}: ${col} must look like 2026-12-31`);
  return t;
}

export function reconcile(files: Files): Report {
  const orders = parse(files.orders, "orders", ["order_id", "date", "amount"]);
  const setl = parse(files.settlements, "settlements", ["type", "order_id", "amount", "fee", "tax", "utr"]);
  const bank = parse(files.bank, "bank", ["date", "utr", "credit"]);

  const findings: Finding[] = [];
  const flag = (kind: string, ref: string, paise: number, detail: string) =>
    findings.push({ kind, ref, paise, detail });

  const byId = new Map<string, number>();
  let sales = 0;
  for (const o of orders) {
    if (byId.has(o.order_id)) throw new Error(`${o._row}: order ${o.order_id} appears twice`);
    const amt = money(o, "amount");
    byId.set(o.order_id, amt);
    sales += amt;
  }

  const seen = new Set<string>();
  const net = new Map<string, number>();
  let fee = 0, gst = 0, refunds = 0, adjustments = 0, mismatch = 0, extra = 0;

  for (const s of setl) {
    const type = s.type.trim().toLowerCase();
    const amt = money(s, "amount");
    const f = money(s, "fee");
    const t = money(s, "tax");
    const utr = s.utr.trim();
    if (type === "payment") {
      fee += f - t; gst += t;
      net.set(utr, (net.get(utr) ?? 0) + amt - f);
      const expected = byId.get(s.order_id);
      if (expected === undefined || seen.has(s.order_id)) {
        extra += amt;
        const dup = seen.has(s.order_id);
        flag(dup ? "Possible double charge" : "Payment with no order", s.order_id, amt,
          dup ? "This order was settled more than once." : "Settled, but not in your orders file.");
      } else {
        seen.add(s.order_id);
        if (expected !== amt) {
          mismatch += expected - amt;
          flag("Amount mismatch", s.order_id, expected - amt,
            `Order was ${rupees(expected)}, settlement shows ${rupees(amt)}.`);
        }
      }
      const due = Math.round(amt * CONTRACT_FEE_RATE);
      if (f - t > due + 1)
        flag("Higher fee than agreed", s.order_id, f - t - due,
          `Fee before GST is ${rupees(f - t)}; at ${CONTRACT_FEE_RATE * 100}% it should be ${rupees(due)}.`);
    } else if (type === "refund") {
      refunds += amt;
      net.set(utr, (net.get(utr) ?? 0) - amt);
    } else if (type === "adjustment") {
      adjustments += amt;
      net.set(utr, (net.get(utr) ?? 0) - amt);
      flag("Chargeback or adjustment", s.order_id, amt, "Money was deducted. Check for a dispute and reply with proof.");
    } else {
      throw new Error(`${s._row}: unknown type "${s.type}"`);
    }
  }

  const credits = new Map<string, number>();
  let asOf = 0;
  for (const b of bank) {
    asOf = Math.max(asOf, time(b, "date"));
    const utr = b.utr.trim();
    credits.set(utr, (credits.get(utr) ?? 0) + money(b, "credit"));
  }

  let received = 0, missing = 0, short = 0, over = 0;
  for (const [utr, expected] of net) {
    const got = credits.get(utr);
    if (got === undefined) {
      missing += expected;
      flag("Settlement not in bank", utr, expected, "Razorpay report shows it, the bank statement does not.");
      continue;
    }
    received += got;
    if (got < expected) {
      short += expected - got;
      flag("Bank credit is short", utr, expected - got, `Expected ${rupees(expected)}, received ${rupees(got)}.`);
    } else if (got > expected) {
      over += got - expected;
      flag("Bank credit is higher", utr, got - expected, `Expected ${rupees(expected)}, received ${rupees(got)}.`);
    }
  }
  let otherCredits = 0;
  for (const [utr, v] of credits) if (!net.has(utr)) otherCredits += v;

  let pending = 0, overdue = 0;
  for (const o of orders) {
    if (seen.has(o.order_id)) continue;
    const amt = byId.get(o.order_id)!;
    const age = Math.floor((asOf - time(o, "date")) / 86_400_000);
    if (age > SETTLE_DAYS) {
      overdue += amt;
      flag("Paid but not settled", o.order_id, amt, `${age} days old and missing from settlements.`);
    } else pending += amt;
  }

  const breakdown: Line[] = [
    { key: "fee", label: "Payment gateway fees", paise: fee },
    { key: "gst", label: "GST on fees", paise: gst },
    { key: "refunds", label: "Refunds", paise: refunds },
    { key: "adjustments", label: "Chargebacks and adjustments", paise: adjustments },
    { key: "pending", label: "Not settled yet (normal cycle)", paise: pending },
    { key: "overdue", label: "Not settled, overdue", paise: overdue },
    { key: "missing", label: "Settlements missing from bank", paise: missing },
    { key: "short", label: "Short bank credits", paise: short },
    { key: "mismatch", label: "Order and settlement mismatch", paise: mismatch },
    { key: "extra", label: "Extra payments received", paise: -extra },
    { key: "over", label: "Extra bank credit", paise: -over },
  ].filter((l) => l.paise !== 0);

  findings.sort((a, b) => b.paise - a.paise);
  return { sales, received, gap: sales - received, breakdown, findings, otherCredits };
}
