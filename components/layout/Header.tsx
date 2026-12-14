"use client";

import { useState, useEffect, Suspense, FC } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession, signOut, signIn } from "@/lib/auth-client";
import { notifyZeeMobileLogout } from "@/lib/mobile-bridge";
import { useTheme } from "next-themes";
import Image from "@/components/common/Image";
import {
  Sun,
  Moon,
  RefreshCw,
  Search as SearchIcon,
  Menu,
  LogIn,
  LogOut,
  ArrowLeft,
  GitBranch,
  Bell,
  PanelLeft,
  HelpCircle,
} from "lucide-react";
import { useAppStore } from "@/lib/store";
import Search from "@/components/features/Search";
import { AnimatePresence, motion, type Variants } from "framer-motion";
import { useTranslations } from "@/lib/i18n";
import LocaleSwitcher from "@/components/common/LocaleSwitcher";

const overlayVariants = {
  open: { opacity: 1 },
  closed: { opacity: 0 },
};

const navContainerVariants = {
  open: {
    transition: { staggerChildren: 0.05, delayChildren: 0.1 },
  },
  closed: {
    transition: { staggerChildren: 0.05, staggerDirection: -1 },
  },
};

const navItemVariants = {
  open: {
    y: 0,
    opacity: 1,
    transition: {
      duration: 0.2,
      ease: "easeOut",
    },
  },
  closed: {
    y: 10,
    opacity: 0,
    transition: {
      duration: 0.1,
    },
  },
} satisfies Variants;

interface MenuItem {
  id: string;
  label: string;
  icon: React.ElementType;
  href?: string;
  target?: string;
  rel?: string;
  onClick?: () => void;
}

interface MobileNavProps {
  menuItems: MenuItem[];
  publicShareLinkItems: string[];
  authButton: React.ReactNode;
  shareToken: string | null;
  onClose: () => void;
  createLink: (href: string) => string;
  localeSwitcher: React.ReactNode;
}

const MobileNav: FC<MobileNavProps> = ({
  menuItems,
  publicShareLinkItems,
  authButton,
  shareToken,
  onClose,
  createLink,
  localeSwitcher,
}) => {
  return (
    <motion.div
      className="fixed inset-0 z-40 bg-black/60 sm:hidden"
      variants={overlayVariants}
      initial="closed"
      animate="open"
      exit="closed"
      onClick={onClose}
      transition={{ duration: 0.2 }}
    >
      <motion.nav
        className="fixed inset-y-0 left-0 w-full max-w-xs bg-background flex flex-col p-6 shadow-xl overflow-y-auto"
        initial={{ x: "-100%" }}
        animate={{ x: "0%" }}
        exit={{ x: "-100%" }}
        transition={{ type: "tween", duration: 0.25, ease: "easeOut" }}
        onClick={(e) => e.stopPropagation()}
      >
        <motion.div
          className="flex flex-col gap-5 text-lg mt-4"
          variants={navContainerVariants}
          initial="closed"
          animate="open"
        >
          {menuItems
            .filter((item) => {
              if (shareToken) {
                return publicShareLinkItems.includes(item.id);
              }
              return true;
            })
            .map((item) => {
              const Icon = item.icon;
              const commonClasses =
                "flex items-center gap-4 hover:text-primary transition-colors font-medium py-1";
              return (
                <motion.div key={item.id} variants={navItemVariants}>
                  {"href" in item && item.href ? (
                    <a
                      href={item.target ? item.href : createLink(item.href)}
                      target={item.target}
                      rel={item.rel}
                      onClick={onClose}
                      className={commonClasses}
                    >
                      <Icon size={22} />
                      <span>{item.label}</span>
                    </a>
                  ) : (
                    "onClick" in item &&
                    typeof item.onClick === "function" && (
                      <button
                        type="button"
                        onClick={() => {
                          item.onClick!();
                          onClose();
                        }}
                        className={commonClasses}
                      >
                        <Icon size={22} />
                        <span>{item.label}</span>
                      </button>
                    )
                  )}
                </motion.div>
              );
            })}

          <motion.div
            variants={navItemVariants}
            className="pt-5 mt-2 border-t border-muted flex justify-between items-center"
          >
            {authButton}
            {localeSwitcher}
          </motion.div>
        </motion.div>
      </motion.nav>
    </motion.div>
  );
};

export default function Header() {
  const pathname = usePathname();
  const { data: session, status } = useSession();
  const triggerRefresh = useAppStore((state) => state.triggerRefresh);
  const shareToken = useAppStore((state) => state.shareToken);
  const notifications = useAppStore((state) => state.notifications);
  const toggleNotificationCenter = useAppStore(
    (state) => state.toggleNotificationCenter,
  );
  const toggleSidebar = useAppStore((state) => state.toggleSidebar);
  const appName = useAppStore((state) => state.appName);
  const logoUrl = useAppStore((state) => state.logoUrl);
  const { theme, setTheme } = useTheme();
  const [isSearchVisible, setIsSearchVisible] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const t = useTranslations("Header");

  const isSharePage = pathname?.startsWith("/share");
  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    const handleScroll = () => {
      const scrolled = window.scrollY > 10;
      if (scrolled !== isScrolled) {
        setIsScrolled(scrolled);
      }
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [isScrolled]);

  const handleRefresh = () => {
    triggerRefresh();
  };

  const menuItems: MenuItem[] = [
    {
      id: "theme",
      onClick: () => setTheme(theme === "dark" ? "light" : "dark"),
      icon: theme === "light" ? Moon : Sun,
      label: t("switchTheme"),
    },
    {
      id: "refresh",
      onClick: handleRefresh,
      icon: RefreshCw,
      label: t("refreshPage"),
    },
    {
      id: "github",
      href: "https://github.com/dytsou/vaehor",
      target: "_blank",
      rel: "noopener noreferrer",
      icon: GitBranch,
      label: t("github"),
    },
    {
      id: "tour",
      onClick: () => window.dispatchEvent(new Event("start-tour")),
      icon: HelpCircle,
      label: t("tour"),
    },
  ];

  const publicShareLinkItems = ["theme", "refresh", "github"];

  const handleLoginClick = () => {
    void signIn("google", { callbackUrl: window.location.href });
  };

  useEffect(() => {
    if (isMobileMenuOpen) {
      document.body.classList.add("mobile-menu-open");
    } else {
      document.body.classList.remove("mobile-menu-open");
    }
  }, [isMobileMenuOpen]);

  const authButton = (() => {
    if (status === "loading") {
      return <div className="w-24 h-9 bg-muted rounded-lg animate-pulse" />;
    }
    if (session?.user) {
      return (
        <button
          type="button"
          onClick={() => {
            notifyZeeMobileLogout();
            signOut({ callbackUrl: "/login" }).catch(() => {});
          }}
          title={t("logout")}
          className="p-2 rounded-lg hover:bg-accent"
        >
          <LogOut size={20} />
        </button>
      );
    }
    return (
      <button
        type="button"
        onClick={handleLoginClick}
        title={t("login")}
        className="flex items-center gap-2 sm:gap-4 hover:text-primary transition-colors w-full py-2"
      >
        <LogIn size={24} />
        <span>{t("login")}</span>
      </button>
    );
  })();

  const createLink = (baseHref: string) => {
    if (shareToken) {
      return `${baseHref}?share_token=${shareToken}`;
    }
    return baseHref;
  };

  const logoContent = (
    <>
      {logoUrl ? (
        <Image
          src={logoUrl}
          alt="Logo"
          width={32}
          height={32}
          className="w-8 h-8 mr-3 object-contain"
          unoptimized
        />
      ) : (
        <Image
          src="/icon.svg"
          alt=""
          width={32}
          height={32}
          className="w-8 h-8 mr-3 object-contain"
        />
      )}
      <span className="font-bold">{appName || "vaehor"}</span>
    </>
  );

  return (
    <>
      <header
        className={`top-0 z-30 w-full transition-colors duration-200 ${
          isScrolled
            ? "border-b border-border bg-background shadow-sm"
            : "border-b border-transparent bg-background"
        }`}
      >
        <div className="container max-w-full px-4 h-16 flex items-center gap-3">
          <div className="flex items-center gap-3 shrink-0">
            {!isSharePage && !shareToken && (
              <button
                type="button"
                id="header-sidebar-toggle"
                onClick={toggleSidebar}
                className="p-2 rounded-md hover:bg-accent text-muted-foreground hover:text-foreground"
              >
                <PanelLeft size={20} />
              </button>
            )}
            {!shareToken ? (
              <Link href="/" title={t("backToHome")} className="shrink-0">
                <h1 className="text-xl font-bold flex items-center cursor-pointer">
                  {logoContent}
                </h1>
              </Link>
            ) : (
              <h1
                className="text-xl font-bold flex items-center shrink-0 cursor-default"
                title={appName}
              >
                {logoContent}
              </h1>
            )}
          </div>

          <div
            className="hidden sm:block flex-1 min-w-0 px-4"
            id="header-search-bar"
          >
            <div className="w-full max-w-xl mx-auto min-w-0">
              <Suspense
                fallback={
                  <div className="w-full h-10 bg-muted rounded-lg animate-pulse" />
                }
              >
                <Search />
              </Suspense>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:flex items-center gap-2">
              {shareToken ? (
                <>
                  {menuItems
                    .filter((item) => publicShareLinkItems.includes(item.id))
                    .map((item) => {
                      const Icon = item.icon;
                      return "href" in item && item.href ? (
                        <a
                          key={item.id}
                          href={item.target ? item.href : createLink(item.href)}
                          target={item.target}
                          rel={item.rel}
                          title={item.label}
                          className="p-2 rounded-lg hover:bg-accent"
                        >
                          <Icon size={20} />
                        </a>
                      ) : (
                        "onClick" in item &&
                          typeof item.onClick === "function" && (
                            <button
                              type="button"
                              key={item.id}
                              onClick={item.onClick}
                              title={item.label}
                              className="p-2 rounded-lg hover:bg-accent"
                            >
                              <Icon size={20} />
                            </button>
                          )
                      );
                    })}
                  {authButton}
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={toggleNotificationCenter}
                    className="p-2 rounded-lg hover:bg-accent relative"
                    title={t("notifications")}
                    id="header-notifications-btn"
                  >
                    <Bell size={20} />
                    {unreadCount > 0 && (
                      <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 bg-red-500 rounded-full border-2 border-background"></span>
                    )}
                  </button>
                  {menuItems.map((item) => {
                    const Icon = item.icon;
                    return "href" in item && item.href ? (
                      <a
                        key={item.id}
                        id={`header-btn-${item.id}`}
                        href={item.href}
                        target={item.target}
                        rel={item.rel}
                        title={item.label}
                        className="p-2 rounded-lg hover:bg-accent"
                      >
                        <Icon size={20} />
                      </a>
                    ) : (
                      "onClick" in item &&
                        typeof item.onClick === "function" && (
                          <button
                            type="button"
                            key={item.id}
                            id={`header-btn-${item.id}`}
                            onClick={item.onClick}
                            title={item.label}
                            className="p-2 rounded-lg hover:bg-accent"
                          >
                            <Icon size={20} />
                          </button>
                        )
                    );
                  })}
                  {authButton}
                  <LocaleSwitcher />
                </>
              )}
            </div>

            <div className="flex items-center gap-2 sm:hidden">
              <button
                type="button"
                id="header-mobile-notifications"
                onClick={toggleNotificationCenter}
                className="p-2 rounded-lg hover:bg-accent relative z-50"
              >
                <Bell size={20} />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 bg-red-500 rounded-full border-2 border-background"></span>
                )}
              </button>
              <button
                type="button"
                id="header-mobile-search"
                onClick={() => setIsSearchVisible(!isSearchVisible)}
                title={t("search")}
                className="p-2 rounded-lg hover:bg-accent z-50"
              >
                {isSearchVisible ? (
                  <ArrowLeft size={20} />
                ) : (
                  <SearchIcon size={20} />
                )}
              </button>
              <button
                type="button"
                id="header-mobile-menu"
                onClick={() => setIsMobileMenuOpen(true)}
                className="p-2 rounded-lg hover:bg-accent z-50"
                title={t("menu")}
              >
                <Menu size={20} />
              </button>
            </div>
          </div>
        </div>
      </header>

      {isSearchVisible && (
        <div className="mt-4 sm:hidden px-4 pb-4 border-b border-border bg-background">
          <Suspense fallback={null}>
            <Search onSearchClose={() => setIsSearchVisible(false)} />
          </Suspense>
        </div>
      )}

      <AnimatePresence>
        {isMobileMenuOpen && (
          <MobileNav
            menuItems={menuItems}
            publicShareLinkItems={publicShareLinkItems}
            authButton={authButton}
            shareToken={shareToken}
            onClose={() => setIsMobileMenuOpen(false)}
            createLink={createLink}
            localeSwitcher={<LocaleSwitcher />}
          />
        )}
      </AnimatePresence>
    </>
  );
}
