import "server-only";
import { supabaseUrl } from "../env";
import { pictureType } from "../picture-type";
import { explain } from "../problem";
import { createClient } from "./server";

/** Buckets anyone may look at. Renters' IDs and receipts are never in here. */
type PublicBucket = "shop-assets" | "vehicle-photos";

export const publicUrl = (bucket: PublicBucket, path: string) =>
  `${supabaseUrl()}/storage/v1/object/public/${bucket}/${path}`;

/** Every car photo also has a small copy next to it, for lists. */
export const smallCopy = (path: string) => path.replace(/\.\w+$/, "-small.jpg");

/** Saves a picture under a new name, so browsers may keep it for a year. */
export async function uploadPicture(
  bucket: PublicBucket,
  folder: string,
  name: string,
  file: File,
  small?: File,
): Promise<{ problem: string } | { path: string }> {
  const read = async (picture: File) => {
    const bytes = new Uint8Array(await picture.arrayBuffer());
    return { bytes, type: pictureType(bytes) };
  };
  const main = await read(file);
  const copy = small && (await read(small));
  if (!main.type || (copy && copy.type !== "jpg")) return { problem: "This file isn't a picture. Choose a JPG or PNG." };

  const path = `${folder}/${name}-${crypto.randomUUID()}.${main.type}`;
  const { storage } = await createClient();
  const save = async (to: string, { bytes, type }: typeof main) => {
    const { error } = await storage.from(bucket).upload(to, bytes, {
      contentType: type === "jpg" ? "image/jpeg" : `image/${type}`,
      cacheControl: "31536000",
    });
    return error;
  };
  const errors = await Promise.all([save(path, main), copy && save(smallCopy(path), copy)]);
  const error = errors.find(Boolean);
  if (!error) return { path };
  await removePictures(bucket, [path]);
  return { problem: explain(error) };
}

/** Removes the pictures and their small copies. */
export async function removePictures(bucket: PublicBucket, paths: string[]) {
  const { storage } = await createClient();
  const { error } = await storage.from(bucket).remove(paths.flatMap((path) => [path, smallCopy(path)]));
  if (error) explain(error); // nobody sees these files anymore, so a log line is enough
}
