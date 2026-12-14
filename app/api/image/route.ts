import { NextResponse } from "next/server";
import { createPublicRoute } from "@/lib/api-middleware";
import {
  negotiateOutputFormat,
  parseImageRequest,
  canOptimizeSource,
} from "@/lib/image/policy";
import { ImageSourceError, fetchImageSource } from "@/lib/image/source";
import { transformRaster } from "@/lib/image/transform";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = createPublicRoute(
  async ({ request }) => {
    const params = parseImageRequest(new URL(request.url).searchParams);
    if (!params || !canOptimizeSource(params.src)) {
      return new NextResponse("Bad Request", { status: 400 });
    }

    try {
      const source = await fetchImageSource(params.src, request);
      const cacheControl = source.sameOrigin
        ? "private, max-age=3600"
        : "public, max-age=86400";
      const commonHeaders = {
        "Cache-Control": cacheControl,
        Vary: "Accept",
        "X-Content-Type-Options": "nosniff",
      };

      // Animated GIFs are passed through so their frames survive.
      if (source.contentType === "image/gif") {
        return new NextResponse(new Uint8Array(source.bytes), {
          headers: { ...commonHeaders, "Content-Type": "image/gif" },
        });
      }

      const format = negotiateOutputFormat(request.headers.get("accept"));
      const output = await transformRaster(source.bytes, {
        width: params.width,
        quality: params.quality,
        format,
      });
      return new NextResponse(new Uint8Array(output), {
        headers: { ...commonHeaders, "Content-Type": format },
      });
    } catch (error) {
      if (error instanceof ImageSourceError) {
        return new NextResponse(error.message, { status: error.status });
      }
      console.error("Image optimization error:", error);
      return new NextResponse("Invalid image source", { status: 400 });
    }
  },
  { rateLimit: false },
);
