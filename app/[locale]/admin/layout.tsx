"use client";

import { useEffect, Suspense } from "react";
import dynamic from "next/dynamic";
import { useAppStore } from "@/lib/store";
import { BulkActionBar } from "@/components/file-browser/BulkActionBar";
import Toast from "@/components/common/Toast";
import { AnimatePresence } from "framer-motion";
import { HardDrive } from "lucide-react";

import { useSession } from "@/lib/auth-client";
import { useTranslations } from "@/lib/i18n";

const Header = dynamic(() => import("@/components/layout/Header"), {
  ssr: false,
});
const DetailsPanel = dynamic(
  () => import("@/components/file-browser/DetailsPanel"),
  {
    ssr: false,
  },
);
const AppFooter = () => {
  const { dataUsage } = useAppStore();
  const currentYear = new Date().getFullYear();
  const t = useTranslations("Footer");
  return (
    <footer className="text-center py-6 text-sm text-muted-foreground border-t bg-background">
      <p className="mb-2">
        <HardDrive size={14} className="inline mr-2" />
        {t("dataUsage")} <span id="data-usage-value">{dataUsage.value}</span>
      </p>
      <p>
        &copy; 2025 {t("rightsReserved")}{" "}
        <a
          href="https://ifauzeee.vercel.app/"
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-foreground hover:text-primary"
        >
          Muhammad Ibnu Fauzi
        </a>
      </p>
      <p className="mt-1">
        &copy; {currentYear} {t("modificationsBy")}{" "}
        <a
          href="https://github.com/dytsou/vaehor"
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-foreground hover:text-primary"
        >
          dytsou
        </a>
      </p>
    </footer>
  );
};

export default function MainLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const {
    refreshKey,
    toasts,
    removeToast,
    fetchUser,
    fetchDataUsage,
    detailsFile,
    setDetailsFile,
    fetchPublicConfig,
  } = useAppStore();
  const { status } = useSession();

  useEffect(() => {
    fetchPublicConfig();

    if (status === "authenticated") {
      fetchUser();
      fetchDataUsage();
    }
  }, [status, fetchUser, fetchDataUsage, fetchPublicConfig, refreshKey]);

  return (
    <>
      <div
        id="app-container"
        className={`bg-background text-foreground min-h-screen flex flex-col`}
      >
        <Suspense fallback={<div className="h-16 bg-background" />}>
          <Header />
        </Suspense>
        <div className="container mx-auto px-4 max-w-7xl flex-grow">
          <main className="min-h-[50vh] mb-12">{children}</main>
        </div>

        <div
          id="toast-container"
          className="fixed bottom-6 right-6 z-[9999] flex flex-col gap-3"
        >
          <AnimatePresence>
            {toasts.map((toast) => (
              <Toast key={toast.id} toast={toast} onRemove={removeToast} />
            ))}
          </AnimatePresence>
        </div>

        <AppFooter />
      </div>
      <BulkActionBar />

      <AnimatePresence>
        {detailsFile && (
          <DetailsPanel
            file={detailsFile}
            onClose={() => setDetailsFile(null)}
          />
        )}
      </AnimatePresence>
    </>
  );
}
