import { describe, it, expect } from "vitest";
import {
  buildImageUrl,
  canOptimizeSource,
  isAllowedRemoteImageUrl,
  isAllowedSameOriginImagePath,
  isPassthroughSource,
  negotiateOutputFormat,
  parseImageRequest,
  pickAllowedWidth,
} from "@/lib/image/policy";

describe("image policy", () => {
  describe("pickAllowedWidth", () => {
    it("rounds up to the next allowed width and clamps to the largest", () => {
      expect(pickAllowedWidth(300)).toBe(384);
      expect(pickAllowedWidth(640)).toBe(640);
      expect(pickAllowedWidth(5000)).toBe(3840);
      expect(pickAllowedWidth(0)).toBe(16);
    });
  });

  describe("remote sources", () => {
    it("allows https hosts on the list and their subdomains", () => {
      expect(
        isAllowedRemoteImageUrl(
          new URL("https://lh3.googleusercontent.com/a=s320"),
        ),
      ).toBe(true);
      expect(
        isAllowedRemoteImageUrl(
          new URL("https://image.tmdb.org/t/p/w500/x.jpg"),
        ),
      ).toBe(true);
    });

    it("rejects lookalike hosts, http, credentials and non-default ports", () => {
      expect(
        isAllowedRemoteImageUrl(new URL("https://evilgoogleusercontent.com/x")),
      ).toBe(false);
      expect(
        isAllowedRemoteImageUrl(new URL("https://image.tmdb.org.evil.com/x")),
      ).toBe(false);
      expect(isAllowedRemoteImageUrl(new URL("http://image.tmdb.org/x"))).toBe(
        false,
      );
      expect(
        isAllowedRemoteImageUrl(new URL("https://user:pw@image.tmdb.org/x")),
      ).toBe(false);
      expect(
        isAllowedRemoteImageUrl(new URL("https://image.tmdb.org:8443/x")),
      ).toBe(false);
    });
  });

  describe("same-origin sources", () => {
    it("allows downloads and icons only", () => {
      expect(
        isAllowedSameOriginImagePath(
          "/api/download?fileId=local-storage:a.png",
        ),
      ).toBe(true);
      expect(isAllowedSameOriginImagePath("/icons/icon-512.png")).toBe(true);
    });

    it("rejects protocol-relative, traversal and other API paths", () => {
      expect(isAllowedSameOriginImagePath("//evil.com/x.png")).toBe(false);
      expect(isAllowedSameOriginImagePath("/icons/../api/admin/users")).toBe(
        false,
      );
      expect(isAllowedSameOriginImagePath("/api/files/stream?fileId=x")).toBe(
        false,
      );
      expect(isAllowedSameOriginImagePath("/icons\\..\\secret")).toBe(false);
    });
  });

  describe("canOptimizeSource", () => {
    it("passes SVG, data and blob sources through unchanged", () => {
      expect(isPassthroughSource("/icon.svg")).toBe(true);
      expect(isPassthroughSource("data:image/png;base64,AAAA")).toBe(true);
      expect(canOptimizeSource("/icon.svg")).toBe(false);
      expect(canOptimizeSource("blob:https://x/1")).toBe(false);
    });

    it("refuses unlisted remote hosts so they render as-is", () => {
      expect(canOptimizeSource("https://example.com/cat.jpg")).toBe(false);
      expect(canOptimizeSource("https://image.tmdb.org/t/p/w185/p.jpg")).toBe(
        true,
      );
    });
  });

  describe("buildImageUrl / parseImageRequest", () => {
    it("builds a URL that parses back to the same request", () => {
      const built = buildImageUrl({
        src: "https://lh3.googleusercontent.com/a=s320?x=1&y=2",
        width: 300,
        quality: 80,
      });
      const parsed = parseImageRequest(
        new URL(built, "http://localhost").searchParams,
      );
      expect(parsed).toEqual({
        src: "https://lh3.googleusercontent.com/a=s320?x=1&y=2",
        width: 384,
        quality: 80,
      });
    });

    it("defaults quality when the loader omits it", () => {
      const built = buildImageUrl({ src: "/icons/icon-512.png", width: 64 });
      expect(new URL(built, "http://x").searchParams.get("q")).toBe("75");
    });

    it("rejects malformed or out-of-range parameters", () => {
      const base = (overrides: Record<string, string>) => {
        const params = new URLSearchParams({
          url: "/icons/icon-512.png",
          w: "640",
          q: "75",
          ...overrides,
        });
        return parseImageRequest(params);
      };
      expect(base({ w: "333" })).toBeNull();
      expect(base({ w: "abc" })).toBeNull();
      expect(base({ q: "0" })).toBeNull();
      expect(base({ q: "101" })).toBeNull();
      expect(base({ url: "" })).toBeNull();
      expect(parseImageRequest(new URLSearchParams("w=640&q=75"))).toBeNull();
    });
  });

  it("negotiates AVIF only when the client accepts it", () => {
    expect(negotiateOutputFormat("image/avif,image/webp,*/*")).toBe(
      "image/avif",
    );
    expect(negotiateOutputFormat("image/webp,*/*")).toBe("image/webp");
    expect(negotiateOutputFormat(null)).toBe("image/webp");
  });
});
