import { describe, expect, it } from "vitest";
import { matchesSearch } from "./purchase-search";

const p = { merchant: "Quick Mart Donhom", item: "Groceries", category: "Shopping", sourceLabel: "M-Pesa", amount: 3732.6, dayLabel: "4 Dec", monthLabel: "December 2026" };

describe("matchesSearch", () => {
  it("matches everything when empty", () => {
    expect(matchesSearch(p, "")).toBe(true);
    expect(matchesSearch(p, "  ")).toBe(true);
  });
  it("finds by merchant, item, category, source and month, in any case", () => {
    for (const q of ["quick", "GROCER", "shopping", "m-pesa", "december", "4 dec"]) expect(matchesSearch(p, q)).toBe(true);
  });
  it("finds the amount as shown, with or without the comma", () => {
    for (const q of ["3,733", "3733", "3732.6"]) expect(matchesSearch(p, q)).toBe(true);
  });
  it("needs every word to match", () => {
    expect(matchesSearch(p, "mart december")).toBe(true);
    expect(matchesSearch(p, "mart november")).toBe(false);
  });
});
