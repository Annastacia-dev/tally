export type Searchable = {
  merchant: string;
  item: string | null;
  category: string;
  sourceLabel: string;
  amount: number;
  dayLabel: string; // "4 Dec"
  monthLabel: string; // "December 2026"
};

/** Lower case, with commas inside numbers dropped, so "3,733" finds 3733. */
const plain = (s: string) => s.toLowerCase().replace(/(\d),(?=\d)/g, "$1");

/** True when every word typed appears somewhere in the purchase. An empty search matches all. */
export function matchesSearch(p: Searchable, query: string): boolean {
  const text = plain([p.merchant, p.item ?? "", p.category, p.sourceLabel, p.dayLabel, p.monthLabel, String(p.amount), String(Math.round(p.amount))].join(" "));
  return plain(query).split(/\s+/).every((word) => text.includes(word));
}
