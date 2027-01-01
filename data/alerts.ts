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
    case "listing_expired": return "/vendor-shop?section=products";
    case "course": return "/lesson?id=" + id;
    case "service": return "/services-manage?id=" + id;
    case "support_order":
    case "support_repair":
    case "support_delivery":
      return "/report-order?kind=" + n.entity_type.slice(8) + "&id=" + id;
    case "conversation":
      return id ? "/chat?thread=" + id : "/notifications";
    case "repair":
      return !id && n.message === "New repair request"
        ? "/repairer/dashboard"
        : "/tracking?requestId=" + id;
    case "delivery":
      return id ? "/delivery?request=" + id : "/delivery";
    case "live":
      return "/community?live=" + id;
    case "best_offer": return "/offers";
    case "parcel":
    case "order":
      if(n.message?.startsWith("Offer accepted.")) return "/profile/orders";
      if (id) return "/parcel?id=" + id;
      return "/profile/orders";
    case "sale":
      return id ? "/parcel?id=" + id : "/vendor-shop?section=orders";
    case "watched": return "/watched";case "monetization": return "/studio?page=Monetization";case "repeat_view":case "product":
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
  if(n.entity_type==="welcome")return "Welcome to Brelap";
  if(n.entity_type==="growth")return "Your audience is growing";
  if(n.entity_type?.startsWith("promote_"))return "Promotion tip";
  if (n.entity_type?.startsWith("support_")) return "Order support";
  if (n.entity_type === "live") return "Live now";
  if (n.entity_type === "parcel") return "Package update";
  if (n.entity_type === "conversation") return "New message";
  if (n.entity_type === "delivery") return "Delivery update";
  if (n.entity_type === "sale") return "Shop order";
  if (n.entity_type === "order") return "Order update";
  if(n.entity_type==="monetization")return "Monetization";if(n.entity_type==="watched")return "Watched item sold";if (n.entity_type === "product") return "Product update";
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
    )[n.type] || "Brelap update"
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

// Format only display text. Keep original payloads for routing and decryption.
export function plainNotice(value?: string | null, fallback = "New message") {
  const text = value?.trim() || "";
  if (!text) return fallback;
  const match = text.match(/fx([a-z0-9_-]+):([^:\s]*)/i);
  if (match) {
    const kind = match[1].toLowerCase();
    if (kind === "sticker") return "Sticker";
    if (kind === "call")
      return /:voice\b/i.test(text)
        ? "Voice call invitation"
        : /:video\b/i.test(text)
          ? "Video call invitation"
          : "Call invitation";
    if (kind === "media") {
      switch (match[2].toLowerCase()) {
        case "photo":
        case "image":
          return "Photo";
        case "voice":
        case "audio":
          return "Voice message";
        case "video":
          return "Video";
        case "sticker":
          return "Sticker";
        default:
          return "Attachment";
      }
    }
    return fallback;
  }
  if (
    /\b[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}\b|[A-Za-z0-9+/_=-]{48,}|\uFFFD/i.test(
      text,
    )
  )
    return fallback;
  return text;
}

export function messagePreview(body?: string | null) {
  if (!body?.trim()) return "No messages yet";
  if(body.startsWith("fxreply:"))return plainNotice(body.split("\n").slice(1).join(" "),"Reply");
  const reply = body.match(/^Replied to your story(?: “([^”]*)”)?(?::|\n)/);
  if (reply) {
    const caption = plainNotice(reply[1], "");
    return caption ? "↪ Replied to story: " + caption : "↪ Replied to a story";
  }
  return plainNotice(body);
}
