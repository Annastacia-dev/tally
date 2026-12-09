// Works out what a statement upload adds to what is already stored, so the
// same payment read from two statements (Jan to Nov, then Jan to Dec) is kept
// once.
//
// M-Pesa rows carry a receipt number, so they match exactly. Bank rows have no
// such number, and the payee name comes from Claude, which can word it
// differently on a second read. So bank rows are matched by day and amount:
// if the store already holds two KES 500 payments on 3 March, a statement
// with two of them adds nothing, and one with three adds one.
//
// A payment first stored as a one-off purchase can turn out to be recurring
// once a longer statement shows it repeating. It then moves from purchases to
// charges instead of being kept in both.

export type Incoming = { ref: string; at: Date; amount: number };
export type Stored = { id: string; ref: string; at: Date; amount: number };

export type Plan<C extends Incoming, P extends Incoming> = {
  addCharges: C[];
  addPurchases: P[];
  /** Purchases now covered by a charge: delete them. */
  dropPurchases: string[];
};

/** The day and amount a bank row is matched on. */
export const slotOf = (r: { at: Date; amount: number }) => `${r.at.toISOString().slice(0, 10)}:${r.amount.toFixed(2)}`;

export function planMpesa<C extends Incoming, P extends Incoming>(
  stored: { charges: Stored[]; purchases: Stored[] },
  charges: C[],
  purchases: P[],
): Plan<C, P> {
  const haveCharge = new Set(stored.charges.map((c) => c.ref));
  const chargeRefs = new Set(charges.map((c) => c.ref));
  const havePurchase = new Set(stored.purchases.map((p) => p.ref));
  const addCharges = uniqueBy(charges.filter((c) => !haveCharge.has(c.ref)));
  const dropPurchases = stored.purchases.filter((p) => chargeRefs.has(p.ref) || haveCharge.has(p.ref)).map((p) => p.id);
  const addPurchases = uniqueBy(
    purchases.filter((p) => !havePurchase.has(p.ref) && !haveCharge.has(p.ref) && !chargeRefs.has(p.ref)),
  );
  return { addCharges, addPurchases, dropPurchases };
}

export function planBank<C extends Incoming, P extends Incoming>(
  stored: { charges: Stored[]; purchases: Stored[] },
  charges: C[],
  purchases: P[],
): Plan<C, P> {
  const group = <T extends { at: Date; amount: number }>(rows: T[]) => {
    const m = new Map<string, T[]>();
    for (const r of rows) m.set(slotOf(r), [...(m.get(slotOf(r)) ?? []), r]);
    return m;
  };
  const sc = group(stored.charges);
  const sp = group(stored.purchases);
  const ic = group(charges);
  const ip = group(purchases);
  const plan: Plan<C, P> = { addCharges: [], addPurchases: [], dropPurchases: [] };
  // Refs only need to be unique per day and amount, so number them after the ones in use.
  const usedCharge = new Set(stored.charges.map((c) => c.ref));
  const usedPurchase = new Set(stored.purchases.map((p) => p.ref));
  const fresh = (slot: string, used: Set<string>) => {
    for (let n = 1; ; n++) {
      const ref = `${slot}:${n}`;
      if (!used.has(ref)) {
        used.add(ref);
        return ref;
      }
    }
  };

  for (const slot of new Set([...ic.keys(), ...ip.keys()])) {
    const C = sc.get(slot)?.length ?? 0;
    const P = sp.get(slot)?.length ?? 0;
    const inC = ic.get(slot) ?? [];
    const inP = ip.get(slot) ?? [];
    // Keep the larger count of payments on this day, and as many of them
    // recurring as either side says.
    const charged = Math.max(C, inC.length);
    const total = Math.max(C + P, inC.length + inP.length);
    const bought = total - charged;
    for (const c of inC.slice(0, charged - C)) plan.addCharges.push({ ...c, ref: fresh(slot, usedCharge) });
    if (bought < P) plan.dropPurchases.push(...sp.get(slot)!.slice(0, P - bought).map((p) => p.id));
    for (const p of inP.slice(0, Math.max(0, bought - P))) plan.addPurchases.push({ ...p, ref: fresh(slot, usedPurchase) });
  }
  return plan;
}

function uniqueBy<T extends { ref: string }>(rows: T[]): T[] {
  const seen = new Set<string>();
  return rows.filter((r) => !seen.has(r.ref) && seen.add(r.ref));
}
