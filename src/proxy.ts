import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { cookieOptions, supabaseKey, supabaseUrl } from "./lib/env";

/** Keeps the login fresh and sends people to the right side of the login page. */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(supabaseUrl(), supabaseKey(), {
    cookieOptions,
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(list, headers) {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
        for (const [key, value] of Object.entries(headers)) response.headers.set(key, value);
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const needsLogin = /^\/(dashboard|welcome|admin)(\/|$)/.test(request.nextUrl.pathname);
  if (Boolean(data) === needsLogin) return response;

  const redirect = NextResponse.redirect(new URL(data ? "/dashboard" : "/login", request.url));
  for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
  redirect.headers.set("Cache-Control", "private, no-store");
  return redirect;
}

export const config = {
  matcher: ["/dashboard/:path*", "/admin/:path*", "/welcome", "/login", "/signup", "/join", "/forgot-password"],
};
