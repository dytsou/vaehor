import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import Image from "@/components/common/Image";
import { ALLOWED_WIDTHS } from "@/lib/image/policy";

function srcOf(markup: string): string {
  const match = /src="([^"]*)"/.exec(markup);
  return match ? decodeURIComponent(match[1].replace(/&amp;/g, "&")) : "";
}

describe("components/common/Image", () => {
  it("routes local raster images through /api/image at an allowed width", () => {
    const markup = renderToStaticMarkup(
      <Image src="/icons/icon-512.png" alt="icon" width={300} height={300} />,
    );
    expect(srcOf(markup)).toContain("/api/image?url=/icons/icon-512.png");
    const width = Number(
      new URL(srcOf(markup), "http://x").searchParams.get("w"),
    );
    expect(ALLOWED_WIDTHS).toContain(width);
    expect(width).toBeGreaterThanOrEqual(300);
  });

  it("routes allow-listed remote photos through /api/image", () => {
    const markup = renderToStaticMarkup(
      <Image
        src="https://image.tmdb.org/t/p/w185/poster.jpg"
        alt="poster"
        width={185}
        height={278}
      />,
    );
    expect(srcOf(markup)).toContain(
      "/api/image?url=https://image.tmdb.org/t/p/w185/poster.jpg",
    );
  });

  it("leaves SVG icons untouched", () => {
    const markup = renderToStaticMarkup(
      <Image src="/icon.svg" alt="logo" width={32} height={32} />,
    );
    expect(srcOf(markup)).toBe("/icon.svg");
  });

  it("respects an explicit unoptimized flag", () => {
    const markup = renderToStaticMarkup(
      <Image
        src="/icons/icon-512.png"
        alt="raw"
        width={256}
        height={256}
        unoptimized
      />,
    );
    expect(srcOf(markup)).toBe("/icons/icon-512.png");
  });

  it("leaves unlisted remote hosts unchanged", () => {
    const markup = renderToStaticMarkup(
      <Image
        src="https://example.com/cat.jpg"
        alt="cat"
        width={256}
        height={256}
      />,
    );
    expect(srcOf(markup)).toBe("https://example.com/cat.jpg");
  });
});
