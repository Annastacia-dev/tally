import { describe, expect, it } from "vitest";
import { planBank, planMpesa, type Stored } from "./statement-store";

const day = (d: string) => new Date(`2026-${d}T09:00:00Z`);
const row = (ref: string, d: string, amount = 500) => ({ ref, at: day(d), amount });
const stored = (id: string, ref: string, d: string, amount = 500): Stored => ({ id, ref, at: day(d), amount });

describe("planMpesa", () => {
  it("adds only the new month when a longer statement overlaps an earlier one", () => {
    const before = { charges: [stored("c1", "SA1", "01-05")], purchases: [stored("p1", "SB1", "02-10")] };
    const plan = planMpesa(before, [row("SA1", "01-05"), row("SA2", "12-05")], [row("SB1", "02-10"), row("SB2", "12-12")]);
    expect(plan.addCharges.map((c) => c.ref)).toEqual(["SA2"]);
    expect(plan.addPurchases.map((p) => p.ref)).toEqual(["SB2"]);
    expect(plan.dropPurchases).toEqual([]);
  });

  it("moves a one-off purchase to charges once it turns out to repeat", () => {
    const before = { charges: [], purchases: [stored("p1", "SC1", "10-01"), stored("p2", "SC2", "11-01")] };
    const plan = planMpesa(before, [row("SC1", "10-01"), row("SC2", "11-01"), row("SC3", "12-01")], []);
    expect(plan.addCharges.map((c) => c.ref)).toEqual(["SC1", "SC2", "SC3"]);
    expect(plan.dropPurchases).toEqual(["p1", "p2"]);
  });

  it("does not store a purchase for a receipt already stored as a charge", () => {
    const plan = planMpesa({ charges: [stored("c1", "SD1", "03-01")], purchases: [] }, [], [row("SD1", "03-01")]);
    expect(plan.addPurchases).toEqual([]);
  });
});

describe("planBank", () => {
  it("matches rows by day and amount, whatever the old ref said", () => {
    // Stored by an earlier version, with the payee in the ref.
    const before = { charges: [], purchases: [stored("p1", "2026-03-03:500.00:netflix:1", "03-03")] };
    const plan = planBank(before, [], [row("2026-03-03:500.00:1", "03-03")]);
    expect(plan.addPurchases).toEqual([]);
    expect(plan.dropPurchases).toEqual([]);
  });

  it("keeps two same-amount payments on one day, and adds a third", () => {
    const before = { charges: [], purchases: [stored("p1", "a", "03-03"), stored("p2", "b", "03-03")] };
    const same = planBank(before, [], [row("x:1", "03-03"), row("x:2", "03-03")]);
    expect(same.addPurchases).toEqual([]);
    const more = planBank(before, [], [row("x:1", "03-03"), row("x:2", "03-03"), row("x:3", "03-03")]);
    expect(more.addPurchases).toHaveLength(1);
    expect(more.addPurchases[0].ref).toBe("2026-03-03:500.00:1");
  });

  it("moves a purchase to charges when the longer statement shows it repeating", () => {
    const before = { charges: [], purchases: [stored("p1", "a", "10-01", 999)] };
    const plan = planBank(before, [row("r", "10-01", 999), row("r", "11-01", 999)], []);
    expect(plan.addCharges).toHaveLength(2);
    expect(plan.dropPurchases).toEqual(["p1"]);
  });

  it("gives new rows refs that are not already taken", () => {
    const before = { charges: [stored("c1", "2026-05-01:500.00:1", "05-01")], purchases: [] };
    const plan = planBank(before, [row("r", "05-01"), row("r", "05-01")], []);
    expect(plan.addCharges.map((c) => c.ref)).toEqual(["2026-05-01:500.00:2"]);
  });
});
