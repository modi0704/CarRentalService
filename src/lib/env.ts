import "server-only";

function need(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing setting: ${name}. See .env.example.`);
  return value;
}

export const supabaseUrl = () => need("SUPABASE_URL");
export const supabaseKey = () => need("SUPABASE_PUBLISHABLE_KEY");
/** Where this website lives, such as https://rentako.ph */
export const siteUrl = () => need("SITE_URL").replace(/\/$/, "");

/**
 * Can do everything in the database. Only where our own server has to be sure of something itself:
 * payments PayMongo reports, new reservations, logging in, and the daily clean-up.
 */
export const supabaseSecretKey = () => need("SUPABASE_SECRET_KEY");

/** Where shops pay for their plan. On a PC without a PayMongo account, tools/pretend-paymongo.mjs answers instead. */
export const payMongo = () => ({
  url: (process.env.PAYMONGO_API_URL || "https://api.paymongo.com").replace(/\/$/, ""),
  key: need("PAYMONGO_SECRET_KEY"),
  methods: (process.env.PAYMONGO_METHODS || "gcash,paymaya,card").split(",").map((one) => one.trim()),
});
export const payMongoWebhookSecret = () => need("PAYMONGO_WEBHOOK_SECRET");

/** Whoever starts the daily clean-up has to know this. */
export const cronSecret = () => need("CRON_SECRET");

/** Login cookies: page scripts can't read them, and online they need https. */
export const cookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  path: "/",
  secure: process.env.NODE_ENV === "production",
} as const;
