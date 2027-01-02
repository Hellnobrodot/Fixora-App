// Android may restore the original FCM envelope instead of Expo's parsed data.
export function tapData(response: unknown): Record<string,unknown> {
  function object(v: unknown):Record<string,unknown> {
    if(typeof v==="string" && v.trimStart().startsWith("{")) {
      try { v=JSON.parse(v); } catch { return {}; }
    }
    return v && typeof v==="object" ? v as Record<string,unknown> : {};
  }
  const request=object(object(object(response).notification).request);
  const content=object(request.content);
  const raw=object(object(object(request.trigger).remoteMessage).data);
  const data=object(content.data);
  const result={...object(raw.body),...object(content.dataString),...object(data.body),...data};
  if (!result.callId && result.actions==="fixoraCall" && typeof result.ringId==="string")
    result.callId=result.ringId;
  if (!result.notificationId && !result.callId && data.actions==="fixoraChat")
    result.notificationId=request.identifier;
  return result;
}
