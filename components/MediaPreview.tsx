import {offlineCopy} from "../data/device"

import {Image} from "./DeviceImage"
import { Component, useEffect, useState, type ReactNode } from "react";
import { AppState,  StyleProp, View, ViewStyle } from "react-native";
import { FilledIcon as Ionicons } from "./FilledIcon";

export function isVideoMedia(uri: string, mediaType?: string | null) {
  const normalizedType = mediaType?.toLowerCase();
  return (
    normalizedType === "video" ||
    normalizedType?.startsWith("video/") === true ||
    /\.(mp4|m4v|mov|webm|m3u8)(?:[?#].*)?$/i.test(uri)
  );
}

export function MediaPreview({
  uri,
  mediaType,
  style,
  muted = true,
  contentFit = "cover",
  nativeControls = false,
  loop = true,
  playing = true,
  paused = false,
  onSize,
  onProgress,
  onFirstFrame,
  onPlaybackEnd,
}: {
  uri: string;
  mediaType?: string | null;
  style: StyleProp<ViewStyle>;
  muted?: boolean;
  contentFit?: "cover" | "contain";
  nativeControls?: boolean;
  loop?: boolean;
  playing?: boolean;
  paused?: boolean;
  onSize?: (width: number, height: number) => void;
  onProgress?: (fraction: number) => void;
  onFirstFrame?: () => void;
  onPlaybackEnd?: () => void;
}) {
  return isVideoMedia(uri, mediaType) ? (
    <AutoplayVideo key={uri}
      uri={uri}
      style={style}
      muted={muted}
      contentFit={contentFit}
      nativeControls={nativeControls}
      loop={loop}
      playing={playing}
      paused={paused}
      onSize={onSize}
      onProgress={onProgress}
      onFirstFrame={onFirstFrame}
      onPlaybackEnd={onPlaybackEnd}
    />
  ) : (
    <Image
      onLoad={(e) =>
        onSize?.(e.nativeEvent.source.width, e.nativeEvent.source.height)
      }
      fadeDuration={0}
      source={{ uri }}
      style={style as any}
      resizeMode={contentFit === "contain" ? "contain" : "cover"}
    />
  );
}

function AutoplayVideo({
  uri,
  style,
  muted,
  contentFit,
  nativeControls,
  loop,
  playing,
  paused,
  onSize,
  onProgress,
  onFirstFrame,
  onPlaybackEnd,
}: {
  uri: string;
  style: StyleProp<ViewStyle>;
  muted: boolean;
  contentFit: "cover" | "contain";
  nativeControls: boolean;
  loop: boolean;
  playing: boolean;
  paused?: boolean;
  onSize?: (width: number, height: number) => void;
  onProgress?: (fraction: number) => void;
  onFirstFrame?: () => void;
  onPlaybackEnd?: () => void;
}) {
  if (!playing) {
    return (
      <View
        style={[
          style,
          {
            backgroundColor: "#16191f",
            alignItems: "center",
            justifyContent: "center",
          },
        ]}
      >
        <Ionicons name="play-circle-outline" size={42} color="#fff" />
      </View>
    );
  }
  let videoModule: any;
  try {
    // A native client built before expo-video was added may not contain its module.
    // Load it only for video media so that missing native support cannot prevent app startup.
    videoModule = require("expo-video");
  } catch {
    return (
      <View
        style={[
          style,
          {
            backgroundColor: "#16191f",
            alignItems: "center",
            justifyContent: "center",
          },
        ]}
      >
        <Ionicons name="play-circle-outline" size={42} color="#fff" />
      </View>
    );
  }
  return (
    <VideoPlayerErrorBoundary
      key={uri}
      fallback={
        <View
          style={[
            style,
            {
              backgroundColor: "#16191f",
              alignItems: "center",
              justifyContent: "center",
            },
          ]}
        >
          <Ionicons name="play-circle-outline" size={42} color="#fff" />
        </View>
      }
    >
      <AutoplayVideoPlayer
        videoModule={videoModule}
        uri={uri}
        style={style}
        muted={muted}
        contentFit={contentFit}
        nativeControls={nativeControls}
        loop={loop}
        playing={playing}
        paused={paused}
        onSize={onSize}
        onProgress={onProgress}
        onFirstFrame={onFirstFrame}
        onPlaybackEnd={onPlaybackEnd}
      />
    </VideoPlayerErrorBoundary>
  );
}

class VideoPlayerErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: Error) {
    console.warn("[Brelap] Video playback unavailable:", error.message);
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function AutoplayVideoPlayer({
  videoModule,
  uri,
  style,
  muted,
  contentFit,
  nativeControls,
  loop,
  playing,
  paused,
  onSize,
  onProgress,
  onFirstFrame,
  onPlaybackEnd,
}: {
  videoModule: any;
  uri: string;
  style: StyleProp<ViewStyle>;
  muted: boolean;
  contentFit: "cover" | "contain";
  nativeControls: boolean;
  loop: boolean;
  playing: boolean;
  paused?: boolean;
  onSize?: (width: number, height: number) => void;
  onProgress?: (fraction: number) => void;
  onFirstFrame?: () => void;
  onPlaybackEnd?: () => void;
}) {
  const player = videoModule.useVideoPlayer(
    { uri, useCaching: uri.startsWith("https:") && !uri.includes(".m3u8") },
    (videoPlayer: any) => {
      videoPlayer.loop = loop;
      videoPlayer.muted = muted;
    },
  );
  useEffect(() => {
    if (!onSize) return;
    const report = (track: any) => {
      if (track?.size) onSize(track.size.width, track.size.height);
    };
    const track = player.addListener("videoTrackChange", (e: any) =>
      report(e.videoTrack),
    );
    const load = player.addListener("sourceLoad", (e: any) =>
      report(e.availableVideoTracks?.[0]),
    );
    report(player.videoTrack || player.availableVideoTracks?.[0]);
    return () => {
      track.remove();
      load.remove();
    };
  }, [player, onSize]);
  const [foreground, setForeground] = useState(
    AppState.currentState !== "background",
  );
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const listener = AppState.addEventListener("change", (state) =>
      setForeground(state === "active"),
    );
    return () => listener.remove();
  }, []);
  // useVideoPlayer releases its native object on unmount. Never pause it in cleanup.
  useEffect(() => {
    player.loop = loop;
    player.muted = muted;
    if (playing && !paused && foreground) player.play();
    else player.pause();
  }, [player, playing, paused, foreground, loop, muted]);
  useEffect(() => {
    let retried = false;
    let disposed = false;
    let timer: ReturnType<typeof setTimeout>;
    const check = ({ status }: { status: string }) => {
      if (disposed) return;
      if (
        playing &&
        !paused &&
        foreground &&
        status === "readyToPlay" &&
        AppState.currentState === "active" &&
        !player.playing
      )
        player.play();
      if (status !== "error") return;
      if (retried) {
        setFailed(true);
        return;
      }
      retried = true;
      timer = setTimeout(() => {
        player
          .replaceAsync(offlineCopy(uri) || {uri,useCaching:uri.startsWith("https:")&&!uri.includes(".m3u8")})
          .then(() => {
            if (
              playing &&
              !paused &&
              foreground &&
              !disposed &&
              AppState.currentState === "active"
            )
              player.play();
          })
          .catch(() => {
            if (!disposed) setFailed(true);
          });
      }, 800);
    };
    const listener = player.addListener("statusChange", check);
    check(player);
    return () => {
      disposed = true;
      clearTimeout(timer);
      listener.remove();
    };
  }, [player, uri, playing, paused, foreground]);
  useEffect(() => {
    if (!onProgress) return;
    player.timeUpdateEventInterval = 0.08;
    const listener = player.addListener(
      "timeUpdate",
      ({ currentTime }: { currentTime: number }) => {
        if (player.duration > 0)
          onProgress(Math.min(1, Math.max(0, currentTime / player.duration)));
      },
    );
    return () => listener.remove();
  }, [player, onProgress]);
  useEffect(() => {
    if (!onPlaybackEnd) return;
    const subscription = player.addListener("playToEnd", onPlaybackEnd);
    return () => subscription.remove();
  }, [player, onPlaybackEnd]);
  if (failed)
    return (
      <View
        style={[
          style,
          {
            backgroundColor: "#16191f",
            alignItems: "center",
            justifyContent: "center",
          },
        ]}
      >
        <Ionicons name="play-circle-outline" size={42} color="#fff" />
      </View>
    );
  const VideoView = videoModule.VideoView;
  return (
    <VideoView
      pointerEvents={nativeControls ? "auto" : "none"}
      onFirstFrameRender={onFirstFrame}
      player={player}
      style={style}
      contentFit={contentFit}
      nativeControls={nativeControls}
      allowsFullscreen={false}
      allowsPictureInPicture={false}
      surfaceType="textureView"
    />
  );
}
