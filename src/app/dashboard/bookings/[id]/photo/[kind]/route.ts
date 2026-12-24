import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

/**
 * A renter's ID or receipt, for the shop's own team. Sends the browser to a link
 * that works for one minute, so there is never a lasting link to these files.
 */
export async function GET(_: Request, { params }: RouteContext<"/dashboard/bookings/[id]/photo/[kind]">) {
  const { id, kind } = await params;
  const none = new Response("Not found", { status: 404 });
  if (!z.uuid().safeParse(id).success || (kind !== "id" && kind !== "receipt")) return none;

  const supabase = await createClient();
  const { data: booking } = await supabase
    .from("bookings")
    .select("id_photo_path, receipt_photo_path")
    .eq("id", id)
    .maybeSingle();
  const [bucket, path] =
    kind === "id" ? ["renter-ids", booking?.id_photo_path] : ["receipts", booking?.receipt_photo_path];
  if (!path) return none;

  const { data: link } = await supabase.storage.from(bucket!).createSignedUrl(path, 60);
  if (!link) return none;
  return new Response(null, {
    status: 302,
    headers: { Location: link.signedUrl, "Cache-Control": "private, no-store" },
  });
}
