import { render, waitFor } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import VideoPlayer from "@/components/file-details/VideoPlayer";

vi.mock("@/lib/i18n", () => ({
  useTranslations: () => (key: string) => key,
}));

vi.mock("@/lib/store", () => {
  const state = {
    videoProgress: {},
    setVideoProgress: vi.fn(),
    addToast: vi.fn(),
    isTheaterMode: false,
    toggleTheaterMode: vi.fn(),
    sharePolicy: null,
    user: null,
    isAudioPlaying: false,
    toggleAudioPlay: vi.fn(),
  };
  const useAppStore = Object.assign(() => state, {
    getState: () => state,
  });
  return { useAppStore };
});

describe("VideoPlayer (Video.js)", () => {
  it("renders a native video element with the source and no vidstack wrapper", () => {
    const { container } = render(
      <VideoPlayer
        src="/api/files/stream?fileId=abc123"
        title="clip.mp4"
        type="video"
      />,
    );

    const video = container.querySelector("video");
    expect(video).not.toBeNull();
    expect(video?.getAttribute("src")).toBe("/api/files/stream?fileId=abc123");
    expect(video?.getAttribute("crossorigin")).toBe("anonymous");
    expect(video?.hasAttribute("playsinline")).toBe(true);
  });

  it("forwards subtitle tracks as native <track> elements", async () => {
    const { container } = render(
      <VideoPlayer
        src="/api/files/stream?fileId=abc123"
        title="clip.mp4"
        type="video"
        subtitleTracks={[
          {
            kind: "subtitles",
            src: "/captions/id.vtt",
            srcLang: "id",
            label: "Indonesia",
            default: true,
          },
        ]}
      />,
    );

    // Subtitle tracks are fetched/normalized asynchronously before rendering.
    await waitFor(() => {
      expect(container.querySelector("track")).not.toBeNull();
    });
    const track = container.querySelector("track");
    expect(track?.getAttribute("src")).toBe("/captions/id.vtt");
    expect(track?.getAttribute("srclang")).toBe("id");
    expect(track?.getAttribute("label")).toBe("Indonesia");
    expect(track?.hasAttribute("default")).toBe(true);
  });
});
