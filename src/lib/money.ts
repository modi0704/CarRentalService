const peso = new Intl.NumberFormat("en-PH", { maximumFractionDigits: 2 });

/** "₱3,600". Centavos only when there are any. */
export const formatPeso = (amount: number) => `${amount < 0 ? "-" : ""}₱${peso.format(Math.abs(amount))}`;
