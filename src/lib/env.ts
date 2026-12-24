import "server-only";

function need(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing setting: ${name}. See .env.example.`);
  return value;
}

export const supabaseUrl = () => need("SUPABASE_URL");
export const supabaseKey = () => need("SUPABASE_PUBLISHABLE_KEY");

/** Login cookies: page scripts can't read them, and online they need https. */
export const cookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  path: "/",
  secure: process.env.NODE_ENV === "production",
} as const;
