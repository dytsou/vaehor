"use client";

import React, { useRef, useState, useEffect, useMemo } from "react";

import {
  Video as VideoMedia,
  VideoPlayer as VideoPlayerRoot,
  VideoSkin,
  usePlayer,
} from "@videojs/react/video";
import { AnimatePresence } from "framer-motion";
import { useAppStore } from "@/lib/store";
import type { SubtitleTrack } from "@/lib/subtitles";
import { srtToVtt } from "@/lib/subtitleUtils";
import { useTranslations } from "@/lib/i18n";

import "@videojs/react/video/skin.css";

import { VideoControlsOverlay } from "./video-player/Controls";
import {
  UpNextOverlay,
  NetworkErrorOverlay,
  FormatErrorOverlay,
  ResumePromptOverlay,
  BufferingOverlay,
  WatermarkOverlay,
} from "./video-player/Overlays";

interface VideoAudioPreviewProps {
  src: string;
  title: string;
  type: "video" | "audio";
  poster?: string;
  subtitleTracks?: SubtitleTrack[];
  onEnded?: () => void;
  webViewLink?: string;
}

interface PlayerOverlaysProps {
  isMobile: boolean;
  isTheaterMode: boolean;
  webViewLink?: string;
  preventDownload?: boolean;
  getAbsoluteSrc: () => string;
  onCopyUrl: () => void;
  onToggleTheater: () => void;
  watermarkProps: React.ComponentProps<typeof WatermarkOverlay> | null;
  suppressBuffering: boolean;
}

// Must render inside <VideoPlayer>: usePlayer reads the player store from context.
function PlayerOverlays({
  isMobile,
  isTheaterMode,
  webViewLink,
  preventDownload,
  getAbsoluteSrc,
  onCopyUrl,
  onToggleTheater,
  watermarkProps,
  suppressBuffering,
}: Readonly<PlayerOverlaysProps>) {
  const controlsVisible = usePlayer((state) => state.userActive);
  const buffering = usePlayer((state) => state.waiting);

  return (
    <>
      <VideoControlsOverlay
        controlsVisible={controlsVisible}
        isMobile={isMobile}
        isTheaterMode={isTheaterMode}
        webViewLink={webViewLink}
        preventDownload={preventDownload}
        getAbsoluteSrc={getAbsoluteSrc}
        onCopyUrl={onCopyUrl}
        onToggleTheater={onToggleTheater}
      />

      {watermarkProps && <WatermarkOverlay {...watermarkProps} />}

      <AnimatePresence>
        <BufferingOverlay show={buffering && !suppressBuffering} />
      </AnimatePresence>
    </>
  );
}

export default function VideoPlayer({
  src,
  title,
  poster,
  subtitleTracks,
  onEnded,
  webViewLink,
}: Readonly<VideoAudioPreviewProps>) {
  const {
    videoProgress,
    setVideoProgress,
    addToast,
    isTheaterMode,
    toggleTheaterMode,
    sharePolicy,
    user,
  } = useAppStore();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [networkError, setNetworkError] = useState(false);
  const [formatError, setFormatError] = useState(false);
  const [lastTime, setLastTime] = useState(0);
  const [currentSrc, setCurrentSrc] = useState(src);
  const [retryCount, setRetryCount] = useState(0);
  const [hasResumed, setHasResumed] = useState(false);
  const [processedTracks, setProcessedTracks] = useState<SubtitleTrack[]>([]);
  const [isMobile, setIsMobile] = useState(false);
  const [showResumePrompt, setShowResumePrompt] = useState(false);
  const [resumeTime, setResumeTime] = useState(0);
  const [upNextCountdown, setUpNextCountdown] = useState<number | null>(null);

  const tPlayer = useTranslations("VideoPlayer");

  useEffect(() => {
    setIsMobile(/iPhone|iPad|iPod|Android/i.test(navigator.userAgent));

    const { isAudioPlaying, toggleAudioPlay } = useAppStore.getState();
    if (isAudioPlaying) {
      toggleAudioPlay();
    }

    const currentVideo = videoRef.current;
    return () => {
      currentVideo?.pause();
    };
  }, []);

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (upNextCountdown !== null && upNextCountdown > 0) {
      timer = setTimeout(() => setUpNextCountdown(upNextCountdown - 1), 1000);
    } else if (upNextCountdown === 0) {
      setUpNextCountdown(null);
      onEnded?.();
    }
    return () => clearTimeout(timer);
  }, [upNextCountdown, onEnded]);

  useEffect(() => {
    let active = true;
    const createdUrls: string[] = [];

    const processTracks = async () => {
      if (!subtitleTracks) {
        if (active) setProcessedTracks([]);
        return;
      }

      const tracks = await Promise.all(
        subtitleTracks.map(async (track) => {
          if (track.src.startsWith("blob:") || track.src.endsWith(".vtt")) {
            return track;
          }

          try {
            const response = await fetch(track.src);
            const text = await response.text();

            if (text.trim().startsWith("WEBVTT")) {
              return track;
            }

            const vtt = srtToVtt(text);
            const blob = new Blob([vtt], { type: "text/vtt" });
            const url = URL.createObjectURL(blob);
            createdUrls.push(url);
            return { ...track, src: url };
          } catch (e) {
            console.error("Failed to convert subtitle:", e);
            return track;
          }
        }),
      );

      if (active) setProcessedTracks(tracks);
    };

    void processTracks().catch((error: unknown) => {
      console.error("Failed to process subtitle tracks", error);
    });

    return () => {
      active = false;
      createdUrls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [subtitleTracks]);

  const fileIdMatch = /fileId=([^&]+)/.exec(src);
  const fileId = fileIdMatch ? fileIdMatch[1] : null;

  useEffect(() => {
    setCurrentSrc(src);
    setNetworkError(false);
    setFormatError(false);
    setLastTime(0);
    setRetryCount(0);
    setHasResumed(false);
    setShowResumePrompt(false);
    setUpNextCountdown(null);
  }, [src]);

  const handleRetry = () => {
    if (videoRef.current && videoRef.current.currentTime > 0) {
      setLastTime(videoRef.current.currentTime);
    }
    setNetworkError(false);
    setFormatError(false);
    const separator = src.includes("?") ? "&" : "?";
    const retrySrc = `${src}${separator}retry=${Date.now()}`;
    setCurrentSrc(retrySrc);
  };

  // `code` follows MediaError: 2 = NETWORK, 3 = DECODE, 4 = SRC_NOT_SUPPORTED.
  const handleError = (error: MediaError | null) => {
    console.warn("[VideoPlayer] Event Error:", error);

    if (videoRef.current && videoRef.current.currentTime > 0) {
      setLastTime(videoRef.current.currentTime);
    }

    const code = error?.code;
    if (code === 4) {
      setFormatError(true);
    } else if (code === 2 || code === 3) {
      if (code === 3 && navigator.userAgent.includes("Firefox")) {
        setFormatError(true);
        return;
      }

      if (retryCount < 3) {
        setRetryCount((prev) => prev + 1);
        setTimeout(() => handleRetry(), 1000);
      } else {
        setNetworkError(true);
      }
    } else {
      setFormatError(true);
    }
  };

  const handleCanPlay = () => {
    setNetworkError(false);
    setFormatError(false);
    setRetryCount(0);

    if (hasResumed) return;

    if (lastTime > 0 && videoRef.current) {
      const video = videoRef.current;
      if (Math.abs(video.currentTime - lastTime) > 1) {
        video.currentTime = lastTime;
      }
      video.play().catch(() => {});
      setHasResumed(true);
    } else if (fileId && videoProgress[fileId] && videoRef.current) {
      const savedTime = videoProgress[fileId];
      if (savedTime > 10) {
        setResumeTime(savedTime);
        setShowResumePrompt(true);
      }
    }
  };

  const performResume = () => {
    if (videoRef.current && resumeTime > 0) {
      videoRef.current.currentTime = resumeTime;
      setHasResumed(true);
      setShowResumePrompt(false);
      setTimeout(() => {
        videoRef.current
          ?.play()
          .catch((e) => console.debug("Resume play failed:", e));
      }, 100);
    }
  };

  const skipResume = () => {
    if (fileId) setVideoProgress(fileId, 0);
    setResumeTime(0);
    setShowResumePrompt(false);
    setHasResumed(true);
    if (videoRef.current) {
      videoRef.current.currentTime = 0;
      setTimeout(() => {
        videoRef.current
          ?.play()
          .catch((e) => console.debug("Start over play failed:", e));
      }, 100);
    }
  };

  const handleTimeUpdate = (currentTime: number) => {
    if (fileId && currentTime > 5 && !showResumePrompt) {
      if (Math.floor(currentTime) % 10 === 0) {
        setVideoProgress(fileId, currentTime);
      }
    }
  };

  const handleEnded = () => {
    if (fileId) setVideoProgress(fileId, 0);

    if (videoRef.current) {
      const { currentTime, duration } = videoRef.current;
      if (duration > 0 && Math.abs(duration - currentTime) > 1) return;
    }

    if (onEnded && !isMobile) {
      setUpNextCountdown(10);
    } else {
      onEnded?.();
    }
  };

  const getAbsoluteSrc = () => {
    if (typeof window === "undefined") return currentSrc;
    if (currentSrc.startsWith("http")) return currentSrc;
    return `${window.location.origin}${currentSrc}`;
  };

  const uniqueTracks = useMemo(() => {
    const seenLabels = new Set<string>();
    return processedTracks.filter((track: SubtitleTrack) => {
      const labelKey = (track.label || "Subtitle").trim().toLowerCase();
      if (seenLabels.has(labelKey)) return false;
      seenLabels.add(labelKey);
      return true;
    });
  }, [processedTracks]);

  const posterUrl = poster?.replace("=s220", "=s1280");

  return (
    <div className="relative w-full h-full bg-black flex items-center justify-center rounded-xl overflow-hidden shadow-2xl min-h-[220px] md:min-h-[400px]">
      <VideoPlayerRoot key={currentSrc} title={title} poster={posterUrl}>
        <VideoSkin
          className="w-full h-full ring-media-focus"
          style={{ aspectRatio: "16 / 9" }}
        >
          <VideoMedia
            ref={videoRef}
            src={currentSrc}
            crossOrigin="anonymous"
            playsInline
            preload={isMobile ? "metadata" : "auto"}
            onEnded={handleEnded}
            onError={(event) => handleError(event.currentTarget.error)}
            onCanPlay={handleCanPlay}
            onTimeUpdate={(event) =>
              handleTimeUpdate(event.currentTarget.currentTime)
            }
            onWaiting={() => console.debug("[VideoPlayer] Buffering...")}
            onPlaying={() => console.debug("[VideoPlayer] Playing")}
          >
            {uniqueTracks.map((track: SubtitleTrack) => (
              <track
                key={track.src}
                src={track.src}
                kind={track.kind}
                label={track.label}
                srcLang={track.srcLang}
                default={track.default}
              />
            ))}
          </VideoMedia>
        </VideoSkin>

        <PlayerOverlays
          isMobile={isMobile}
          isTheaterMode={isTheaterMode}
          webViewLink={webViewLink}
          preventDownload={sharePolicy?.preventDownload}
          getAbsoluteSrc={getAbsoluteSrc}
          onCopyUrl={() => {
            void navigator.clipboard
              .writeText(getAbsoluteSrc())
              .catch((error: unknown) => {
                console.error("Failed to copy stream URL", error);
              });
            addToast({ message: "URL Stream disalin!", type: "success" });
          }}
          onToggleTheater={toggleTheaterMode}
          watermarkProps={
            sharePolicy?.hasWatermark
              ? {
                  watermarkText: sharePolicy.watermarkText,
                  userEmail: user?.email,
                  userName: user?.name,
                }
              : null
          }
          suppressBuffering={networkError || formatError || showResumePrompt}
        />
      </VideoPlayerRoot>

      <AnimatePresence>
        {upNextCountdown !== null && (
          <UpNextOverlay
            countdown={upNextCountdown}
            onCancel={() => setUpNextCountdown(null)}
            onPlayNow={() => {
              setUpNextCountdown(null);
              onEnded?.();
            }}
            tPlayer={tPlayer}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {networkError && (
          <NetworkErrorOverlay lastTime={lastTime} onRetry={handleRetry} />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {formatError && (
          <FormatErrorOverlay
            currentSrc={currentSrc}
            getAbsoluteSrc={getAbsoluteSrc}
            tPlayer={tPlayer}
            webViewLink={webViewLink}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showResumePrompt && (
          <ResumePromptOverlay
            resumeTime={resumeTime}
            onResume={performResume}
            onSkip={skipResume}
            tPlayer={tPlayer}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
