"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type InputHTMLAttributes,
} from "react";
import {
  abandonScheduledUpload,
  cancelScheduledUpload,
  commitScheduledUpload,
  createScheduledUpload,
  getScheduledUpload,
  listScheduledUploads,
  retryScheduledUpload,
  stageScheduledUploadItemContent,
  updateScheduledUploadTime,
  type ScheduledUpload,
  type ScheduledUploadAdminAlert,
  type ScheduledUploadItem,
  type ScheduledUploadLimits,
  type ScheduledUploadManifestItem,
  type ScheduledUploadSummary,
} from "@/packages/sdk/src/orval";
import { useAppStore } from "@/lib/store";
import {
  getZeeMobileBridge,
  isZeeMobileBridgeAvailable,
  type ZeeMobileScheduledUploadOptions,
  type ZeeMobileScheduledUploadProgress,
} from "@/lib/mobile-bridge";
import { useTranslations } from "@/lib/i18n";

interface ScheduledUploadsProps {
  destinationId: string;
  destinationName: string;
}

interface UploadProgress {
  scheduleId: string;
  index: number;
  total: number;
  path: string;
}

function getFilePath(file: File) {
  const relativePath =
    (file as File & { webkitRelativePath?: string }).webkitRelativePath ||
    file.name;
  const segments = relativePath
    .replaceAll("\\", "/")
    .split("/")
    .filter(Boolean);
  if (
    segments.length === 0 ||
    segments.some((segment) => segment === "." || segment === "..")
  ) {
    throw new Error("The selected file has an unsafe relative path.");
  }
  return segments.join("/");
}

function createManifest(files: readonly File[]): ScheduledUploadManifestItem[] {
  const items = new Map<string, ScheduledUploadManifestItem>();
  for (const file of files) {
    const filePath = getFilePath(file);
    if (!filePath || items.has(filePath)) {
      throw new Error("Each selected file must have a unique relative path.");
    }
    const segments = filePath.split("/").filter(Boolean);
    for (let index = 1; index < segments.length; index += 1) {
      const folderPath = segments.slice(0, index).join("/");
      if (items.get(folderPath)?.kind === "file") {
        throw new Error("A selected file path is also used as a folder.");
      }
      if (!items.has(folderPath)) {
        items.set(folderPath, { path: folderPath, kind: "folder", size: 0 });
      }
    }
    items.set(filePath, {
      path: filePath,
      kind: "file",
      size: file.size,
      ...(file.type ? { contentType: file.type } : {}),
    });
  }
  return [...items.values()].sort((left, right) => {
    if (left.kind !== right.kind) return left.kind === "folder" ? -1 : 1;
    return left.path.localeCompare(right.path);
  });
}

function formatLocalDateTime(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hour = String(date.getHours()).padStart(2, "0");
  const minute = String(date.getMinutes()).padStart(2, "0");
  return year + "-" + month + "-" + day + "T" + hour + ":" + minute;
}

function parseLocalDateTime(value: string) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime()) || formatLocalDateTime(date) !== value) {
    return null;
  }
  return date;
}

function getUtcOffset(date: Date) {
  const offset = -date.getTimezoneOffset();
  const sign = offset >= 0 ? "+" : "-";
  const absoluteMinutes = Math.abs(offset);
  const hours = String(Math.floor(absoluteMinutes / 60)).padStart(2, "0");
  const minutes = String(absoluteMinutes % 60).padStart(2, "0");
  return sign + hours + ":" + minutes;
}

function apiError(data: unknown, fallback: string) {
  if (typeof data === "object" && data !== null) {
    if ("error" in data && typeof data.error === "string") return data.error;
    if ("message" in data && typeof data.message === "string")
      return data.message;
  }
  return fallback;
}

function errorText(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

async function stagePendingItem({
  scheduleId,
  index,
  item,
  fileMap,
  pendingItems,
  setProgress,
  t,
}: Readonly<{
  scheduleId: string;
  index: number;
  item: ScheduledUploadItem;
  fileMap: Map<string, File>;
  pendingItems: readonly ScheduledUploadItem[];
  setProgress: (value: {
    scheduleId: string;
    index: number;
    total: number;
    path: string;
  }) => void;
  t: (key: string) => string;
}>) {
  const file = fileMap.get(item.path);
  if (!file) throw new Error(t("selectMatchingFiles"));
  setProgress({
    scheduleId,
    index: index + 1,
    total: pendingItems.length,
    path: item.path,
  });
  const response = await stageScheduledUploadItemContent(
    scheduleId,
    item.id,
    file,
  );
  if (response.status !== 200) {
    throw new Error(apiError(response.data, t("stageFailed")));
  }
}

function computeProgressPercent(
  transferredBytes: number,
  totalBytes: number,
  isStaging: boolean,
) {
  if (totalBytes <= 0) return isStaging ? 0 : 100;
  return Math.min(100, Math.round((transferredBytes / totalBytes) * 100));
}

function formatBytes(bytes: number, locale: string) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const exponent = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1,
  );
  const value = bytes / 1024 ** exponent;
  return (
    new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value) +
    " " +
    units[exponent]
  );
}

const folderPickerAttributes = {
  webkitdirectory: "",
  directory: "",
} as InputHTMLAttributes<HTMLInputElement> & {
  webkitdirectory?: string;
  directory?: string;
};

function validateCreateInputs({
  manifest,
  duePreview,
  t,
  setError,
}: Readonly<{
  manifest: Readonly<{
    items: ScheduledUploadManifestItem[];
    error: string;
  }>;
  duePreview: Date | null;
  t: (key: string) => string;
  setError: (message: string) => void;
}>): Date | null {
  if (manifest.error) {
    setError(manifest.error);
    return null;
  }
  if (manifest.items.length === 0) {
    setError(t("selectFilesFirst"));
    return null;
  }
  if (!duePreview) {
    setError(t("chooseFutureTime"));
    return null;
  }
  return duePreview;
}

async function loadAdminAlerts({
  isCurrent,
  setAlerts,
  setError,
  t,
}: Readonly<{
  isCurrent: () => boolean;
  setAlerts: React.Dispatch<React.SetStateAction<ScheduledUploadAdminAlert[]>>;
  setError: React.Dispatch<React.SetStateAction<string>>;
  t: (key: string) => string;
}>) {
  try {
    const response = await fetch(
      "/api/admin/scheduled-uploads/alerts?status=OPEN",
      { cache: "no-store" },
    );
    const data = (await response.json()) as {
      alerts?: ScheduledUploadAdminAlert[];
      error?: string;
    };
    if (!isCurrent()) return;
    if (!response.ok) throw new Error(data.error || t("alertsLoadFailed"));
    setAlerts(data.alerts ?? []);
  } catch (alertError) {
    if (isCurrent()) setError(errorText(alertError, t("alertsLoadFailed")));
  }
}

async function requestCancel({
  scheduleId,
  isAdmin,
  t,
}: Readonly<{
  scheduleId: string;
  isAdmin: boolean;
  t: (key: string) => string;
}>) {
  if (isAdmin) {
    const response = await fetch("/api/admin/scheduled-uploads/cancel", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scheduleId }),
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) throw new Error(data.error || t("cancelFailed"));
    return;
  }
  const response = await cancelScheduledUpload(scheduleId);
  if (response.status !== 200) {
    throw new Error(apiError(response.data, t("cancelFailed")));
  }
}

export default function ScheduledUploads({
  destinationId,
  destinationName,
}: Readonly<ScheduledUploadsProps>) {
  const t = useTranslations("ScheduledUploads");
  const user = useAppStore((state) => state.user);
  const fetchUser = useAppStore((state) => state.fetchUser);
  const filePickerRef = useRef<HTMLInputElement>(null);
  const folderPickerRef = useRef<HTMLInputElement>(null);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [scheduledLocalTime, setScheduledLocalTime] = useState("");
  const [schedules, setSchedules] = useState<ScheduledUploadSummary[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [scheduleDetails, setScheduleDetails] = useState<
    Record<string, ScheduledUpload>
  >({});
  const [expandedScheduleId, setExpandedScheduleId] = useState<string | null>(
    null,
  );
  const [detailsLoadingId, setDetailsLoadingId] = useState<string | null>(null);
  const loadedOlderPage = useRef(false);
  const reloadGeneration = useRef(0);
  const activeActionReload = useRef<number | null>(null);
  const [alerts, setAlerts] = useState<ScheduledUploadAdminAlert[]>([]);
  const [limits, setLimits] = useState<ScheduledUploadLimits | null>(null);
  const [rescheduleValues, setRescheduleValues] = useState<
    Record<string, string>
  >({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [progress, setProgress] = useState<UploadProgress | null>(null);
  const [nativeProgress, setNativeProgress] =
    useState<ZeeMobileScheduledUploadProgress | null>(null);
  const [nativeBridgeAvailable, setNativeBridgeAvailable] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const isAdmin = user?.role === "ADMIN";
  const canScheduleUploads = isAdmin || user?.role === "EDITOR";
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const formatLocale = Intl.DateTimeFormat().resolvedOptions().locale || "en";
  const manifest = useMemo(() => {
    try {
      return { items: createManifest(selectedFiles), error: "" };
    } catch (manifestError) {
      return {
        items: [] as ScheduledUploadManifestItem[],
        error: errorText(manifestError, t("invalidSelection")),
      };
    }
  }, [selectedFiles, t]);
  const localDueDate = parseLocalDateTime(scheduledLocalTime);
  const duePreview =
    localDueDate && localDueDate.getTime() > Date.now() ? localDueDate : null;
  const minimumTime = formatLocalDateTime(new Date(Date.now() + 60_000));

  const reload = useCallback(
    async (mode: "poll" | "action" = "action") => {
      if (mode === "poll" && activeActionReload.current !== null) return;
      const generation = ++reloadGeneration.current;
      if (mode === "action") activeActionReload.current = generation;
      const isCurrent = () => generation === reloadGeneration.current;

      try {
        const response = await listScheduledUploads();
        if (!isCurrent()) return;
        if (response.status !== 200) {
          throw new Error(apiError(response.data, t("loadFailed")));
        }
        const firstPageIds = new Set(
          response.data.items.map((item) => item.id),
        );
        setSchedules((current) => [
          ...response.data.items,
          ...current.filter((item) => !firstPageIds.has(item.id)),
        ]);
        if (!loadedOlderPage.current) setNextCursor(response.data.nextCursor);
        setLimits(response.data.limits);
      } catch (loadError) {
        if (isCurrent()) setError(errorText(loadError, t("loadFailed")));
      }

      if (isAdmin) {
        await loadAdminAlerts({
          isCurrent,
          setAlerts,
          setError,
          t,
        });
      } else if (isCurrent()) {
        setAlerts([]);
      }

      if (isCurrent()) {
        setLoading(false);
        if (activeActionReload.current === generation) {
          activeActionReload.current = null;
        }
      }
    },
    [isAdmin, t],
  );

  useEffect(() => {
    if (!user) fetchUser();
  }, [fetchUser, user]);

  useEffect(() => {
    setNativeBridgeAvailable(isZeeMobileBridgeAvailable());
  }, []);

  useEffect(() => {
    if (!user || !canScheduleUploads) {
      setLoading(false);
      return;
    }
    void reload("action");
    const timer = window.setInterval(() => void reload("poll"), 15_000);
    return () => {
      window.clearInterval(timer);
      reloadGeneration.current += 1;
      activeActionReload.current = null;
    };
  }, [canScheduleUploads, reload, user]);

  const addSelectedFiles = (event: ChangeEvent<HTMLInputElement>) => {
    if (busyId !== null) return;
    const nextFiles = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    if (nextFiles.length === 0) return;
    const merged = new Map(
      selectedFiles.map((file) => [getFilePath(file), file]),
    );
    for (const file of nextFiles) {
      const filePath = getFilePath(file);
      if (merged.has(filePath) && merged.get(filePath) !== file) {
        setError(t("invalidSelection"));
        return;
      }
      merged.set(filePath, file);
    }
    setSelectedFiles(
      [...merged.values()].sort((left, right) =>
        getFilePath(left).localeCompare(getFilePath(right)),
      ),
    );
    setError("");
    setNotice("");
  };

  const removeSelectedFile = (filePath: string) => {
    if (busyId !== null) return;
    setSelectedFiles((current) =>
      current.filter((file) => getFilePath(file) !== filePath),
    );
  };

  const loadOlderSchedules = async () => {
    if (!nextCursor || loadingOlder) return;
    const cursor = nextCursor;
    loadedOlderPage.current = true;
    setLoadingOlder(true);
    try {
      const response = await listScheduledUploads({ cursor });
      if (response.status !== 200) {
        throw new Error(apiError(response.data, t("loadFailed")));
      }
      setSchedules((current) => {
        const existingIds = new Set(current.map((schedule) => schedule.id));
        return [
          ...current,
          ...response.data.items.filter(
            (schedule) => !existingIds.has(schedule.id),
          ),
        ];
      });
      setNextCursor(response.data.nextCursor);
    } catch (loadError) {
      setError(errorText(loadError, t("loadFailed")));
    } finally {
      setLoadingOlder(false);
    }
  };

  const toggleScheduleDetails = async (scheduleId: string) => {
    if (expandedScheduleId === scheduleId) {
      setExpandedScheduleId(null);
      return;
    }
    if (scheduleDetails[scheduleId]) {
      setExpandedScheduleId(scheduleId);
      return;
    }
    setDetailsLoadingId(scheduleId);
    try {
      const response = await getScheduledUpload(scheduleId);
      if (response.status !== 200) {
        throw new Error(apiError(response.data, t("loadFailed")));
      }
      setScheduleDetails((current) => ({
        ...current,
        [scheduleId]: response.data.schedule,
      }));
      setExpandedScheduleId(scheduleId);
    } catch (loadError) {
      setError(errorText(loadError, t("loadFailed")));
    } finally {
      setDetailsLoadingId(null);
    }
  };

  const stageAndCommit = async (
    schedule: Pick<ScheduledUploadSummary, "id">,
    files: readonly File[],
  ) => {
    setBusyId(schedule.id);
    setError("");
    setNotice("");
    try {
      const details = await getScheduledUpload(schedule.id);
      if (details.status !== 200) {
        throw new Error(apiError(details.data, t("loadFailed")));
      }
      const current = details.data.schedule;
      if (current.status !== "STAGING") {
        throw new Error(t("scheduleNoLongerStaging"));
      }

      const fileMap = new Map(files.map((file) => [getFilePath(file), file]));
      const fileItems = current.items.filter((item) => item.kind === "FILE");
      const filePaths = new Set(fileItems.map((item) => item.path));
      const hasUnexpectedFile = [...fileMap.keys()].some(
        (filePath) => !filePaths.has(filePath),
      );
      if (
        hasUnexpectedFile ||
        fileItems.some(
          (item) => item.status !== "STAGED" && !fileMap.has(item.path),
        )
      ) {
        throw new Error(t("selectMatchingFiles"));
      }

      const pendingItems = fileItems.filter((item) => item.status !== "STAGED");
      const stageContext = {
        scheduleId: schedule.id,
        fileMap,
        pendingItems,
        setProgress,
        t,
      };
      for (const [index, item] of pendingItems.entries()) {
        // Sequential by design: each file is staged individually and the loop
        // reports per-item progress, so uploads must not overlap.
        await stagePendingItem({ ...stageContext, index, item }); // NOSONAR
      }

      setProgress({
        scheduleId: schedule.id,
        index: pendingItems.length,
        total: pendingItems.length,
        path: "",
      });
      const committed = await commitScheduledUpload(schedule.id);
      if (committed.status !== 200) {
        throw new Error(apiError(committed.data, t("commitFailed")));
      }
      setNotice(t("privatePackageWaiting"));
      setSelectedFiles([]);
    } catch (stageError) {
      setError(errorText(stageError, t("stageFailed")));
    } finally {
      setProgress(null);
      await reload();
      setBusyId(null);
    }
  };

  const createAndStage = async () => {
    if (!destinationId || !canScheduleUploads) return;
    const dueAt = validateCreateInputs({ manifest, duePreview, t, setError });
    if (!dueAt) return;
    setBusyId("creating");
    setError("");
    setNotice("");
    try {
      const response = await createScheduledUpload({
        destinationId,
        scheduledLocalTime,
        timeZone,
        utcOffset: getUtcOffset(dueAt),
        items: manifest.items,
      });
      if (response.status !== 201) {
        throw new Error(apiError(response.data, t("createFailed")));
      }
      const schedule = response.data.schedule;
      await stageAndCommit(schedule, selectedFiles);
    } catch (createError) {
      setError(errorText(createError, t("createFailed")));
      setBusyId(null);
      await reload();
    }
  };

  const runNativeFolderUpload = async (
    options: ZeeMobileScheduledUploadOptions,
    activeId: string,
  ) => {
    const bridge = getZeeMobileBridge();
    if (!bridge) {
      setError(t("nativeUnavailable"));
      return;
    }
    setBusyId(activeId);
    setNativeProgress(null);
    setError("");
    setNotice("");
    try {
      await bridge.pickAndStageScheduledUpload(options, setNativeProgress);
      setNotice(t("privatePackageWaiting"));
      setSelectedFiles([]);
    } catch (nativeError) {
      setError(errorText(nativeError, t("stageFailed")));
    } finally {
      setNativeProgress(null);
      await reload();
      setBusyId(null);
    }
  };

  const createAndStageOnDevice = async () => {
    if (!destinationId || !canScheduleUploads) return;
    if (!duePreview) {
      setError(t("chooseFutureTime"));
      return;
    }
    await runNativeFolderUpload(
      {
        mode: "create",
        destinationId,
        scheduledLocalTime,
        timeZone,
        utcOffset: getUtcOffset(duePreview),
      },
      "creating-native",
    );
  };

  const resumeStaging = async (schedule: ScheduledUploadSummary) => {
    if (nativeBridgeAvailable && selectedFiles.length === 0) {
      await runNativeFolderUpload(
        { mode: "resume", scheduleId: schedule.id },
        schedule.id,
      );
      return;
    }
    if (selectedFiles.length === 0) {
      setError(t("selectFilesToResume"));
      return;
    }
    await stageAndCommit(schedule, selectedFiles);
  };

  const cancelSchedule = async (
    schedule: Pick<ScheduledUploadSummary, "id">,
  ) => {
    if (!window.confirm(t("cancelConfirm"))) return;
    setBusyId(schedule.id);
    setError("");
    try {
      await requestCancel({ scheduleId: schedule.id, isAdmin, t });
      setNotice(t("scheduleCanceled"));
    } catch (cancelError) {
      setError(errorText(cancelError, t("cancelFailed")));
    } finally {
      await reload();
      setBusyId(null);
    }
  };

  const reschedule = async (schedule: ScheduledUploadSummary) => {
    const value =
      rescheduleValues[schedule.id] ??
      formatLocalDateTime(new Date(schedule.scheduledAt));
    const date = parseLocalDateTime(value);
    if (!date || date.getTime() <= Date.now()) {
      setError(t("chooseFutureTime"));
      return;
    }
    setBusyId(schedule.id);
    setError("");
    try {
      const response = await updateScheduledUploadTime(schedule.id, {
        scheduledLocalTime: value,
        timeZone,
        utcOffset: getUtcOffset(date),
      });
      if (response.status !== 200) {
        throw new Error(apiError(response.data, t("rescheduleFailed")));
      }
      setNotice(t("rescheduleSaved"));
    } catch (rescheduleError) {
      setError(errorText(rescheduleError, t("rescheduleFailed")));
    } finally {
      await reload();
      setBusyId(null);
    }
  };

  const retrySchedule = async (schedule: ScheduledUploadSummary) => {
    setBusyId(schedule.id);
    setError("");
    try {
      const response = await retryScheduledUpload(schedule.id);
      if (response.status !== 200) {
        throw new Error(apiError(response.data, t("retryFailed")));
      }
      setNotice(t("retryStarted"));
    } catch (retryError) {
      setError(errorText(retryError, t("retryFailed")));
    } finally {
      await reload();
      setBusyId(null);
    }
  };

  const abandonSchedule = async (schedule: ScheduledUploadSummary) => {
    if (!window.confirm(t("abandonConfirm"))) return;
    setBusyId(schedule.id);
    setError("");
    try {
      const response = await abandonScheduledUpload(schedule.id);
      if (response.status !== 200) {
        throw new Error(apiError(response.data, t("abandonFailed")));
      }
      setNotice(t("scheduleAbandoned"));
    } catch (abandonError) {
      setError(errorText(abandonError, t("abandonFailed")));
    } finally {
      await reload();
      setBusyId(null);
    }
  };

  const acknowledgeAlert = async (alert: ScheduledUploadAdminAlert) => {
    setBusyId("alert-" + alert.id);
    setError("");
    try {
      const response = await fetch(
        "/api/admin/scheduled-uploads/alerts/update",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            alertId: alert.id,
            status: "ACKNOWLEDGED",
          }),
        },
      );
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error || t("acknowledgeFailed"));
      setNotice(t("alertAcknowledged"));
    } catch (alertError) {
      setError(errorText(alertError, t("acknowledgeFailed")));
    } finally {
      await reload();
      setBusyId(null);
    }
  };

  const cancelAlertSchedule = async (alert: ScheduledUploadAdminAlert) => {
    const schedule = schedules.find((item) => item.id === alert.scheduleId);
    if (schedule) await cancelSchedule(schedule);
  };

  const statusLabel = (status: ScheduledUpload["status"]) => {
    const labels: Record<ScheduledUpload["status"], string> = {
      STAGING: t("statusStaging"),
      WAITING: t("statusWaiting"),
      RELEASING: t("statusReleasing"),
      PARTIAL: t("statusPartial"),
      NEEDS_ATTENTION: t("statusNeedsAttention"),
      COMPLETED: t("statusCompleted"),
      CANCELED: t("statusCanceled"),
      ABANDONED: t("statusAbandoned"),
    };
    return labels[status];
  };

  const itemStatusLabel = (
    status: ScheduledUpload["items"][number]["status"],
  ) => {
    const labels: Record<ScheduledUpload["items"][number]["status"], string> = {
      PENDING: t("itemPending"),
      STAGING: t("itemStaging"),
      STAGED: t("itemStaged"),
      UPLOADING: t("itemUploading"),
      COMPLETE: t("itemComplete"),
      FAILED: t("itemFailed"),
    };
    return labels[status];
  };

  const editorRequired = user && !canScheduleUploads;
  let nativeProgressText = "";
  if (nativeProgress?.phase === "scanning") {
    nativeProgressText = t("nativeScanning", {
      path: nativeProgress.path ?? "",
    });
  } else if (nativeProgress?.phase === "staging") {
    nativeProgressText = t("nativeStaging", {
      index: nativeProgress.index ?? 0,
      total: nativeProgress.total ?? 0,
      path: nativeProgress.path ?? "",
    });
  } else if (nativeProgress) {
    nativeProgressText = t("nativeCommitting");
  }

  const showLoading = loading;
  const showEmpty = !loading && schedules.length === 0;

  return (
    <main className="mx-auto w-full max-w-5xl space-y-8 pb-12">
      <header className="space-y-3">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
          Vaehor
        </p>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          {t("title")}
        </h1>
        <p className="max-w-3xl text-sm leading-6 text-muted-foreground">
          {t("intro")}
        </p>
        <div className="rounded-lg border border-primary/20 bg-primary/5 p-4 text-sm leading-6">
          <strong className="font-semibold">{t("privacyTitle")}</strong>{" "}
          {t("privacyNote")}
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive"
        >
          {error}
        </div>
      )}
      {notice && (
        <output className="block rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 text-sm">
          {notice}
        </output>
      )}
      {nativeProgress && (
        <output className="block rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 text-sm">
          {nativeProgressText}
        </output>
      )}

      {editorRequired && (
        <div className="rounded-xl border bg-card p-6 text-sm text-muted-foreground">
          {t("editorRequired")}
        </div>
      )}

      {canScheduleUploads && (
        <section className="rounded-xl border bg-card p-5 shadow-sm sm:p-7">
          <div className="mb-6 flex flex-col gap-2">
            <h2 className="text-lg font-semibold">{t("createTitle")}</h2>
            <p className="text-sm text-muted-foreground">{t("createIntro")}</p>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-2">
              <span className="text-sm font-medium">{t("destination")}</span>
              <div className="rounded-md border bg-muted/30 px-3 py-2 text-sm">
                {destinationId
                  ? destinationName || destinationId
                  : t("chooseDestination")}
              </div>
              {destinationId && (
                <p className="break-all text-xs text-muted-foreground">
                  {destinationId}
                </p>
              )}
            </div>
            <label className="space-y-2">
              <span className="text-sm font-medium">{t("dueTime")}</span>
              <input
                type="datetime-local"
                min={minimumTime}
                value={scheduledLocalTime}
                onChange={(event) => setScheduledLocalTime(event.target.value)}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
              {duePreview ? (
                <p className="text-xs text-muted-foreground">
                  {t("timePreview")}:{" "}
                  {new Intl.DateTimeFormat(undefined, {
                    dateStyle: "medium",
                    timeStyle: "short",
                    timeZone,
                  }).format(duePreview)}{" "}
                  ({timeZone}, {getUtcOffset(duePreview)})
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  {t("timeZone")}: {timeZone}
                </p>
              )}
            </label>
          </div>

          <div className="mt-6 space-y-3">
            <div>
              <h3 className="text-sm font-semibold">{t("filesTitle")}</h3>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                {t("filesHelp")}
              </p>
            </div>
            {nativeBridgeAvailable && (
              <div className="space-y-3">
                <p className="text-xs leading-5 text-muted-foreground">
                  {t("mobileFolderHelp")}
                </p>
                <button
                  type="button"
                  onClick={() => void createAndStageOnDevice()}
                  disabled={
                    busyId !== null ||
                    !destinationId ||
                    !scheduledLocalTime ||
                    !duePreview
                  }
                  className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm hover:bg-primary/90 disabled:pointer-events-none disabled:opacity-50"
                >
                  {busyId === "creating-native"
                    ? t("creating")
                    : t("chooseNativeFolder")}
                </button>
              </div>
            )}
            <input
              ref={filePickerRef}
              type="file"
              multiple
              disabled={busyId !== null}
              className="sr-only"
              onChange={addSelectedFiles}
              aria-label={t("chooseFiles")}
            />
            <input
              ref={folderPickerRef}
              type="file"
              multiple
              disabled={busyId !== null}
              className="sr-only"
              onChange={addSelectedFiles}
              aria-label={t("chooseFolder")}
              {...folderPickerAttributes}
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => filePickerRef.current?.click()}
                disabled={busyId !== null}
                className="inline-flex items-center rounded-md border bg-background px-3 py-2 text-sm font-medium hover:bg-accent disabled:opacity-50"
              >
                {t("chooseFiles")}
              </button>
              <button
                type="button"
                onClick={() => folderPickerRef.current?.click()}
                disabled={busyId !== null}
                className="inline-flex items-center rounded-md border bg-background px-3 py-2 text-sm font-medium hover:bg-accent disabled:opacity-50"
              >
                {t("chooseFolder")}
              </button>
              {selectedFiles.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedFiles([])}
                  disabled={busyId !== null}
                  className="inline-flex items-center rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-muted disabled:opacity-50"
                >
                  {t("clearSelection")}
                </button>
              )}
            </div>

            {selectedFiles.length > 0 && (
              <div className="rounded-lg border">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 text-sm">
                  <span className="font-medium">
                    {t("selectionSummary", {
                      count: selectedFiles.length,
                      size: formatBytes(
                        selectedFiles.reduce((sum, file) => sum + file.size, 0),
                        formatLocale,
                      ),
                    })}
                  </span>
                  {manifest.error && (
                    <span className="text-destructive">{manifest.error}</span>
                  )}
                </div>
                <ul className="max-h-48 divide-y overflow-auto">
                  {selectedFiles.map((file) => (
                    <li
                      key={getFilePath(file)}
                      className="flex items-center justify-between gap-3 px-3 py-2 text-sm"
                    >
                      <span
                        className="min-w-0 flex-1 truncate"
                        title={getFilePath(file)}
                      >
                        {getFilePath(file)}
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {formatBytes(file.size, formatLocale)}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeSelectedFile(getFilePath(file))}
                        disabled={busyId !== null}
                        className="shrink-0 rounded px-2 py-1 text-xs text-muted-foreground hover:bg-muted disabled:opacity-50"
                        aria-label={t("removeFile", {
                          name: getFilePath(file),
                        })}
                      >
                        {t("remove")}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <button
              type="button"
              onClick={createAndStage}
              disabled={
                busyId !== null ||
                !destinationId ||
                !scheduledLocalTime ||
                !duePreview ||
                selectedFiles.length === 0 ||
                Boolean(manifest.error)
              }
              className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm hover:bg-primary/90 disabled:pointer-events-none disabled:opacity-50"
            >
              {busyId === "creating" ? t("creating") : t("createAndStage")}
            </button>

            {limits && (
              <p className="text-xs text-muted-foreground">
                {t("limits", {
                  file: formatBytes(Number(limits.maxFileBytes), formatLocale),
                  package: formatBytes(
                    Number(limits.maxPackageBytes),
                    formatLocale,
                  ),
                  items: limits.maxItems,
                })}
              </p>
            )}
          </div>
        </section>
      )}

      {isAdmin && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">{t("adminInbox")}</h2>
              <p className="text-sm text-muted-foreground">
                {t("adminInboxHelp")}
              </p>
            </div>
            <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold">
              {alerts.length}
            </span>
          </div>
          {alerts.length === 0 ? (
            <div className="rounded-xl border bg-card p-6 text-sm text-muted-foreground">
              {t("noAlerts")}
            </div>
          ) : (
            <div className="space-y-3">
              {alerts.map((alert) => (
                <article
                  key={alert.id}
                  className="flex flex-col gap-4 rounded-xl border bg-card p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="font-medium">{t("roleRevokedTitle")}</p>
                    <p className="text-sm text-muted-foreground">
                      {alert.schedule.creatorEmail} · {alert.reasonCode}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(alert.schedule.scheduledAt).toLocaleString(
                        formatLocale,
                      )}
                      {" · "}
                      {statusLabel(alert.schedule.status)}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void acknowledgeAlert(alert)}
                      disabled={busyId !== null}
                      className="rounded-md border px-3 py-2 text-sm font-medium hover:bg-accent disabled:opacity-50"
                    >
                      {t("acknowledge")}
                    </button>
                    <button
                      type="button"
                      onClick={() => void cancelAlertSchedule(alert)}
                      disabled={
                        busyId !== null ||
                        !schedules.some((item) => item.id === alert.scheduleId)
                      }
                      className="rounded-md border border-destructive/30 px-3 py-2 text-sm font-medium text-destructive hover:bg-destructive/5 disabled:opacity-50"
                    >
                      {t("adminCancel")}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      <section className="space-y-4">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">{t("mySchedules")}</h2>
            <p className="text-sm text-muted-foreground">
              {t("mySchedulesHelp")}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void reload()}
            disabled={loading || busyId !== null}
            className="rounded-md border px-3 py-2 text-sm font-medium hover:bg-accent disabled:opacity-50"
          >
            {t("refresh")}
          </button>
        </div>
        {showLoading && (
          <div className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">
            {t("loading")}
          </div>
        )}
        {showEmpty && !showLoading && (
          <div className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">
            {t("noSchedules")}
          </div>
        )}
        {!showLoading && !showEmpty && (
          <div className="space-y-4">
            {schedules.map((schedule) => {
              const transferredBytes =
                schedule.status === "STAGING"
                  ? Number(schedule.stagedBytes)
                  : Number(schedule.uploadedBytes);
              const totalBytes = Number(schedule.totalBytes);
              const details = scheduleDetails[schedule.id];
              const detailsExpanded = expandedScheduleId === schedule.id;
              const isStaging = schedule.status === "STAGING";
              const progressPercent = computeProgressPercent(
                transferredBytes,
                totalBytes,
                isStaging,
              );
              const ownsSchedule = schedule.creatorEmail === user?.email;
              const canReschedule =
                ownsSchedule &&
                (schedule.status === "STAGING" ||
                  schedule.status === "WAITING");
              const canCancel =
                schedule.status === "STAGING" || schedule.status === "WAITING";
              const canRetry =
                ownsSchedule &&
                (schedule.status === "PARTIAL" ||
                  schedule.status === "NEEDS_ATTENTION");

              return (
                <article
                  key={schedule.id}
                  className="overflow-hidden rounded-xl border bg-card shadow-sm"
                >
                  <div className="space-y-4 p-4 sm:p-5">
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-semibold">
                            {statusLabel(schedule.status)}
                          </h3>
                          <span className="rounded-full bg-muted px-2 py-0.5 text-xs">
                            {schedule.itemCount} {t("items")}
                          </span>
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {t("scheduledFor")}: {schedule.scheduledLocalTime} ·{" "}
                          {schedule.timeZone} ({schedule.utcOffset})
                        </p>
                        {isAdmin && (
                          <p className="text-xs text-muted-foreground">
                            {t("creator")}: {schedule.creatorEmail}
                          </p>
                        )}
                      </div>
                      <div className="text-sm font-medium tabular-nums">
                        {formatBytes(totalBytes, formatLocale)}
                      </div>
                    </div>

                    <progress
                      className="h-2 w-full overflow-hidden rounded-full bg-muted accent-primary"
                      aria-label={t("uploadProgress")}
                      max={100}
                      value={progressPercent}
                    />
                    <p className="text-xs text-muted-foreground">
                      {formatBytes(transferredBytes, formatLocale)} /{" "}
                      {formatBytes(totalBytes, formatLocale)}
                    </p>

                    {schedule.lastErrorMessage && (
                      <p className="rounded-md bg-destructive/5 px-3 py-2 text-sm text-destructive">
                        {schedule.lastErrorMessage}
                      </p>
                    )}
                    {progress?.scheduleId === schedule.id && (
                      <output className="block text-sm text-primary">
                        {t("stagingFile", {
                          index: progress.index,
                          total: progress.total,
                          path: progress.path,
                        })}
                      </output>
                    )}

                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={() => void toggleScheduleDetails(schedule.id)}
                        disabled={detailsLoadingId !== null}
                        className="rounded-md border px-3 py-2 text-sm font-medium hover:bg-accent disabled:opacity-50"
                      >
                        {(() => {
                          if (detailsLoadingId === schedule.id) {
                            return t("loadingItems");
                          }
                          if (detailsExpanded) {
                            return t("hideItems");
                          }
                          return t("showItems");
                        })()}
                      </button>
                      {detailsExpanded && details && (
                        <ul className="max-h-40 divide-y overflow-auto rounded-lg border">
                          {details.items.map((item) => {
                            const isFolder = item.kind === "FOLDER";
                            const sizeLabel = isFolder
                              ? t("folder")
                              : formatBytes(Number(item.size), formatLocale);
                            return (
                              <li
                                key={item.id}
                                className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                              >
                                <span
                                  className="min-w-0 flex-1 truncate"
                                  title={item.path}
                                >
                                  {item.path}
                                </span>
                                <span className="shrink-0 text-muted-foreground">
                                  {sizeLabel}
                                </span>
                                <span className="shrink-0 rounded bg-muted px-2 py-0.5">
                                  {itemStatusLabel(item.status)}
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>

                    {(canReschedule ||
                      canCancel ||
                      canRetry ||
                      schedule.status === "STAGING") && (
                      <div className="flex flex-wrap items-center gap-2 border-t pt-4">
                        {schedule.status === "STAGING" && (
                          <button
                            type="button"
                            onClick={() => void resumeStaging(schedule)}
                            disabled={
                              busyId !== null ||
                              (!nativeBridgeAvailable &&
                                selectedFiles.length === 0)
                            }
                            className="rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                          >
                            {nativeBridgeAvailable && selectedFiles.length === 0
                              ? t("continueOnDevice")
                              : t("continueStaging")}
                          </button>
                        )}
                        {canReschedule && (
                          <>
                            <input
                              type="datetime-local"
                              min={minimumTime}
                              value={
                                rescheduleValues[schedule.id] ??
                                formatLocalDateTime(
                                  new Date(schedule.scheduledAt),
                                )
                              }
                              onChange={(event) =>
                                setRescheduleValues((current) => ({
                                  ...current,
                                  [schedule.id]: event.target.value,
                                }))
                              }
                              className="rounded-md border border-input bg-background px-3 py-2 text-sm"
                              aria-label={t("rescheduleTime")}
                            />
                            <button
                              type="button"
                              onClick={() => void reschedule(schedule)}
                              disabled={busyId !== null}
                              className="rounded-md border px-3 py-2 text-sm font-medium hover:bg-accent disabled:opacity-50"
                            >
                              {t("reschedule")}
                            </button>
                          </>
                        )}
                        {canRetry && (
                          <button
                            type="button"
                            onClick={() => void retrySchedule(schedule)}
                            disabled={busyId !== null}
                            className="rounded-md border px-3 py-2 text-sm font-medium hover:bg-accent disabled:opacity-50"
                          >
                            {t("retry")}
                          </button>
                        )}
                        {canRetry && (
                          <button
                            type="button"
                            onClick={() => void abandonSchedule(schedule)}
                            disabled={busyId !== null}
                            className="rounded-md border px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-accent disabled:opacity-50"
                          >
                            {t("abandon")}
                          </button>
                        )}
                        {canCancel && (
                          <button
                            type="button"
                            onClick={() => void cancelSchedule(schedule)}
                            disabled={busyId !== null}
                            className="rounded-md border border-destructive/30 px-3 py-2 text-sm font-medium text-destructive hover:bg-destructive/5 disabled:opacity-50"
                          >
                            {t("cancel")}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
            {nextCursor && (
              <button
                type="button"
                onClick={() => void loadOlderSchedules()}
                disabled={loadingOlder || busyId !== null}
                className="w-full rounded-md border px-3 py-2 text-sm font-medium hover:bg-accent disabled:opacity-50"
              >
                {loadingOlder ? t("loadingOlder") : t("loadOlder")}
              </button>
            )}
          </div>
        )}
      </section>
    </main>
  );
}
