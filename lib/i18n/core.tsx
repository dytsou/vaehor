import React from "react";

/** Message catalog as loaded from messages/<locale>.json (nested objects of strings). */
export type Messages = Record<string, unknown>;

export type TranslateValues = Record<
  string,
  string | number | boolean | null | undefined
>;

export type RichTagRenderer = (chunks: React.ReactNode) => React.ReactNode;

export type RichValues = Record<
  string,
  RichTagRenderer | string | number | boolean | null | undefined
>;

export interface Translator {
  (key: string, values?: TranslateValues): string;
  rich(key: string, values?: RichValues): React.ReactNode;
}

const PLACEHOLDER = /\{([A-Za-z_][A-Za-z0-9_]*)\}/g;
const RICH_TAG = /<([A-Za-z][A-Za-z0-9_-]*)>([\s\S]*?)<\/\1>/;

function lookup(messages: Messages, path: string): string | undefined {
  let current: unknown = messages;
  for (const segment of path.split(".")) {
    if (current === null || typeof current !== "object") return undefined;
    current = (current as Record<string, unknown>)[segment];
  }
  return typeof current === "string" ? current : undefined;
}

/** Replaces `{name}` placeholders with primitive values; leaves unknown ones untouched. */
function interpolate(template: string, values?: TranslateValues): string {
  if (!values) return template;
  return template.replace(PLACEHOLDER, (match, name: string) => {
    const value = values[name];
    return value === undefined || value === null ? match : String(value);
  });
}

function renderRich(template: string, values: RichValues): React.ReactNode {
  const nodes: React.ReactNode[] = [];
  let index = 0;
  const push = (node: React.ReactNode) => {
    nodes.push(React.createElement(React.Fragment, { key: index++ }, node));
  };
  const pushText = (text: string) => {
    if (!text) return;
    push(interpolate(text, primitiveValues(values)));
  };

  let rest = template;
  for (;;) {
    const match = RICH_TAG.exec(rest);
    if (!match) break;
    const [full, tag, inner] = match;
    pushText(rest.slice(0, match.index));
    const renderer = values[tag];
    const children = renderRich(inner, values);
    push(typeof renderer === "function" ? renderer(children) : children);
    rest = rest.slice(match.index + full.length);
  }
  pushText(rest);

  return nodes.length === 1 ? nodes[0] : nodes;
}

function primitiveValues(values: RichValues): TranslateValues {
  const result: TranslateValues = {};
  for (const [name, value] of Object.entries(values)) {
    if (typeof value !== "function") result[name] = value;
  }
  return result;
}

/**
 * Creates a translator bound to one message catalog and an optional namespace.
 * Missing keys render as `namespace.key`, matching next-intl's behaviour.
 */
export function createTranslator({
  messages,
  namespace,
}: Readonly<{ messages: Messages; namespace?: string }>): Translator {
  const prefix = namespace ? `${namespace}.` : "";
  const find = (key: string) => lookup(messages, `${prefix}${key}`);

  const translate = ((key: string, values?: TranslateValues) => {
    const template = find(key);
    return template === undefined
      ? `${prefix}${key}`
      : interpolate(template, values);
  }) as Translator;

  translate.rich = (key: string, values: RichValues = {}) => {
    const template = find(key);
    return template === undefined
      ? `${prefix}${key}`
      : renderRich(template, values);
  };

  return translate;
}

export function createFormatter(locale: string) {
  return {
    dateTime: (
      value: Date | number | string,
      options?: Intl.DateTimeFormatOptions,
    ) => new Intl.DateTimeFormat(locale, options).format(new Date(value)),
    number: (value: number, options?: Intl.NumberFormatOptions) =>
      new Intl.NumberFormat(locale, options).format(value),
  };
}
