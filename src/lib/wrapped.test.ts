import { describe, expect, it } from "vitest";
import { cleanName, computeWrapped, dedupe, type WrapItem } from "./wrapped";

const TZ = "Africa/Nairobi";
const item = (o: Partial<Omit<WrapItem, "at">> & { at: string }): WrapItem => ({
  source: "mpesa",
  kind: "purchase",
  key: "shop",
  name: "Shop",
  amount: 100,
  category: "Shopping",
  tags: [],
  ...o,
  at: new Date(o.at),
});

describe("Wrapped", () => {
  it("counts a payment seen in two sources once", () => {
    const out = dedupe(
      [
        item({ source: "mpesa", key: "fibre", amount: 2999, at: "2026-03-05T08:00:00+03:00" }),
        item({ source: "email", key: "fibre", amount: 2999, at: "2026-03-05T20:00:00+03:00" }),
        item({ source: "email", key: "fibre", amount: 2999, at: "2026-04-05T08:00:00+03:00" }),
      ],
      TZ,
    );
    expect(out).toHaveLength(2);
  });

  it("ranks merchants, months, days and subscriptions", () => {
    const s = computeWrapped(
      [
        item({ kind: "subscription", key: "rent", name: "Landlord", amount: 13000, tags: ["Rent"], at: "2026-01-09T10:00:00+03:00" }),
        item({ kind: "subscription", key: "rent", name: "Landlord", amount: 13000, tags: ["Rent"], at: "2026-02-09T10:00:00+03:00" }),
        item({ key: "shop", name: "Shop", amount: 200, at: "2026-02-14T22:00:00+03:00" }),
        item({ key: "shop", name: "Shop", amount: 300, at: "2026-02-21T22:30:00+03:00" }),
        item({ key: "shop", name: "Shop", amount: 150, at: "2026-02-28T23:00:00+03:00" }),
        item({ source: "bank", key: "cafe", name: "Cafe", amount: 500, category: "Food & drink", at: "2026-03-02T21:15:00+03:00" }),
      ],
      { timeZone: TZ, days: 100 },
    )!;
    expect(s.total).toBe(27150);
    expect(s.count).toBe(6);
    expect(s.perDay).toBeCloseTo(271.5);
    expect(s.top[0]).toMatchObject({ name: "Landlord", total: 26000, count: 2 });
    expect(s.regular).toMatchObject({ name: "Shop", count: 3 });
    expect(s.busiestMonth).toMatchObject({ label: "Feb" });
    expect(s.quietestMonth).toMatchObject({ label: "Mar" });
    expect(s.favouriteDay).toMatchObject({ day: "Saturday", count: 3 });
    expect(s.timeOfDay).toMatchObject({ label: "night" });
    expect(s.subscriptions).toMatchObject({ total: 26000, count: 1 });
    expect(s.tags[0]).toMatchObject({ name: "Rent", total: 26000 });
    expect(s.categories[0]).toMatchObject({ name: "Shopping", total: 650 });
    expect(s.bySource.map((b) => b.source)).toEqual(["mpesa", "bank"]);
  });

  it("does not call the month still under way the quietest", () => {
    const s = computeWrapped(
      [
        item({ amount: 500, at: "2026-10-03T10:00:00+03:00" }),
        item({ key: "b", amount: 900, at: "2026-11-03T10:00:00+03:00" }),
        item({ key: "c", amount: 50, at: "2026-12-02T10:00:00+03:00" }),
      ],
      { timeZone: TZ, days: 340, openMonth: 11 },
    )!;
    expect(s.quietestMonth?.label).toBe("Oct");
  });

  it("drops M-Pesa account numbers from merchant names", () => {
    expect(cleanName("IM BANK C2B Acc. 0010 5877 7861")).toBe("IM BANK C2B");
    expect(cleanName("Sample Paybill Account")).toBe("Sample Paybill Account");
  });

  it("leaves Other out of the categories", () => {
    const s = computeWrapped(
      [item({ category: "Other", amount: 900, at: "2026-05-01T10:00:00+03:00" }), item({ key: "c", category: "Food & drink", at: "2026-05-02T10:00:00+03:00" })],
      { timeZone: TZ, days: 10 },
    )!;
    expect(s.categories.map((c) => c.name)).toEqual(["Food & drink"]);
  });

  it("returns nothing for a year with no payments", () => {
    expect(computeWrapped([], { timeZone: TZ, days: 365 })).toBeNull();
  });
});
