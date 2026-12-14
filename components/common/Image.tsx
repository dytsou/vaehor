import NextImage, { type ImageProps } from "next/image";
import { buildImageUrl, canOptimizeSource } from "@/lib/image/policy";

function optimizedLoader({
  src,
  width,
  quality,
}: Readonly<{ src: string; width: number; quality?: number }>): string {
  return buildImageUrl({ src, width, quality });
}

/**
 * `next/image` with the app's optimizer: local thumbnails and allow-listed remote
 * photos are resized and re-encoded through `/api/image`. Everything else
 * (SVG, data/blob URLs, unlisted hosts, explicit `unoptimized`) renders unchanged.
 */
export default function Image(props: ImageProps) {
  const { src, loader, unoptimized } = props;
  const optimize =
    !unoptimized &&
    !loader &&
    typeof src === "string" &&
    canOptimizeSource(src);

  return optimize ? (
    <NextImage {...props} loader={optimizedLoader} />
  ) : (
    <NextImage {...props} />
  );
}
