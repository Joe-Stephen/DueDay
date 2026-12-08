const inrIntegerFormatter = new Intl.NumberFormat("en-IN", {
  maximumFractionDigits: 0,
});

export interface FormatInrOptions {
  showDecimals?: boolean;
}

export function formatInr(paise: number, options: FormatInrOptions = {}): string {
  if (!Number.isSafeInteger(paise)) {
    throw new RangeError(`paise must be a safe integer, got ${paise}`);
  }

  const sign = paise < 0 ? "-" : "";
  const absPaise = Math.abs(paise);
  const rupees = Math.trunc(absPaise / 100);
  const remainderPaise = absPaise % 100;

  const formattedRupees = inrIntegerFormatter.format(rupees);
  const shouldShowDecimals = options.showDecimals === true || remainderPaise !== 0;

  if (!shouldShowDecimals) {
    return `${sign}₹${formattedRupees}`;
  }

  return `${sign}₹${formattedRupees}.${String(remainderPaise).padStart(2, "0")}`;
}
