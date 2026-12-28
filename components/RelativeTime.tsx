import { useEffect, useState } from "react";
import { formatPostTimestamp, serverNow } from "../data/time";
export function RelativeTime({
  value,
  prefix = "",
}: {
  value?: string;
  prefix?: string;
}) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!value) return;
    let timer: ReturnType<typeof setTimeout>;
    function schedule() {
      const elapsed = serverNow() - Date.parse(value!);
      if (!Number.isFinite(elapsed) || elapsed >= 604800000) return;
      const period = elapsed < 60000 ? 1000 : 60000;
      timer = setTimeout(
        () => {
          tick((n) => n + 1);
          schedule();
        },
        period - (Math.max(0, elapsed) % period) + 20,
      );
    }
    schedule();
    return () => clearTimeout(timer);
  }, [value]);
  const label = formatPostTimestamp(value);
  return <>{label ? prefix + label : ""}</>;
}
