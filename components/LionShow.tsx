import { useRef } from "react";
import { useAudioPlayer } from "expo-audio";
import { useVideoPlayer, VideoView } from "expo-video";

const walk = require("../assets/lion/walk.mp4");
const roar = require("../assets/lion/roar.mp3");

/** Mount once per gift. LiveGifts controls placement, fade and unmount. */
export function LionShow() {
  const sound = useAudioPlayer(roar);
  const played = useRef(false);
  const video = useVideoPlayer(walk, (player) => {
    player.muted = true;
    player.audioMixingMode = "mixWithOthers";
    player.play();
  });

  function playRoarOnce() {
    // Android can render another first frame after a surface is recreated.
    if (played.current) return;
    played.current = true;
    sound.play();
  }

  return (
    <VideoView
      player={video}
      style={{ width: "100%", height: 300, backgroundColor: "#090705" }}
      surfaceType="textureView"
      contentFit="contain"
      nativeControls={false}
      allowsFullscreen={false}
      pointerEvents="none"
      onFirstFrameRender={playRoarOnce}
      accessibilityLabel="A male lion walks toward the camera and turns sideways"
    />
  );
}
