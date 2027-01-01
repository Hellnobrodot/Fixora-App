// Android's native vibration player plays its waveform once. Supply a complete
// cadence bounded by the call deadline, even when JS timers get suspended.
export function ringPattern(seconds: number) {
  const pattern = [0];
  let remaining = Math.min(45, Math.max(0, seconds)) * 1000;
  const beat = [550, 320, 550, 1580];
  while (remaining > 0) {
    const duration = Math.min(remaining, beat[(pattern.length - 1) % beat.length]);
    pattern.push(duration);
    remaining -= duration;
  }
  return pattern;
}

export function createRingSession(player: {
  play(seconds:number,vibrate:boolean):void;
  stop():void;
}) {
  let owner: string | undefined;
  let revision=0;
  let expiry: ReturnType<typeof setTimeout> | undefined;
  function stop(id?:string) {
    if (id && owner!==id) return;
    revision++;
    clearTimeout(expiry);
    if (owner) player.stop();
    owner=undefined;
  }
  function start(id:string,seconds:number,vibrate=true) {
    if (!Number.isFinite(seconds) || seconds < 1 || owner===id) return;
    stop();
    owner=id;
    const duration=Math.min(45,Math.floor(seconds));
    player.play(duration,vibrate);
    expiry=setTimeout(()=>stop(id),duration*1000);
  }
  async function wake(id:string,check:()=>Promise<number>,eligible:()=>boolean,vibrate:boolean){
    if(owner || !eligible())return;
    const ticket=revision;
    const seconds=await check();
    if(ticket===revision && eligible()) start(id,seconds,vibrate);
  }
  function finish(id:string){
    // Invalidate an in-flight lookup, but never stop a newer, unrelated call.
    if(!owner || owner===id)stop();
  }
  return {start,stop,finish,wake,current:()=>owner};
}
