export const stages = ["placed", "assigned", "transit", "arrived", "delivered"];
export function orderStage(status: string, packages: { status: string }[]) {
  if (["cancelled", "refunded", "completed", "delivered"].includes(status))
    return status;
  const active = packages
    .map((x) => x.status)
    .filter((k) => stages.includes(k));
  if (!active.length)
    return status === "shipped"
      ? "transit"
      : status === "pending"
        ? "placed"
        : status;
  return stages[Math.min(...active.map((k) => stages.indexOf(k)))];
}
export function orderGroup(stage: string) {
  return ["completed", "delivered"].includes(stage)
    ? "Delivered"
    : ["refunded", "cancelled"].includes(stage)
      ? "Closed"
      : "In progress";
}
