"use strict";
const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.hash.slice(1));
history.replaceState(null, "", location.pathname);
const video = $("#screen"),
  note = $("#note"),
  launch = $("#launch");
$("#exit").onclick = () => history.back();
let pass = params.get("ticket"),
  key = params.get("key"),
  room,
  running = false,
  cursor = 0,
  stream,
  recording,
  front = true,
  started = 0;
const peers = new Map(),
  chunks = [];
async function rpc(action, payload = "", target = null) {
  const response = await fetch(
    "https://epnlgpakpkydkcfhjohl.supabase.co/rest/v1/rpc/fixora_live",
    {
      method: "POST",
      headers: { apikey: key, "Content-Type": "application/json" },
      body: JSON.stringify({ pass, action, payload, target, after_id: cursor }),
      keepalive: action === "end",
    },
  );
  const result = await response.json();
  if (!response.ok) throw Error(result.message || "Could not reach Fixora");
  return result;
}
function stop() {
  running = false;
  peers.forEach((pc) => pc.close());
  peers.clear();
  if (recording?.state === "recording") recording.stop();
  stream?.getTracks().forEach((track) => track.stop());
  video.srcObject = null;
  for (const s of ["aside", "form", "#flag", "#launch"]) $(s).hidden = true;
  $("#comments").replaceChildren();
}
function error(e) {
  note.textContent = e.message || "Unable to connect. Reopen Live from Fixora.";
}
async function connect(event) {
  const remote = event.sender;
  if (event.kind === "answer") {
    const pc = peers.get(remote);
    if (pc?.signalingState === "have-local-offer")
      await pc.setRemoteDescription(JSON.parse(event.body));
    return;
  }
  peers.get(remote)?.close();
  const pc = new RTCPeerConnection({
    iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
  });
  peers.set(remote, pc);
  pc.onconnectionstatechange = () => {
    if (pc.connectionState === "failed" || pc.connectionState === "closed") {
      if (peers.get(remote) === pc) peers.delete(remote);
      if (!room.host && running)
        note.textContent = "Connection lost. Rejoin from Fixora.";
    }
  };
  if (room.host) {
    stream.getTracks().forEach((t) => pc.addTrack(t, stream));
  } else {
    pc.ontrack = (e) => {
      video.srcObject = e.streams[0];
      note.textContent = "";
      video.play().catch(() => {
        launch.hidden = false;
        launch.textContent = "Play with sound";
        launch.onclick = () => {
          video.play();
          launch.hidden = true;
        };
      });
    };
    await pc.setRemoteDescription(JSON.parse(event.body));
  }
  await pc.setLocalDescription(
    room.host ? await pc.createOffer() : await pc.createAnswer(),
  );
  if (pc.iceGatheringState !== "complete")
    await new Promise((resolve) => {
      pc.onicegatheringstatechange = () => {
        if (pc.iceGatheringState === "complete") resolve();
      };
      setTimeout(resolve, 4000);
    });
  if (running && peers.get(remote) === pc)
    await rpc(
      room.host ? "offer" : "answer",
      JSON.stringify(pc.localDescription),
      remote,
    );
}
async function poll() {
  if (!running) return;
  try {
    const data = await rpc("poll");
    if (!running) return;
    if (data.ended) {
      stop();
      note.textContent = "Live video ended";
      return;
    }
    $("#flag").textContent = "LIVE · " + data.count;
    $("form").hidden = !data.commenting;
    $("#chat").textContent = data.commenting
      ? "Pause comments"
      : "Allow comments";
    for (const e of data.events) {
      cursor = Math.max(cursor, e.id);
      if (e.kind !== "comment") {
        connect(e).catch(error);
        continue;
      }
      const p = document.createElement("p");
      p.textContent = e.name + "   " + e.body;
      const panel = $("#comments");
      panel.append(p);
      if (panel.children.length > 60) panel.firstChild.remove();
      panel.scrollTop = panel.scrollHeight;
    }
  } catch (e) {
    error(e);
    stop();
    return;
  }
  setTimeout(poll, 1800);
}
function archive() {
  if (!window.MediaRecorder)
    throw Error("Recording is unavailable on this browser.");
  recording = new MediaRecorder(stream, { videoBitsPerSecond: 850000 });
  recording.ondataavailable = (e) => {
    if (e.data.size) chunks.push(e.data);
  };
  recording.onstop = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(chunks, { type: recording.mimeType }),
    );
    a.download =
      "Fixora-" +
      Date.now() +
      (recording.mimeType.includes("mp4") ? ".mp4" : ".webm");
    a.textContent = "Save recording to your device";
    $("footer").append(a);
  };
  recording.start(5000);
  setTimeout(() => {
    if (recording.state === "recording") recording.stop();
  }, 600000);
}
async function start() {
  launch.disabled = true;
  try {
    if (room.host && params.get("record") === "1") archive();
    const result = await rpc(room.host ? "start" : "join");
    if (result.ended) throw Error("This video has ended.");
    started = Date.now();
    running = true;
    launch.hidden = true;
    $("#flag").hidden = false;
    note.textContent = room.host ? "You’re live!" : "Connecting to the host…";
    if (room.host)
      setTimeout(() => {
        if (running && note.textContent === "You’re live!")
          note.textContent = "";
      }, 2200);
    poll();
  } catch (e) {
    stop();
    error(e);
  } finally {
    launch.disabled = false;
  }
}
async function openRoom() {
  room = await rpc("exchange");
  if (!room.pass) throw Error("Live video unavailable");
  pass = room.pass;
  $("strong").textContent = room.title;
  if (room.host) {
    note.textContent =
      "Preview only · Direct connections can reveal your IP to viewers. Tap Go live to broadcast.";
    stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: {
        facingMode: "user",
        width: { ideal: 640 },
        height: { ideal: 900 },
      },
    });
    video.muted = true;
    video.srcObject = stream;
    $("aside").hidden = false;
    $("#mic").onclick = () => {
      const t = stream.getAudioTracks()[0];
      t.enabled = !t.enabled;
      $("#mic").textContent = t.enabled ? "Mute mic" : "Unmute mic";
    };
    $("#cam").onclick = () => {
      const t = stream.getVideoTracks()[0];
      t.enabled = !t.enabled;
      $("#cam").textContent = t.enabled ? "Camera off" : "Camera on";
    };
    $("#flip").onclick = async () => {
      if (recording?.state === "recording")
        return alert("Changing cameras would interrupt this recording.");
      try {
        const old = stream.getVideoTracks()[0],
          next = (
            await navigator.mediaDevices.getUserMedia({
              video: { facingMode: { exact: front ? "environment" : "user" } },
            })
          ).getVideoTracks()[0];
        next.enabled = old.enabled;
        front = !front;
        for (const p of peers.values())
          await p
            .getSenders()
            .find((s) => s.track?.kind === "video")
            ?.replaceTrack(next);
        stream.removeTrack(old);
        old.stop();
        stream.addTrack(next);
        video.srcObject = stream;
      } catch (e) {
        error(e);
      }
    };
    $("#chat").onclick = () => {
      if (running) rpc("toggle").catch(error);
      else note.textContent = "You can pause comments after starting.";
    };
  } else {
    note.textContent =
      "Join this live video. Direct video connections may reveal your IP address to the host.";
    launch.textContent = "Watch live";
  }
  launch.hidden = false;
  launch.onclick = start;
  $("form").onsubmit = async (e) => {
    e.preventDefault();
    const input = $("input");
    if (!input.value.trim()) return;
    try {
      await rpc("comment", input.value.trim());
      input.value = "";
    } catch (e) {
      error(e);
    }
  };
  $("#exit").onclick = async () => {
    if (running && room.host) {
      if (!confirm("End your live video for everyone?")) return;
      stop();
      try {
        const result = await rpc("end");
        note.textContent =
          "Video ended · " +
          Math.round((Date.now() - started) / 1000) +
          " seconds · " +
          result.viewers +
          " viewers · " +
          result.peak +
          " peak · " +
          result.comments +
          " comments";
      } catch (e) {
        error(e);
      }
    } else {
      stop();
      note.textContent = "Return to Fixora to join another video.";
    }
  };
}
window.addEventListener("pagehide", () => {
  if (running && room.host) rpc("end").catch(() => {});
  stop();
});
if (pass && key)
  openRoom().catch((e) => {
    stop();
    error(e);
  });
