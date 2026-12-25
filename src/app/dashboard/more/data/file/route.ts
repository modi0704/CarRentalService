import { shopData } from "@/lib/export/data";
import { excelFile } from "@/lib/export/excel";
import { toManila } from "@/lib/date";
import { getShopEvenClosed } from "@/lib/shop/shop";

/** The owner's data as one Excel file. Also for a locked or closed shop. */
export async function GET() {
  const shop = await getShopEvenClosed();
  if (!shop.isOwner) return new Response("Only the shop owner can download this.", { status: 403 });
  const file = excelFile(await shopData());
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${shop.slug}-${toManila(new Date()).slice(0, 10)}.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  });
}
