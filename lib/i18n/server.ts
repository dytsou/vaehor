import en from "@/messages/en.json";
import id from "@/messages/id.json";
import zhTW from "@/messages/zh-TW.json";
import { DEFAULT_LOCALE, isLocale } from "@/lib/i18n-config";
import { createTranslator, type Messages, type Translator } from "./core";

const CATALOGS: Record<string, Messages> = { en, id, "zh-TW": zhTW };
const resolvedCache = new Map<string, Messages>();

function isPlainObject(value: unknown): value is Messages {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** Overlays `override` on `base`, so keys missing from a locale fall back to `base`. */
function mergeWithFallback(base: Messages, override: Messages): Messages {
  const merged: Messages = { ...base };
  for (const [key, value] of Object.entries(override)) {
    const current = merged[key];
    merged[key] =
      isPlainObject(value) && isPlainObject(current)
        ? mergeWithFallback(current, value)
        : value;
  }
  return merged;
}

export function getMessagesForLocale(locale: string): Messages {
  const key = isLocale(locale) ? locale : DEFAULT_LOCALE;
  const cached = resolvedCache.get(key);
  if (cached) return cached;

  const messages =
    key === DEFAULT_LOCALE
      ? CATALOGS[key]
      : mergeWithFallback(CATALOGS[DEFAULT_LOCALE], CATALOGS[key]);
  resolvedCache.set(key, messages);
  return messages;
}

export async function getMessages(options: {
  locale: string;
}): Promise<Messages> {
  return getMessagesForLocale(options.locale);
}

export async function getTranslations(options: {
  locale: string;
  namespace?: string;
}): Promise<Translator> {
  return createTranslator({
    messages: getMessagesForLocale(options.locale),
    namespace: options.namespace,
  });
}
