const whole = new Intl.NumberFormat("en-PH", { maximumFractionDigits: 0 });
const withCentavos = new Intl.NumberFormat("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** "₱3,600" or "₱1,250.50". Centavos only when there are any. */
export function formatPeso(amount: number) {
  const centavos = Math.round(Math.abs(amount) * 100);
  return `${amount < 0 ? "-" : ""}₱${(centavos % 100 ? withCentavos : whole).format(centavos / 100)}`;
}
