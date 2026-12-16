const BAHT = new Intl.NumberFormat("th-TH", { style: "currency", currency: "THB", currencyDisplay: "narrowSymbol", minimumFractionDigits: 0, maximumFractionDigits: 2 });

/** ฿1,799 or ฿1,274.25 – decimals only when present. */
export function formatBaht(n: number): string {
  return BAHT.format(n).replace(/\s/g, "");
}
