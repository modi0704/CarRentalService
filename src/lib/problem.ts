/** Keeps the technical reason in our log and gives people a plain sentence. */
export function explain(error: { code?: string; message: string }) {
  console.error("Change failed:", error.code, error.message);
  return "Something went wrong on our side. Please try again.";
}
