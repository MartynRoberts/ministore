export const formatGBP = (value: number) => `£${Number(value).toFixed(2)}`;

export function formatMoney(minorUnits: number, currency = "GBP") {
  return new Intl.NumberFormat("en-GB", { style: "currency", currency }).format(minorUnits / 100);
}
