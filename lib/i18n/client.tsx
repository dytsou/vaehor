"use client";

import React, { createContext, useContext, useMemo } from "react";
import {
  createFormatter,
  createTranslator,
  type Messages,
  type Translator,
} from "./core";

interface I18nContextValue {
  locale: string;
  messages: Messages;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({
  locale,
  messages,
  children,
}: Readonly<{
  locale: string;
  messages: Messages;
  children: React.ReactNode;
}>) {
  const value = useMemo(() => ({ locale, messages }), [locale, messages]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

function useI18nContext(): I18nContextValue {
  const context = useContext(I18nContext);
  if (!context) {
    throw new Error("i18n hooks must be used inside <I18nProvider>.");
  }
  return context;
}

export function useTranslations(namespace?: string): Translator {
  const { messages } = useI18nContext();
  return useMemo(
    () => createTranslator({ messages, namespace }),
    [messages, namespace],
  );
}

export function useLocale(): string {
  return useI18nContext().locale;
}

export function useFormatter() {
  const { locale } = useI18nContext();
  return useMemo(() => createFormatter(locale), [locale]);
}
