"use client";

import React, { useEffect, useRef } from "react";
import {
  Share2,
  Upload,
  CheckSquare,
  LayoutTemplate,
  UploadCloud,
  Clock,
  Home,
  AlignJustify,
  StretchHorizontal,
  ArrowDownUp,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/lib/store";
import ViewToggle from "@/components/file-browser/ViewToggle";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useTranslations } from "@/lib/i18n";
import { BreadcrumbDropdown } from "./BreadcrumbDropdown";

interface FileBrowserHeaderProps {
  history: { id: string; name: string }[];
  shareToken: string | null;
  isAdmin: boolean;
  canScheduleUploads: boolean;
  isBulkMode: boolean;
  view: "list" | "grid" | "gallery";
  dragOverBreadcrumb: string | null;
  onBreadcrumbClick: (id: string) => void;
  onBreadcrumbDragOver: (e: React.DragEvent, id: string) => void;
  onBreadcrumbDragLeave: (e: React.DragEvent) => void;
  onBreadcrumbDrop: (e: React.DragEvent, folder: { id: string }) => void;
  onUploadClick: () => void;
  onScheduleUploadsClick: () => void;
  onShareFolderClick: () => void;
  onToggleBulkMode: () => void;
  onSetView: (view: "list" | "grid" | "gallery") => void;
  onRequestFileClick: () => void;
  sort: { key: string; order: "asc" | "desc" };
  onSortChange: (key: "name" | "size" | "modifiedTime") => void;
  onPrefetchFolder?: (id: string) => void;
}

export default function FileBrowserHeader({
  history,
  shareToken,
  isAdmin,
  canScheduleUploads,
  isBulkMode,
  view,
  dragOverBreadcrumb,
  onBreadcrumbClick,
  onBreadcrumbDragOver,
  onBreadcrumbDragLeave,
  onBreadcrumbDrop,
  onUploadClick,
  onScheduleUploadsClick,
  onShareFolderClick,
  onToggleBulkMode,
  onSetView,
  onRequestFileClick,
  sort,
  onSortChange,
  onPrefetchFolder,
}: Readonly<FileBrowserHeaderProps>) {
  const navRef = useRef<HTMLElement>(null);
  const { density, setDensity } = useAppStore();
  const t = useTranslations("FileBrowser");

  const showAdminActions = !shareToken && isAdmin;
  const showScheduleAction = !shareToken && canScheduleUploads;
  const sortLabels = {
    name: t("sortName"),
    modifiedTime: t("sortDate"),
    size: t("sortSize"),
  };

  useEffect(() => {
    if (navRef.current) {
      navRef.current.scrollLeft = navRef.current.scrollWidth;
    }
  }, [history]);

  return (
    <div
      className={cn(
        "flex gap-x-2 gap-y-4 py-0 transition-all duration-300",
        showAdminActions
          ? "flex-col md:flex-row md:items-center justify-between"
          : "flex-row items-center justify-between",
      )}
    >
      <nav
        ref={navRef}
        className={cn(
          "flex items-center gap-0 overflow-x-auto whitespace-nowrap no-scrollbar px-1 py-0 mask-gradient-right",
          showAdminActions
            ? "w-full md:flex-1 md:min-w-0 md:pr-4"
            : "flex-1 min-w-0 pr-4",
        )}
      >
        {history.map((folder, index) => {
          const isLast = index === history.length - 1;
          const isRoot = index === 0;
          const isClickable = !(shareToken && isRoot);

          return (
            <div key={folder.id} className="flex items-center shrink-0">
              {isLast ? (
                <h1
                  className={cn(
                    "flex items-center gap-1 px-1.5 py-1 rounded-full text-sm font-medium transition-all border",
                    "bg-primary text-primary-foreground border-primary shadow-sm",
                    dragOverBreadcrumb === folder.id &&
                      "ring-2 ring-primary ring-offset-2",
                  )}
                  onDragOver={(e) => onBreadcrumbDragOver(e, folder.id)}
                  onDragLeave={onBreadcrumbDragLeave}
                  onDrop={(e) => onBreadcrumbDrop(e, folder)}
                >
                  {isRoot && <Home size={14} />}
                  <span className="max-w-[120px] md:max-w-[200px] truncate">
                    {folder.name}
                  </span>
                </h1>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    if (isClickable) {
                      onBreadcrumbClick(folder.id);
                    }
                  }}
                  disabled={!isClickable}
                  onDragOver={(e) => onBreadcrumbDragOver(e, folder.id)}
                  onDragLeave={onBreadcrumbDragLeave}
                  onDrop={(e) => onBreadcrumbDrop(e, folder)}
                  onMouseEnter={() => onPrefetchFolder?.(folder.id)}
                  className={cn(
                    "flex items-center gap-1 px-1.5 py-1 rounded-full text-sm font-medium transition-all border",
                    isClickable
                      ? "bg-card text-muted-foreground border-border hover:bg-accent hover:text-foreground"
                      : "bg-transparent text-muted-foreground border-transparent cursor-default opacity-70",
                    dragOverBreadcrumb === folder.id &&
                      "ring-2 ring-primary ring-offset-2",
                  )}
                >
                  {isRoot && <Home size={14} />}
                  <span className="max-w-[120px] md:max-w-[200px] truncate">
                    {folder.name}
                  </span>
                </button>
              )}

              {!isLast && (
                <BreadcrumbDropdown
                  parentId={folder.id}
                  nextId={history[index + 1]?.id}
                  onFolderClick={onBreadcrumbClick}
                />
              )}
            </div>
          );
        })}
      </nav>

      <div
        className={cn(
          "flex items-center gap-4",
          showAdminActions
            ? "justify-between w-full md:w-auto"
            : "justify-end shrink-0",
        )}
      >
        {showAdminActions && (
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar p-1 pr-4 -ml-1 w-full md:w-auto">
            <button
              type="button"
              onClick={onUploadClick}
              className="p-2 rounded-lg bg-card border hover:bg-accent hover:text-primary transition-colors shadow-sm flex items-center justify-center shrink-0"
              title={t("upload")}
            >
              <Upload size={18} />
            </button>

            <button
              type="button"
              onClick={onRequestFileClick}
              className="p-2 rounded-lg bg-card border hover:bg-accent hover:text-purple-500 transition-colors shadow-sm flex items-center justify-center shrink-0"
              title={t("requestFiles")}
            >
              <UploadCloud size={18} />
            </button>

            <button
              type="button"
              onClick={onShareFolderClick}
              className="p-2 rounded-lg bg-card border hover:bg-accent hover:text-blue-500 transition-colors shadow-sm flex items-center justify-center shrink-0"
              title={t("shareFolder")}
            >
              <Share2 size={18} />
            </button>

            <div className="w-px h-6 bg-border mx-1 hidden sm:block shrink-0"></div>

            <button
              type="button"
              onClick={onToggleBulkMode}
              className={cn(
                "p-2 rounded-lg border transition-colors shadow-sm flex items-center justify-center shrink-0",
                isBulkMode
                  ? "bg-blue-600 text-white border-blue-600"
                  : "bg-card hover:bg-accent border-border",
              )}
              title={t("selectMultiple")}
            >
              <CheckSquare size={18} />
            </button>
          </div>
        )}

        <div className="flex items-center gap-2 shrink-0 ml-auto">
          {showScheduleAction && (
            <button
              type="button"
              onClick={onScheduleUploadsClick}
              className="p-2 rounded-lg bg-card border hover:bg-accent hover:text-primary transition-colors shadow-sm flex items-center justify-center shrink-0"
              title={t("scheduleUpload")}
              aria-label={t("scheduleUpload")}
            >
              <Clock size={18} />
            </button>
          )}
          {view === "list" && (
            <button
              type="button"
              onClick={() =>
                setDensity(density === "compact" ? "comfortable" : "compact")
              }
              className={cn(
                "p-1.5 rounded-md transition-all",
                "text-muted-foreground hover:text-foreground hover:bg-background border border-border",
              )}
              title={
                density === "compact" ? t("comfortableMode") : t("compactMode")
              }
            >
              {density === "compact" ? (
                <StretchHorizontal size={18} />
              ) : (
                <AlignJustify size={18} />
              )}
            </button>
          )}

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="p-1.5 rounded-md transition-all text-muted-foreground hover:text-foreground hover:bg-background border border-border flex items-center justify-center shrink-0 gap-2 px-2"
                title={t("sortFiles")}
              >
                <ArrowDownUp size={18} />
                <span className="text-sm font-medium hidden sm:inline">
                  {sortLabels[sort.key as keyof typeof sortLabels]}
                </span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => onSortChange("name")}>
                {t("sortName")}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onSortChange("modifiedTime")}>
                {t("sortDate")}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onSortChange("size")}>
                {t("sortSize")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <ViewToggle
            currentView={
              view === "gallery" ? "grid" : (view as "list" | "grid")
            }
            onToggle={(newView) => {
              onSetView(newView);
            }}
          />
          {view !== "gallery" && (
            <>
              <div className="w-px h-6 bg-border"></div>
              <button
                type="button"
                onClick={() => onSetView("gallery")}
                className={cn(
                  "p-1.5 rounded-md transition-all border border-border",
                  "text-muted-foreground hover:text-foreground hover:bg-background",
                )}
                title={t("galleryView")}
              >
                <LayoutTemplate size={18} />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
