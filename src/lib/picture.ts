const sizes = {
  // Logos can be see-through, so not JPG.
  logo: { longest: 512, type: "image/webp" },
  photo: { longest: 1600, type: "image/jpeg" },
  /** For lists, so they stay light on mobile data. */
  small: { longest: 640, type: "image/jpeg" },
} as const;

/** Makes a picture smaller in the browser. Fails if the file isn't a picture. */
export async function shrink(file: Blob, kind: keyof typeof sizes) {
  const { longest, type } = sizes[kind];
  const picture = await createImageBitmap(file);
  const scale = Math.min(1, longest / Math.max(picture.width, picture.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(picture.width * scale));
  canvas.height = Math.max(1, Math.round(picture.height * scale));
  const draw = canvas.getContext("2d")!;
  if (type === "image/jpeg") {
    draw.fillStyle = "#fff";
    draw.fillRect(0, 0, canvas.width, canvas.height);
  }
  draw.imageSmoothingQuality = "high";
  draw.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  return new Promise<Blob>((done, fail) =>
    canvas.toBlob((blob) => (blob ? done(blob) : fail(new Error("Could not read the picture"))), type, 0.9),
  );
}
