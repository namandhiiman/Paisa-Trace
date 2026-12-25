// Makes fake sample data with some mistakes added for testing. Run: npm run sample
import { writeFileSync } from "node:fs";

const rs = (p) => (p / 100).toFixed(2);
const day = (n) => `2026-12-${String(n).padStart(2, "0")}`;
const prices = [49900, 129900, 79900, 249900, 34900, 99900, 159900, 59900];

const orders = [];
for (let i = 0; i < 60; i++) {
  orders.push({ id: `order_${1001 + i}`, pay: `pay_${5001 + i}`, d: 1 + Math.floor(i / 4), amt: prices[(i * 5 + 3) % prices.length] });
}

const rows = [];
const add = (type, id, order, amount, fee, tax, d) =>
  rows.push({ id, type, order, amount, fee, tax, sid: `setl_${d}`, utr: `UTR2612${String(d).padStart(2, "0")}`, d });

for (const [i, o] of orders.entries()) {
  if (i === 22 || i === 37) continue;        // test case: paid long ago, never settled
  const d = o.d + 2;
  if (d > 16) continue;                      // recent orders, still in the normal cycle
  const amt = i === 8 ? o.amt - 10000 : o.amt; // test case: settled for Rs 100 less than the order
  const rate = i === 14 ? 0.03 : 0.02;       // test case: 3% fee instead of 2%
  const base = Math.round(amt * rate);
  const tax = Math.round(base * 0.18);
  add("payment", o.pay, o.id, amt, base + tax, tax, d);
}
add("refund", "rfnd_1", orders[5].id, orders[5].amt, 0, 0, 7);
add("refund", "rfnd_2", orders[19].id, 20000, 0, 0, 10);
add("adjustment", "disp_1", orders[11].id, orders[11].amt, 0, 0, 12); // test case: chargeback

const net = {};
for (const r of rows) net[r.d] = (net[r.d] || 0) + (r.type === "payment" ? r.amount - r.fee : -r.amount);

const bank = [];
for (const d of Object.keys(net).map(Number).sort((a, b) => a - b)) {
  if (d === 9) continue;                     // test case: settlement never reached the bank
  const short = d === 13 ? 50000 : 0;        // test case: bank credit short by Rs 500
  bank.push({ d, narration: "NEFT RAZORPAY SETTLEMENT", utr: `UTR2612${String(d).padStart(2, "0")}`, credit: net[d] - short });
}
bank.push({ d: 16, narration: "UPI CASH DEPOSIT", utr: "UTR999", credit: 150000 });

const csv = (head, lines) => [head, ...lines].join("\n") + "\n";
writeFileSync("public/sample/orders.csv", csv("order_id,date,amount,payment_id",
  orders.map((o) => [o.id, day(o.d), rs(o.amt), o.pay].join(","))));
writeFileSync("public/sample/settlements.csv", csv("entity_id,type,order_id,amount,fee,tax,settlement_id,utr,settled_at",
  rows.map((r) => [r.id, r.type, r.order, rs(r.amount), rs(r.fee), rs(r.tax), r.sid, r.utr, day(r.d)].join(","))));
writeFileSync("public/sample/bank.csv", csv("date,narration,utr,credit",
  bank.map((b) => [day(b.d), b.narration, b.utr, rs(b.credit)].join(","))));
