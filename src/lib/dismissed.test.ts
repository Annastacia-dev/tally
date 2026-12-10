import { describe, expect, it } from "vitest";
import { dismissedPurchases } from "./dismissed";

const charge = (id: string, source: string, day: string, over = {}) => ({
  id,
  source,
  serviceName: "Java House",
  serviceKey: "java-house",
  amount: 480,
  currency: "KES",
  plan: null,
  chargedAt: new Date(`${day}T09:00:00Z`),
  snippet: "Merchant Payment Online to 100001 - Java House",
  subscriptionId: "s1",
  subscription: { name: "Coffee" },
  ...over,
});
const ids = (list: { id: string }[]) => list.map((p) => p.id).sort();

describe("dismissedPurchases", () => {
  it("turns each payment into a purchase, under the name the user gave it", () => {
    const out = dismissedPurchases([charge("a", "mpesa", "2026-01-30"), charge("b", "mpesa", "2026-03-07")]);
    expect(ids(out)).toEqual(["a", "b"]);
    expect(out[0]).toMatchObject({ merchant: "Coffee", amount: 480, subscriptionId: "s1" });
  });
  it("keeps two equal payments on one day from the same statement", () => {
    expect(ids(dismissedPurchases([charge("a", "mpesa", "2026-01-30"), charge("b", "mpesa", "2026-01-30")]))).toEqual(["a", "b"]);
  });
  it("counts a payment once when an email repeats the statement line", () => {
    expect(ids(dismissedPurchases([charge("mail", "email", "2026-01-30"), charge("line", "bank", "2026-01-31")]))).toEqual(["line"]);
    expect(dismissedPurchases([charge("a", "email", "2026-01-30"), charge("b", "email", "2026-01-30")])).toHaveLength(1);
  });
  it("leaves out transfers", () => {
    expect(dismissedPurchases([charge("a", "bank", "2026-01-30", { snippet: "254700000001/MPESA Payment to 254700000001" })])).toEqual([]);
  });
});
