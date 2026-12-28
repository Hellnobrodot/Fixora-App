import { useState, useEffect } from "react";
import { serverNow } from "./time";
export function useCanEdit(created?: string) {
  const [, tick] = useState(0);
  const deadline = Date.parse(created || "") + 3600000;
  useEffect(() => {
    const left = deadline - serverNow();
    if (left > 0) {
      const t = setTimeout(() => tick((i) => i + 1), left + 20);
      return () => clearTimeout(t);
    }
  }, [deadline]);
  return deadline > serverNow();
}
