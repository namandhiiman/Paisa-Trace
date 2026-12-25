import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { reconcile } from "../lib/reconcile";

const read = (f: string) => readFileSync(`public/sample/${f}.csv`, "utf8");
const files = { orders: read("orders"), settlements: read("settlements"), bank: read("bank") };
const report = reconcile(files);
const of = (kind: string) => report.findings.filter((f) => f.kind === kind);

describe("sample data", () => {
  it("explains every paisa of the gap", () => {
    expect(report.breakdown.reduce((s, l) => s + l.paise, 0)).toBe(report.gap);
  });
  it("catches each planted problem", () => {
    expect(of("Paid but not settled").map((f) => f.ref).sort()).toEqual(["order_1023", "order_1038"]);
    expect(of("Amount mismatch").map((f) => [f.ref, f.paise])).toEqual([["order_1009", 10000]]);
    expect(of("Higher fee than agreed").map((f) => f.ref)).toEqual(["order_1015"]);
    expect(of("Chargeback or adjustment")).toHaveLength(1);
    expect(of("Settlement not in bank").map((f) => f.ref)).toEqual(["UTR261209"]);
    expect(of("Bank credit is short").map((f) => [f.ref, f.paise])).toEqual([["UTR261213", 50000]]);
    expect(report.findings).toHaveLength(7);
    expect(report.otherCredits).toBe(150000);
  });
});

describe("bad input", () => {
  it("names the missing column", () => {
    expect(() => reconcile({ ...files, bank: "date,utr\n2026-12-01,a" })).toThrow(/credit/);
  });
  it("rejects a non-number amount", () => {
    expect(() => reconcile({ ...files, orders: "order_id,date,amount\no1,2026-12-01,abc" })).toThrow(/row 2/);
  });
  it("flags a double charge and still balances", () => {
    const dup = files.settlements.trim().split("\n")[1];
    const r = reconcile({ ...files, settlements: files.settlements + dup + "\n" });
    expect(r.findings.some((f) => f.kind === "Possible double charge")).toBe(true);
    expect(r.breakdown.reduce((s, l) => s + l.paise, 0)).toBe(r.gap);
  });
});
