import { FilledIcon } from "./FilledIcon";
import type { ComponentProps } from "react";
function glyph(name: ComponentProps<typeof FilledIcon>["name"]) {
  return function Glyph({
    size = 22,
    color = "#15161b",
    fill,
  }: {
    size?: number;
    color?: string;
    fill?: string;
    strokeWidth?: number;
  }) {
    return (
      <FilledIcon
        name={name}
        size={size}
        color={fill && fill !== "transparent" ? fill : color}
      />
    );
  };
}
export const Settings = glyph("settings"),
  ChevronRight = glyph("chevron-forward"),
  BarChart3 = glyph("stats-chart"),
  BookOpen = glyph("school"),
  Wallet = glyph("wallet"),
  ShieldCheck = glyph("shield-checkmark"),
  History = glyph("time"),
  BriefcaseBusiness = glyph("briefcase"),
  Video = glyph("videocam"),
  FileText = glyph("document-text"),
  Users = glyph("people"),
  TrendingUp = glyph("trending-up"),
  Clock = glyph("time"),
  Heart = glyph("heart"),
  MessageCircle = glyph("chatbubble"),
  Eye = glyph("eye"),
  ArrowLeft = glyph("chevron-back"),
  Radio = glyph("radio"),
  ShoppingBag = glyph("bag"),
  Star = glyph("star"),
  Plus = glyph("add-circle"),
  CircleUserRound = glyph("person-circle"),
  Search = glyph("search"),
  Bookmark = glyph("bookmark"),
  Lock = glyph("lock-closed"),
  Check = glyph("checkmark-circle"),
  CheckCircle = Check,
  Share2 = glyph("share-social"),
  Menu = glyph("menu"),
  UserRound = glyph("person"),
  Shield = glyph("shield"),
  Pin = glyph("pin"),
  UsersRound = Users,
  Phone = glyph("call"),
  ChartNoAxesCombined = BarChart3,
  PhoneIncoming = glyph("arrow-down"),
  PhoneOutgoing = glyph("arrow-up"),
  PhoneMissed = glyph("return-down-back");
