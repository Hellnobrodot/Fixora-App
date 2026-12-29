export type Notice = {
  id: string;
  actor_id?: string;
  recipient_id: string;
  entity_id?: string;
  type: string;
  entity_type?: string;
  message?: string;
  item_image?: string;
  is_read: boolean;
};
export function target(n: Notice) {
  const id = encodeURIComponent(n.entity_id || "");
  switch (n.entity_type) {
    case "support_order":
    case "support_repair":
    case "support_delivery":
      return "/report-order?kind=" + n.entity_type.slice(8) + "&id=" + id;
    case "conversation":
      return "/community?conversation=" + id;
    case "repair":
      return !id && n.message === "New repair request"
        ? "/repairer/dashboard"
        : "/tracking?requestId=" + id;
    case "delivery":
      return id ? "/delivery?request=" + id : "/delivery";
    case "live":
      return "/community?live=" + id;
    case "parcel":
    case "order":
      if (id) return "/parcel?id=" + id;
      return "/profile/orders";
    case "sale":
      return id ? "/parcel?id=" + id : "/vendor-shop?section=orders";
    case "product":
      return "/product/" + id;
    case "profile":
      return "/profile/" + id;
    case "story":
      return "/community?storyId=" + id;
    case "post":
      return "/community?post=" + id;
    case "application":
      return "/profile/join";
    case "vendor_application":
      return n.message?.includes("vendor") ? "/vendor-shop" : "/profile/join";
    default:
      return "/notifications";
  }
}
export function noticeTitle(n: Notice) {
  if (n.entity_type?.startsWith("support_")) return "Order support";
  if (n.entity_type === "live") return "Live now";
  if (n.entity_type === "parcel") return "Package update";
  return (
    (
      {
        message: "New message",
        follow: "New follower",
        comment: "New comment",
        like: n.entity_type === "story" ? "Story liked" : "Post liked",
        reply: "New reply",
        repost: "Post shared",
        repair_update: "Repair update",
        order_update: "Shop update",
        vendor_approved: "Application approved",
      } as Record<string, string>
    )[n.type] || "Fixora update"
  );
}
export function showAlert(n: Notice, settings: any) {
  if (n.entity_type === "live")
    return settings?.community_notifications !== false;
  if (n.type === "message") return settings?.message_notifications !== false;
  if (n.type === "repair_update" || n.entity_type === "delivery")
    return settings?.repair_updates !== false;
  if (["system", "order_update", "vendor_approved"].includes(n.type))
    return settings?.commerce_notifications !== false;
  return settings?.community_notifications !== false;
}
