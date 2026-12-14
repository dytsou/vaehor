import sharpFactory from "sharp";

type SharpPipeline = {
  rotate: () => SharpPipeline;
  resize: (options: {
    width: number;
    withoutEnlargement: boolean;
  }) => SharpPipeline;
  avif: (options: { quality: number }) => { toBuffer: () => Promise<Buffer> };
  webp: (options: { quality: number }) => { toBuffer: () => Promise<Buffer> };
};

// sharp's dual-package types resolve as unknown under the bundler; cast at the boundary.
const sharp = sharpFactory as unknown as (
  input: Buffer,
  options: { failOn: "none" },
) => SharpPipeline;

export type OutputFormat = "image/avif" | "image/webp";

/**
 * Resizes (never enlarges) and re-encodes a raster image. EXIF orientation is
 * applied so the output renders upright without client-side rotation.
 */
export async function transformRaster(
  bytes: Buffer,
  {
    width,
    quality,
    format,
  }: Readonly<{
    width: number;
    quality: number;
    format: OutputFormat;
  }>,
): Promise<Buffer> {
  const pipeline = sharp(bytes, { failOn: "none" })
    .rotate()
    .resize({ width, withoutEnlargement: true });

  return format === "image/avif"
    ? pipeline.avif({ quality }).toBuffer()
    : pipeline.webp({ quality }).toBuffer();
}
