import {
  isAllowedRemoteImageUrl,
  isAllowedSameOriginImagePath,
} from "./policy";

const FETCH_TIMEOUT_MS = 10_000;
const MAX_REDIRECTS = 2;
const MAX_SOURCE_BYTES = 25 * 1024 * 1024;
const REDIRECT_STATUSES = [301, 302, 303, 307, 308];
const PASSTHROUGH_UPSTREAM_STATUSES = [401, 403, 404];

export class ImageSourceError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ImageSourceError";
  }
}

export type FetchedImageSource = {
  bytes: Buffer;
  contentType: string;
  sameOrigin: boolean;
};

/**
 * Fetches an image source after validating every hop against the source policy.
 * Cookies and authorization are forwarded only to same-origin hops, never to
 * remote hosts.
 */
export async function fetchImageSource(
  src: string,
  request: Request,
): Promise<FetchedImageSource> {
  const origin = new URL(request.url).origin;
  let target = src.startsWith("/") ? new URL(src, origin) : new URL(src);
  let redirectsLeft = MAX_REDIRECTS;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    for (;;) {
      const sameOrigin = target.origin === origin;
      const allowed = sameOrigin
        ? isAllowedSameOriginImagePath(`${target.pathname}${target.search}`)
        : isAllowedRemoteImageUrl(target);
      if (!allowed) {
        throw new ImageSourceError(400, "Image source is not allowed");
      }

      const headers: Record<string, string> = {
        "User-Agent": "vaehor-image-optimizer/1.0",
      };
      if (sameOrigin) {
        const cookie = request.headers.get("cookie");
        const authorization = request.headers.get("authorization");
        if (cookie) headers.cookie = cookie;
        if (authorization) headers.authorization = authorization;
      }

      const response = await fetch(target, {
        headers,
        redirect: "manual",
        signal: controller.signal,
      });

      if (REDIRECT_STATUSES.includes(response.status)) {
        const location = response.headers.get("location");
        await response.body?.cancel();
        if (!location || redirectsLeft <= 0) {
          throw new ImageSourceError(502, "Image source redirect failed");
        }
        redirectsLeft -= 1;
        target = new URL(location, target);
        continue;
      }

      if (!response.ok) {
        await response.body?.cancel();
        throw new ImageSourceError(
          PASSTHROUGH_UPSTREAM_STATUSES.includes(response.status)
            ? response.status
            : 502,
          "Image source unavailable",
        );
      }

      const contentType = (response.headers.get("content-type") ?? "")
        .split(";")[0]
        .trim()
        .toLowerCase();
      if (
        !contentType.startsWith("image/") ||
        contentType === "image/svg+xml"
      ) {
        await response.body?.cancel();
        throw new ImageSourceError(400, "Source is not a raster image");
      }

      const declaredLength = Number(
        response.headers.get("content-length") ?? 0,
      );
      if (declaredLength > MAX_SOURCE_BYTES) {
        await response.body?.cancel();
        throw new ImageSourceError(413, "Image source is too large");
      }

      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.length > MAX_SOURCE_BYTES) {
        throw new ImageSourceError(413, "Image source is too large");
      }

      return { bytes, contentType, sameOrigin };
    }
  } finally {
    clearTimeout(timeout);
  }
}
