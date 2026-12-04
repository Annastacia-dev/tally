import Anthropic from "@anthropic-ai/sdk";
import { prisma } from "./db";
import { anthropic, costUsd, hasClaude, type Usage } from "./extract";
import { convert } from "./money";
import { loadRates } from "./rates";
import { open } from "./secret-box";

// Whose Claude key reads a user's emails and statements:
//   own      the user's own Anthropic key. Never charged.
//   free     Tally's key, at no charge: demo accounts and emails in FREE_EMAILS.
//   credits  Tally's key, paid from the user's prepaid KES balance.
//   none     no key and no credits: Claude cannot be used until they add one.

export type Payer = "own" | "free" | "credits";
export type ClaudeAccess = { payer: Payer; client: Anthropic } | { payer: "none"; reason: string };

/** Price of one top-up, in KES. */
export const TOP_UP_KES = Number(process.env.TOP_UP_KES || 200);

export const NO_ACCESS_MESSAGE = `Add your own Anthropic API key, or top up KES ${TOP_UP_KES} in credits, to read with Claude.`;

function freeEmails() {
  return (process.env.FREE_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

type AccessUser = { id: string; email: string | null; isDemo: boolean; anthropicKeyEnc: string | null; creditKes: number };

/** Work out whose key pays for this user's next read. */
export async function claudeFor(userOrId: string | AccessUser): Promise<ClaudeAccess> {
  const user =
    typeof userOrId === "string"
      ? await prisma.user.findUniqueOrThrow({
          where: { id: userOrId },
          select: { id: true, email: true, isDemo: true, anthropicKeyEnc: true, creditKes: true },
        })
      : userOrId;

  if (user.anthropicKeyEnc) {
    const apiKey = open(user.anthropicKeyEnc);
    if (apiKey) return { payer: "own", client: new Anthropic({ apiKey }) };
    if (!hasClaude()) return { payer: "none", reason: "Your saved Anthropic key could not be read. Add it again." };
  }
  if (!hasClaude()) return { payer: "none", reason: NO_ACCESS_MESSAGE };
  if (user.isDemo || (user.email && freeEmails().includes(user.email.toLowerCase()))) return { payer: "free", client: anthropic() };
  if (user.creditKes > 0) return { payer: "credits", client: anthropic() };
  return { payer: "none", reason: NO_ACCESS_MESSAGE };
}

/** What a read cost in KES, as charged to credits (CREDIT_MARKUP scales it, default 1). */
export async function costKes(usage: Usage, model: string) {
  const usd = costUsd(usage, model);
  if (usd === null) return 0;
  await loadRates();
  return convert(usd, "USD", "KES") * Number(process.env.CREDIT_MARKUP || 1);
}

/** Take the cost of a read off the user's credits. Returns the amount charged. */
export async function charge(userId: string, payer: Payer, usage: Usage, model: string) {
  if (payer !== "credits") return 0;
  const kes = await costKes(usage, model);
  if (kes > 0) await prisma.user.update({ where: { id: userId }, data: { creditKes: { decrement: kes } } });
  return kes;
}
