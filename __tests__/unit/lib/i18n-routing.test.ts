import { describe, it, expect } from "vitest";
import { NextRequest } from "next/server";
import { localeRoutingMiddleware } from "@/lib/i18n/routing";

function request(
  path: string,
  init?: { cookie?: string; acceptLanguage?: string },
) {
  const headers = new Headers();
  if (init?.cookie) headers.set("cookie", `NEXT_LOCALE=${init.cookie}`);
  if (init?.acceptLanguage) headers.set("accept-language", init.acceptLanguage);
  return new NextRequest(`http://localhost${path}`, { headers });
}

describe("localeRoutingMiddleware", () => {
  it("redirects the root path to the default locale", () => {
    const response = localeRoutingMiddleware(request("/"));
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost/en");
  });

  it("keeps the path and query when adding the locale prefix", () => {
    const response = localeRoutingMiddleware(request("/folder/abc?page=2"));
    expect(response.headers.get("location")).toBe(
      "http://localhost/en/folder/abc?page=2",
    );
  });

  it("prefers the NEXT_LOCALE cookie over Accept-Language", () => {
    const response = localeRoutingMiddleware(
      request("/", { cookie: "zh-TW", acceptLanguage: "id-ID,id;q=0.9" }),
    );
    expect(response.headers.get("location")).toBe("http://localhost/zh-TW");
  });

  it("negotiates from Accept-Language by q-value and language family", () => {
    const response = localeRoutingMiddleware(
      request("/", { acceptLanguage: "fr;q=0.9, id-ID;q=0.8, en;q=0.5" }),
    );
    expect(response.headers.get("location")).toBe("http://localhost/id");

    const chinese = localeRoutingMiddleware(
      request("/", { acceptLanguage: "zh-HK" }),
    );
    expect(chinese.headers.get("location")).toBe("http://localhost/zh-TW");
  });

  it("passes prefixed paths through and syncs the locale cookie", () => {
    const response = localeRoutingMiddleware(request("/id/login"));
    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("set-cookie")).toContain("NEXT_LOCALE=id");
  });

  it("does not rewrite cookies when the prefix already matches", () => {
    const response = localeRoutingMiddleware(
      request("/en/login", { cookie: "en" }),
    );
    expect(response.headers.get("set-cookie")).toBeNull();
  });
});
