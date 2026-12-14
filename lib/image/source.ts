import {
  isAllowedRemoteImageUrl,
  isAllowedSameOriginImagePath,
} from "./policy";

const FETCH_TIMEOUT_MS = 10_000;
const MAX_REDIRECTS = 2;
const MAX_SOURCE_BYTES = 25 * 1024 * 1024;
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const PASSTHROUGH_UPSTREAM_STATUSES = new Set([401, 403, 404]);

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

type FetchContext = {
  request: Request;
  origin: string;
  signal: AbortSignal;
};

function resolveSource(src: string, origin: string): URL {
  return src.startsWith("/") ? new URL(src, origin) : new URL(src);
}

function isHopAllowed(target: URL, origin: string): boolean {
  return target.origin === origin
    ? isAllowedSameOriginImagePath(`${target.pathname}${target.search}`)
    : isAllowedRemoteImageUrl(target);
}

/** Cookies and authorization go to same-origin hops only, never to remote hosts. */
function buildRequestHeaders(
  request: Request,
  sameOrigin: boolean,
): Record<string, string> {
  const headers: Record<string, string> = {
    "User-Agent": "vaehor-image-optimizer/1.0",
  };
  if (!sameOrigin) return headers;

  const cookie = request.headers.get("cookie");
  const authorization = request.headers.get("authorization");
  if (cookie) headers.cookie = cookie;
  if (authorization) headers.authorization = authorization;
  return headers;
}

function tooLarge(): ImageSourceError {
  return new ImageSourceError(413, "Image source is too large");
}

function parseMediaType(response: Response): string {
  return (response.headers.get("content-type") ?? "")
    .split(";")[0]
    .trim()
    .toLowerCase();
}

function isRasterMediaType(mediaType: string): boolean {
  return mediaType.startsWith("image/") && mediaType !== "image/svg+xml";
}

async function nextRedirectTarget(
  response: Response,
  current: URL,
  redirectsUsed: number,
): Promise<URL> {
  const location = response.headers.get("location");
  await response.body?.cancel();
  if (!location || redirectsUsed >= MAX_REDIRECTS) {
    throw new ImageSourceError(502, "Image source redirect failed");
  }
  return new URL(location, current);
}

async function readBoundedBytes(response: Response): Promise<Buffer> {
  const declaredLength = Number(response.headers.get("content-length") ?? 0);
  if (declaredLength > MAX_SOURCE_BYTES) {
    await response.body?.cancel();
    throw tooLarge();
  }

  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > MAX_SOURCE_BYTES) throw tooLarge();
  return bytes;
}

async function readImageResponse(
  response: Response,
  sameOrigin: boolean,
): Promise<FetchedImageSource> {
  if (!response.ok) {
    await response.body?.cancel();
    const status = PASSTHROUGH_UPSTREAM_STATUSES.has(response.status)
      ? response.status
      : 502;
    throw new ImageSourceError(status, "Image source unavailable");
  }

  const contentType = parseMediaType(response);
  if (!isRasterMediaType(contentType)) {
    await response.body?.cancel();
    throw new ImageSourceError(400, "Source is not a raster image");
  }

  return {
    bytes: await readBoundedBytes(response),
    contentType,
    sameOrigin,
  };
}

/** Fetches one hop, following redirects by re-validating each target against the policy. */
async function fetchHop(
  target: URL,
  context: FetchContext,
  redirectsUsed: number,
): Promise<FetchedImageSource> {
  if (!isHopAllowed(target, context.origin)) {
    throw new ImageSourceError(400, "Image source is not allowed");
  }

  const sameOrigin = target.origin === context.origin;
  const response = await fetch(target, {
    headers: buildRequestHeaders(context.request, sameOrigin),
    redirect: "manual",
    signal: context.signal,
  });

  if (!REDIRECT_STATUSES.has(response.status)) {
    return readImageResponse(response, sameOrigin);
  }

  const next = await nextRedirectTarget(response, target, redirectsUsed);
  return fetchHop(next, context, redirectsUsed + 1);
}

/**
 * Fetches an image source after validating every hop against the source policy.
 * The whole chain (including the body read) shares one timeout.
 */
export async function fetchImageSource(
  src: string,
  request: Request,
): Promise<FetchedImageSource> {
  const origin = new URL(request.url).origin;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    return await fetchHop(
      resolveSource(src, origin),
      { request, origin, signal: controller.signal },
      0,
    );
  } finally {
    clearTimeout(timeout);
  }
}
