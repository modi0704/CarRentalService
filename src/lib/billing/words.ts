const ways: Record<string, string> = {
  gcash: "with GCash",
  paymaya: "with Maya",
  maya: "with Maya",
  card: "with card",
  qrph: "with QR Ph",
  bank: "by bank transfer",
  cash: "in cash",
};

/** ", with GCash". Nothing when we don't know. */
export const payWith = (method: string | null) => (method && ways[method] ? `, ${ways[method]}` : "");
