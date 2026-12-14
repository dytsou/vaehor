/**
 * Source policy and URL contract for the app's image optimizer (`/api/image`).
 *
 * vinext's own `/_next/image` endpoint only serves local paths and its
 * `images.optimizer` hook is not invoked by the Node production server, so
 * `next/image` URLs are generated here instead (see components/common/Image.tsx).
 */

// Next.js defaults, identical to `images.deviceSizes` / `images.imageSizes`.
export const DEVICE_SIZES = [640, 750, 828, 1080, 1200, 1920, 2048, 3840];
export const IMAGE_SIZES = [16, 32, 48, 64, 96, 128, 256, 384];
export const ALLOWED_WIDTHS: readonly number[] = [
  ...DEVICE_SIZES,
  ...IMAGE_SIZES,
].toSorted((a, b) => a - b);
const ALLOWED_WIDTH_SET = new Set(ALLOWED_WIDTHS);
const LARGEST_ALLOWED_WIDTH = Math.max(...ALLOWED_WIDTHS);

export const DEFAULT_QUALITY = 75;
export const IMAGE_ROUTE = "/api/image";
export const MAX_SOURCE_URL_LENGTH = 2048;

/** Remote hosts we fetch from. Matches the domain itself or any subdomain. */
const REMOTE_HOST_SUFFIXES = [
  "googleusercontent.com",
  "drive.google.com",
  "images.unsplash.com",
  "image.tmdb.org",
] as const;

/** Same-origin sources that are safe to proxy (they carry the user's own cookies). */
const SAME_ORIGIN_EXACT_PATHS = new Set(["/api/download"]);
const SAME_ORIGIN_PREFIXES = ["/icons/"];

const PLACEHOLDER_ORIGIN = "https://same-origin.invalid";

export type ImageRequest = {
  src: string;
  width: number;
  quality: number;
};

/** Picks the smallest allowed width that covers `requested` (clamped to the largest). */
export function pickAllowedWidth(requested: number): number {
  return (
    ALLOWED_WIDTHS.find((width) => width >= requested) ?? LARGEST_ALLOWED_WIDTH
  );
}

export function isPassthroughSource(src: string): boolean {
  if (/^(data|blob):/i.test(src)) return true;
  const path = src.split(/[?#]/)[0];
  return /\.svg$/i.test(path);
}

export function isAllowedSameOriginImagePath(src: string): boolean {
  if (!src.startsWith("/") || src.startsWith("//") || src.includes("\\")) {
    return false;
  }
  const url = new URL(src, PLACEHOLDER_ORIGIN);
  if (url.origin !== PLACEHOLDER_ORIGIN) return false;

  const { pathname } = url;
  return (
    SAME_ORIGIN_EXACT_PATHS.has(pathname) ||
    SAME_ORIGIN_PREFIXES.some((prefix) => pathname.startsWith(prefix))
  );
}

export function isAllowedRemoteImageUrl(url: URL): boolean {
  if (url.protocol !== "https:") return false;
  if (url.username || url.password) return false;
  if (url.port && url.port !== "443") return false;

  const host = url.hostname.toLowerCase();
  return REMOTE_HOST_SUFFIXES.some(
    (suffix) => host === suffix || host.endsWith(`.${suffix}`),
  );
}

/** True when `src` may be served through `/api/image`; otherwise render it unchanged. */
export function canOptimizeSource(src: string): boolean {
  if (src.length > MAX_SOURCE_URL_LENGTH) return false;
  if (isPassthroughSource(src)) return false;
  if (src.startsWith("/")) return isAllowedSameOriginImagePath(src);
  try {
    return isAllowedRemoteImageUrl(new URL(src));
  } catch {
    return false;
  }
}

export function buildImageUrl({
  src,
  width,
  quality,
}: Readonly<{ src: string; width: number; quality?: number }>): string {
  const params = new URLSearchParams({
    url: src,
    w: String(pickAllowedWidth(width)),
    q: String(quality ?? DEFAULT_QUALITY),
  });
  return `${IMAGE_ROUTE}?${params.toString()}`;
}

/** Strict validation for requests reaching `/api/image`. Returns null when malformed. */
export function parseImageRequest(
  params: URLSearchParams,
): ImageRequest | null {
  const src = params.get("url");
  if (!src || src.length > MAX_SOURCE_URL_LENGTH) return null;

  const widthParam = params.get("w") ?? "";
  if (!/^\d+$/.test(widthParam)) return null;
  const width = Number(widthParam);
  if (!ALLOWED_WIDTH_SET.has(width)) return null;

  const qualityParam = params.get("q") ?? String(DEFAULT_QUALITY);
  if (!/^\d+$/.test(qualityParam)) return null;
  const quality = Number(qualityParam);
  if (quality < 1 || quality > 100) return null;

  return { src, width, quality };
}

/** AVIF when the client accepts it, otherwise WebP (supported by every browser we target). */
export function negotiateOutputFormat(
  accept: string | null,
): "image/avif" | "image/webp" {
  return accept?.includes("image/avif") ? "image/avif" : "image/webp";
}
