import { describe, expect, it } from "vitest";
import { isTransfer } from "./transfers";

const bank = (merchant: string, snippet: string) => ({ source: "bank", merchant, snippet, edited: false });
const mpesa = (snippet: string) => ({ source: "mpesa", merchant: "x", snippet, edited: false });
const me = "Jane Wanjiku";

describe("isTransfer", () => {
  it("leaves out bank money sent to a phone", () => {
    expect(isTransfer(bank("M-Pesa 254700000001", "254700000001/MPESA Payment to 254700000001"))).toBe(true);
  });
  it("leaves out money sent to the user's own accounts", () => {
    expect(isTransfer(bank("Jane Wanjiku Otieno", "00100000000001/x"), me)).toBe(true);
    expect(isTransfer(bank("J W Otieno", "J W OTIENO - KES ACC/Personal Transf"), me)).toBe(true);
    expect(isTransfer(bank("Unknown", "00100000000001/"), null)).toBe(true);
  });
  it("needs the full name to match, not one part of it", () => {
    expect(isTransfer(bank("Jane Boutique", "JANE BOUTIQUE PRCR1111"), me)).toBe(false);
    expect(isTransfer(bank("Jane Boutique", "JANE BOUTIQUE PRCR1111"), "Jane")).toBe(false);
  });
  it("leaves out loan repayments", () => {
    expect(isTransfer(bank("Bank Loan Repayment", "0010000000000107 -Debit From Payoff Source a/c"))).toBe(true);
  });
  it("keeps card payments, paybills and transfers with a stated purpose", () => {
    expect(isTransfer(bank("Apple", "APPLE.COM/BILL CORK 0627 225305PRCR1111"), me)).toBe(false);
    expect(isTransfer(bank("KPLC", "MPESA PAYBILL 888880 0700000001"), me)).toBe(false);
    expect(isTransfer(bank("M-Pesa 254700000001", "254700000001/Laundry"), me)).toBe(false);
    expect(isTransfer(bank("Account 02900000000001", "02900000000001/Goods and services"), me)).toBe(false);
  });
  it("leaves out M-Pesa deposits to a full bank account number, with or without spaces", () => {
    expect(isTransfer(mpesa("Pay Bill Online to 542542 - IM BANK C2B Acc. 0010 0000 0000 01"))).toBe(true);
    expect(isTransfer(mpesa("Pay Bill Online to 542542 - IM BANK C2B Acc. 00100000000001"))).toBe(true);
  });
  it("keeps shop tills on a bank paybill, and long account numbers elsewhere", () => {
    expect(isTransfer(mpesa("Pay Bill Online to 522533 - Lipa na KCB Acc. 8000001"))).toBe(false);
    expect(isTransfer(mpesa("Pay Bill Online to 888880 - KPLC PREPAID Acc. 37000000001"))).toBe(false);
    expect(isTransfer(mpesa("Merchant Payment Online to 110521 - Quick Mart"))).toBe(false);
  });
  it("counts a row once the user has said so", () => {
    expect(isTransfer({ ...bank("Jane Wanjiku", "00100000000001/"), edited: true }, me)).toBe(false);
  });
});
