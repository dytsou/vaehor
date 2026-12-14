import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, it, expect } from "vitest";
import { createTranslator, createFormatter } from "@/lib/i18n/core";
import { getMessagesForLocale } from "@/lib/i18n/server";
import en from "@/messages/en.json";

function leafKeys(node: unknown, prefix = ""): string[] {
  if (node === null || typeof node !== "object") return [prefix];
  return Object.entries(node).flatMap(([key, value]) =>
    leafKeys(value, prefix ? `${prefix}.${key}` : key),
  );
}

describe("i18n core translator", () => {
  const messages = {
    Demo: {
      greeting: "Hello {name}, you have {count} files",
      rich: "Read the <link>guide</link> and <b>act</b> now",
    },
  };

  it("interpolates {placeholders} and leaves unknown ones untouched", () => {
    const t = createTranslator({ messages, namespace: "Demo" });
    expect(t("greeting", { name: "Ana", count: 3 })).toBe(
      "Hello Ana, you have 3 files",
    );
    expect(t("greeting", { name: "Ana" })).toBe(
      "Hello Ana, you have {count} files",
    );
  });

  it("returns the namespaced key when a message is missing", () => {
    const t = createTranslator({ messages, namespace: "Demo" });
    expect(t("doesNotExist")).toBe("Demo.doesNotExist");
  });

  it("renders rich tags through the provided renderers", () => {
    const t = createTranslator({ messages, namespace: "Demo" });
    const markup = renderToStaticMarkup(
      <>
        {t.rich("rich", {
          link: (chunks) => <a href="/guide">{chunks}</a>,
          b: (chunks) => <strong>{chunks}</strong>,
        })}
      </>,
    );
    expect(markup).toBe(
      'Read the <a href="/guide">guide</a> and <strong>act</strong> now',
    );
  });

  it("falls back to plain children for tags without a renderer", () => {
    const t = createTranslator({ messages, namespace: "Demo" });
    const markup = renderToStaticMarkup(<>{t.rich("rich", {})}</>);
    expect(markup).toBe("Read the guide and act now");
  });

  it("formats dates and numbers with the given locale", () => {
    const format = createFormatter("en");
    expect(format.number(1234.5)).toBe("1,234.5");
    expect(
      format.dateTime(new Date("2026-01-02T00:00:00Z"), {
        year: "numeric",
        timeZone: "UTC",
      }),
    ).toBe("2026");
  });
});

describe("locale catalogs", () => {
  it("fills keys missing from zh-TW with the English message", () => {
    const zh = getMessagesForLocale("zh-TW");
    for (const key of leafKeys(en)) {
      const value = key
        .split(".")
        .reduce<unknown>(
          (node, segment) =>
            node && typeof node === "object"
              ? (node as Record<string, unknown>)[segment]
              : undefined,
          zh,
        );
      expect(typeof value, key).toBe("string");
    }
  });

  it("returns the default catalog for unknown locales", () => {
    expect(getMessagesForLocale("xx")).toBe(getMessagesForLocale("en"));
  });
});
