import { PermissionsAndroid } from "react-native";
import {
  mediaDevices,
  MediaStream,
  RTCPeerConnection,
} from "react-native-webrtc";
import { supabase } from "../supabase";

export type Member = {
  id: string;
  name: string;
  avatar?: string;
  host: boolean;
  stage: "watching" | "requested" | "approved" | "publishing";
};
export type Activity = {
  id: number;
  kind: "gift" | "comment" | "arrival" | "heart";
  name: string;
  avatar?: string;
  body: string;
};
type Link = {
  source: string;
  sink: string;
  version: string;
  sdp: string | null;
};
export type Snapshot = {
  people: Member[];
  links: Link[];
  events: Activity[];
  count: number;
  commenting: boolean;
};
export async function command(
  pass: string,
  action: string,
  target?: string,
  payload?: string,
  version_id?: string,
  after_id?: number,
  known?: string[],
) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8500);
  try {
    const { data, error } = await supabase
      .rpc("fixora_native_live", {
        pass,
        action,
        target,
        payload,
        version_id,
        after_id,
        known,
      })
      .abortSignal(controller.signal);
    if (error) throw Error(error.message);
    return data;
  } finally {
    clearTimeout(timer);
  }
}
export function release(stream?: MediaStream) {
  stream?.getTracks().forEach((track) => track.stop());
  stream?.release();
}
export async function camera() {
  const keys = [
    PermissionsAndroid.PERMISSIONS.CAMERA,
    PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
  ];
  const grants = await PermissionsAndroid.requestMultiple(keys);
  if (keys.some((k) => grants[k] !== "granted"))
    throw Error("Allow camera and microphone access in Settings to go live.");
  const stream = await mediaDevices.getUserMedia({
    audio: true,
    video: { facingMode: "user", width: 480, height: 854, frameRate: 24 },
  });
  if (!stream.getVideoTracks().length || !stream.getAudioTracks().length) {
    release(stream);
    throw Error("Camera or microphone unavailable");
  }
  return stream;
}
type Server = {
  urls: string | string[];
  username?: string;
  credential?: string;
};
export async function iceServers() {
  const list: Server[] = [{ urls: "stun:stun.l.google.com:19302" }];
  try {
    const result = await Promise.race([
      supabase.functions.invoke("call-ice"),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 3000)),
    ]);
    const extra = result?.data?.iceServers;
    if (Array.isArray(extra))
      for (const entry of extra)
        if (
          [entry?.urls]
            .flat()
            .every((url) => /^(stun|turn|turns):\S+$/i.test(url))
        )
          list.push(entry);
  } catch {}
  return list;
}
type Peer = RTCPeerConnection & {
  addEventListener(
    k: "track",
    fn: (event: { streams: MediaStream[] }) => void,
  ): void;
};
type Pipe = { pc: Peer; version?: string; started: number; pending: boolean };

// Separate one-way connections keep an audience member's microphone private
// when they request a seat. Only approved publishers attach local tracks.
export function liveMesh(
  pass: string,
  self: string,
  servers: Server[],
  show: (id: string, url?: string) => void,
) {
  const pipes = new Map<string, Pipe>();
  function drop(key: string) {
    const pipe = pipes.get(key);
    if (!pipe) return;
    pipes.delete(key);
    pipe.pc.close();
    if (key.startsWith("in:")) show(key.slice(3));
  }
  async function setup(key: string, pipe: Pipe, work: () => Promise<void>) {
    pipe.pending = true;
    try {
      await work();
    } catch {
      if (pipes.get(key) === pipe) drop(key);
    } finally {
      pipe.pending = false;
    }
  }
  function open(key: string) {
    const pipe: Pipe = {
      pc: new RTCPeerConnection({ iceServers: servers }) as Peer,
      started: Date.now(),
      pending: false,
    };
    pipes.set(key, pipe);
    return pipe;
  }
  async function describe(pc: Peer, offer: boolean) {
    await pc.setLocalDescription(
      offer ? await pc.createOffer() : await pc.createAnswer(),
    );
    // Include gathered candidates in the SDP, avoiding out-of-order ICE writes.
    const until = Date.now() + 4000;
    while (
      pc.iceGatheringState !== "complete" &&
      pc.connectionState !== "closed" &&
      Date.now() < until
    )
      await new Promise((resolve) => setTimeout(resolve, 80));
    const sdp = pc.localDescription?.sdp;
    if (!sdp?.includes("a=candidate:")) throw Error("No ICE candidates");
    return sdp;
  }
  function sync(state: Snapshot, local?: MediaStream) {
    const publishing =
      state.people.some((p) => p.id === self && p.stage === "publishing") &&
      local;
    const wanted = new Set<string>();
    for (const person of state.people) {
      const id = person.id;
      if (id === self) continue;
      if (publishing) {
        const key = "out:" + id;
        wanted.add(key);
        let previous = pipes.get(key);
        if (
          previous &&
          (previous.pc.connectionState === "failed" ||
            (previous.pc.connectionState !== "connected" &&
              Date.now() - previous.started > 24000))
        ) {
          drop(key);
          previous = undefined;
        }
        if (!previous) {
          const pipe = open(key);
          void setup(key, pipe, async () => {
            publishing
              .getTracks()
              .forEach((t) => pipe.pc.addTrack(t, publishing));
            const sdp = await describe(pipe.pc, true);
            if (pipes.get(key) === pipe)
              pipe.version = (await command(pass, "offer", id, sdp)).version;
          });
        } else if (!previous.pending && !previous.pc.remoteDescription) {
          const answer = state.links.find(
            (l) =>
              l.source === self &&
              l.sink === id &&
              l.version === previous?.version,
          )?.sdp;
          const pipe = previous;
          if (answer)
            void setup(key, pipe, async () => {
              await pipe.pc.setRemoteDescription({
                type: "answer",
                sdp: answer,
              });
            });
        }
      }
      if (person.stage !== "publishing") continue;
      const key = "in:" + id;
      wanted.add(key);
      const link = state.links.find((l) => l.source === id && l.sink === self);
      if (!link?.sdp || pipes.get(key)?.version === link.version) continue;
      drop(key);
      const pipe = open(key);
      pipe.version = link.version;
      pipe.pc.addEventListener("track", (event) => {
        if (event.streams[0] && pipes.get(key) === pipe)
          show(id, event.streams[0].toURL());
      });
      void setup(key, pipe, async () => {
        await pipe.pc.setRemoteDescription({ type: "offer", sdp: link.sdp! });
        const sdp = await describe(pipe.pc, false);
        if (pipes.get(key) === pipe)
          await command(pass, "answer", id, sdp, link.version);
      });
    }
    for (const k of pipes.keys()) if (!wanted.has(k)) drop(k);
  }
  return {
    sync,
    known() {
      return Array.from(pipes.values()).flatMap((p) =>
        p.version && p.pc.remoteDescription ? [p.version] : [],
      );
    },
    stopPublishing() {
      for (const k of pipes.keys()) if (k.startsWith("out:")) drop(k);
    },
    close() {
      for (const k of pipes.keys()) drop(k);
    },
  };
}

export type Viewer = Pick<Member, "name" | "avatar"> & {
  id: string;
  username?: string;
  bio?: string;
  gifts?: Record<string, number>;
  total: number;
  credits: number;
};

// Only the forward poll can trigger transient effects. Backfill uses history.
export function newActivity(events: Activity[], cursor: number) {
  return events.filter((event) => {
    if (event.id <= cursor) return false;
    cursor = event.id;
    return true;
  });
}
