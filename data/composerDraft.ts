// The native keyboard can publish an edit between a render and touch release.
// Snapshot the latest edit once. Never let a late acknowledgement edit a new draft.
export function composerDraft(render: (value:string)=>void, clearNative:()=>void) {
  let value = "", revision = 0, pending = false;
  function edit(next:string) {
    if(next===value)return;
    value=next;
    revision++;
    render(value);
  }
  async function submit(send:(body:string)=>Promise<boolean>) {
    const snapshot=value;
    if (pending || !snapshot.trim()) return false;
    pending=true;
    edit("");
    const cleared=revision;
    let accepted=false;
    try {
      clearNative();
      accepted=await send(snapshot.trim());
      return accepted;
    } finally {
      pending=false;
      if (!accepted && revision===cleared) edit(snapshot);
    }
  }
  return {edit,submit,append:(suffix:string)=>edit(value+suffix)};
}
