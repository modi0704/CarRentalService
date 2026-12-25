const ways: Record<string, string> = { gcash: "GCash", paymaya: "Maya", card: "card", qrph: "QR Ph" };

/** ", with GCash". Nothing when we don't know. */
export const payWith = (method: string | null) => (method && ways[method] ? `, with ${ways[method]}` : "");
