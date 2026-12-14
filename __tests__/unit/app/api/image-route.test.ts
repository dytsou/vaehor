import { afterEach, describe, it, expect, vi } from "vitest";
import sharpFactory from "sharp";
import { NextRequest } from "next/server";

vi.mock("@/lib/api-middleware", () => ({
  createPublicRoute:
    (handler: (ctx: { request: Request }) => Promise<Response>) =>
    (request: Request) =>
      handler({ request }),
}));

import { GET } from "@/app/api/image/route";

// sharp's dual-package types resolve as unknown under the bundler; cast at the boundary.
const sharp = sharpFactory as unknown as (input: unknown) => {
  png: () => { toBuffer: () => Promise<Buffer> };
  metadata: () => Promise<{ width?: number; format?: string }>;
  toBuffer: () => Promise<Buffer>;
};

async function samplePng(width = 800, height = 600): Promise<Buffer> {
  return sharp({
    create: { width, height, channels: 3, background: "#ff0000" },
  })
    .png()
    .toBuffer();
}

function imageRequest(src: string, headers: Record<string, string> = {}) {
  const url = `http://localhost/api/image?url=${encodeURIComponent(src)}&w=384&q=75`;
  return new NextRequest(url, {
    headers: { accept: "image/webp,*/*", ...headers },
  });
}

const fetchMock = vi.fn<typeof fetch>();

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

function stubFetch(...responses: Response[]) {
  for (const response of responses) fetchMock.mockResolvedValueOnce(response);
  vi.stubGlobal("fetch", fetchMock);
}

describe("GET /api/image", () => {
  it("resizes a same-origin icon to the requested width as WebP", async () => {
    stubFetch(
      new Response(new Uint8Array(await samplePng()), {
        headers: { "content-type": "image/png" },
      }),
    );

    const response = await GET(imageRequest("/icons/icon-512.png"));

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/webp");
    expect(response.headers.get("cache-control")).toBe("private, max-age=3600");
    expect(response.headers.get("vary")).toBe("Accept");
    const output = Buffer.from(await response.arrayBuffer());
    const meta = await sharp(output).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.width).toBe(384);
  });

  it("forwards the caller's cookie only to same-origin sources", async () => {
    stubFetch(
      new Response(new Uint8Array(await samplePng()), {
        headers: { "content-type": "image/png" },
      }),
    );

    await GET(
      imageRequest("/api/download?fileId=local-storage:a.png", {
        cookie: "session=abc",
      }),
    );

    const [target, init] = fetchMock.mock.calls[0];
    expect(String(target)).toBe(
      "http://localhost/api/download?fileId=local-storage:a.png",
    );
    expect((init?.headers as Record<string, string>).cookie).toBe(
      "session=abc",
    );
  });

  it("fetches allow-listed remote photos without forwarding cookies", async () => {
    stubFetch(
      new Response(new Uint8Array(await samplePng()), {
        headers: { "content-type": "image/png" },
      }),
    );

    const response = await GET(
      imageRequest("https://image.tmdb.org/t/p/w185/poster.jpg", {
        cookie: "session=abc",
      }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("public, max-age=86400");
    const [, init] = fetchMock.mock.calls[0];
    expect((init?.headers as Record<string, string>).cookie).toBeUndefined();
  });

  it("refuses unlisted remote hosts without fetching", async () => {
    vi.stubGlobal("fetch", fetchMock);

    const response = await GET(imageRequest("https://evil.example/cat.png"));

    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("re-validates redirects and stops at a disallowed host", async () => {
    stubFetch(
      new Response(null, {
        status: 302,
        headers: { location: "https://evil.example/steal.png" },
      }),
    );

    const response = await GET(
      imageRequest("https://image.tmdb.org/t/p/w185/poster.jpg"),
    );

    expect(response.status).toBe(400);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("rejects non-raster content such as SVG", async () => {
    stubFetch(
      new Response("<svg></svg>", {
        headers: { "content-type": "image/svg+xml" },
      }),
    );

    const response = await GET(imageRequest("/icons/logo.svg"));

    expect(response.status).toBe(400);
  });

  it("passes upstream 404s through and maps other failures to 502", async () => {
    stubFetch(new Response("nope", { status: 404 }));
    expect(
      (await GET(imageRequest("https://image.tmdb.org/t/p/w185/missing.jpg")))
        .status,
    ).toBe(404);

    stubFetch(new Response("boom", { status: 500 }));
    expect(
      (await GET(imageRequest("https://image.tmdb.org/t/p/w185/broken.jpg")))
        .status,
    ).toBe(502);
  });

  it("returns 400 for malformed parameters", async () => {
    const response = await GET(
      new NextRequest(
        "http://localhost/api/image?url=%2Ficons%2Ficon-512.png&w=333&q=75",
      ),
    );
    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("keeps animated GIFs intact instead of flattening them", async () => {
    const gifBytes = Buffer.from("GIF89a-animated-placeholder");
    stubFetch(
      new Response(new Uint8Array(gifBytes), {
        headers: { "content-type": "image/gif" },
      }),
    );

    const response = await GET(imageRequest("/icons/anim.gif"));

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/gif");
    expect(Buffer.from(await response.arrayBuffer()).equals(gifBytes)).toBe(
      true,
    );
  });
});
