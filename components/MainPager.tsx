import { visibleVideo, nextMediaIndex } from "./playback";
import { BlurView } from "expo-blur";
import Motion, { FadeInDown } from "react-native-reanimated";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Animated, AppState, BackHandler, Easing, Image, KeyboardAvoidingView, Modal, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { colors, radius } from "../constants/theme";
import { IconButton } from "./IconButton";
import { SectionTitle } from "./SectionTitle";
import { PostCard, type PostCardViewerMedia } from "./PostCard";
import { isVideoMedia, MediaPreview } from "./MediaPreview";
import { RepairAssistant } from "./RepairAssistant";
import { useAuth } from "../data/AuthContext";
import { getProfile as getStoredProfile, subscribeProfile } from "../data/profileStore";
import {
  createPost, createStory, getCurrentProfile, getMyRepairerProfile, getOrCreateConversation, getPublicMediaUrl,
  listCommunityFeed, listConversationMessages, listMessageRecipients, listMyConversations,
  listMyVendorApplications, listProducts, listRepairers, listStories, markConversationRead, recordPostView, recordStoryView,
  sendConversationMessage, setStoryLike, subscribeConversationMessages, subscribeMyConversationMessages,
  uploadMediaFromUri,
} from "../data/fixoraRepository";
import { BottomNav, MainRoute, useBottomNavVisibility } from "./BottomNav";

const repairImg = require("../assets/home/fixora-home-banner.png");
const courierImage = require("../assets/home/courier-product.png");
const homeCategoryTiles = [
  { id: "phones", label: "Phones", image: require("../assets/devices/phone-product.png") },
  { id: "tablets", label: "Tablets", image: require("../assets/devices/tablet-product.png") },
  { id: "computers", label: "Laptops & computers", image: require("../assets/devices/laptop-product.png") },
  { id: "parts", label: "Repair parts", image: require("../assets/devices/parts-product.png") },
  { id: "tools", label: "Tools & equipment", image: require("../assets/devices/tools-product.png") },
  { id: "accessories", label: "Accessories", image: require("../assets/devices/accessories-product.png") },
] as const;
const homeCategoryTerms: Record<string, string[]> = {
  phones: ["phone", "mobile"],
  tablets: ["tablet", "ipad"],
  computers: ["computer", "laptop"],
  parts: ["part", "component"],
  tools: ["tool", "equipment"],
  accessories: ["accessory", "accessories", "gadget"],
};
const menuRoutes: MainRoute[] = ["home", "repair", "community", "more"];

const repairSlides = [
  { title: "Cracked screen?", copy: "Get a careful screen replacement from a verified repairer.", image: "https://images.unsplash.com/photo-1601784551446-20c9e07cdbdb?auto=format&fit=crop&w=1000&q=85" },
  { title: "Battery draining fast?", copy: "Find the right battery check before you replace anything.", image: "https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1000&q=85" },
  { title: "Charging problems?", copy: "Diagnose the port, cable, or board with the right specialist.", image: "https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=1000&q=85" },
];

export function MainPager({ initial, messageTo, storyId }: { initial: MainRoute; messageTo?: string; storyId?: string }) {
  const router = useRouter();
  const { visibility, onScroll } = useBottomNavVisibility();
  const [communityOverlayOpen, setCommunityOverlayOpen] = useState(false);
  const initialIndex = menuRoutes.indexOf(initial);
  const [pageWidth, setPageWidth] = useState(0);
  const [activePageIndex, setActivePageIndex] = useState(initialIndex);
  const [visitedPages, setVisitedPages] = useState<Set<number>>(() => new Set([initialIndex]));
  const pageProgress = useRef(new Animated.Value(initialIndex)).current;
  const pageIndex = useRef(initialIndex);
  const trackPosition = useRef(new Animated.Value(0)).current;
  const selectMenu = useCallback((target: number) => {
    const selectedIndex = Math.max(0, Math.min(menuRoutes.length - 1, target));
    pageIndex.current = selectedIndex;
    setActivePageIndex(selectedIndex);
    setVisitedPages(current => {
      if (current.has(selectedIndex)) return current;
      const next = new Set(current);
      next.add(selectedIndex);
      return next;
    });
    pageProgress.stopAnimation();
    pageProgress.setValue(selectedIndex);
    trackPosition.setValue(-selectedIndex * pageWidth);
  }, [pageProgress, pageWidth, trackPosition]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (communityOverlayOpen || router.canGoBack()) return false;
      if (pageIndex.current > 0) {
        selectMenu(pageIndex.current - 1);
        return true;
      }
      return false;
    });
    return () => subscription.remove();
  }, [communityOverlayOpen, router, selectMenu]);

  return <SafeAreaView edges={["top"]} style={styles.safe}>
    <View style={styles.root}>
      {/* Main menu navigation is button-only; keep horizontal paging gestures out of this container. */}
      <View style={styles.viewport} onLayout={event => { const width = event.nativeEvent.layout.width; setPageWidth(width); trackPosition.setValue(-pageIndex.current * width); }}>
        <Animated.View style={[styles.track, { width: pageWidth ? pageWidth * menuRoutes.length : "400%", transform: [{ translateX: trackPosition }] }]}>
          <View style={[styles.page, { width: pageWidth || 1 }]}>{visitedPages.has(0) && <HomePage onScroll={onScroll} />}</View>
          <View style={[styles.page, { width: pageWidth || 1 }]}>{visitedPages.has(1) && <RepairPage onScroll={onScroll} />}</View>
          <View style={[styles.page, { width: pageWidth || 1 }]}>{visitedPages.has(2) && <CommunityPage onScroll={onScroll} onOverlayChange={setCommunityOverlayOpen} messageTo={messageTo} storyId={storyId} isActive={activePageIndex === 2} />}</View>
          <View style={[styles.page, { width: pageWidth || 1 }]}>{visitedPages.has(3) && <MorePage onScroll={onScroll} />}</View>
        </Animated.View>
      </View>
      {!communityOverlayOpen && <BottomNav active={menuRoutes[activePageIndex]} visibility={visibility} pageProgress={pageProgress} onSelect={index => selectMenu(index)} />}
    </View>
  </SafeAreaView>;
}

type PageProps = { onScroll: (event: any) => void; onOverlayChange?: (open: boolean) => void; messageTo?: string; storyId?: string; isActive?: boolean };

function HomePage({ onScroll }: PageProps) {
  const router = useRouter();
  const { session } = useAuth();
  const { width } = useWindowDimensions();
  const [repairers, setRepairers] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [avatarUrl, setAvatarUrl] = useState(() => getStoredProfile().avatarUrl);
  const smallTileWidth = Math.floor((width - 36 - 16) / 3);
  useEffect(() => {
    let active = true;
    if (!session) {
      setAvatarUrl("");
      return () => { active = false; };
    }
    const syncStoredProfile = () => setAvatarUrl(getStoredProfile().avatarUrl || "");
    syncStoredProfile();
    const unsubscribe = subscribeProfile(syncStoredProfile);
    getCurrentProfile()
      .then(profile => { if (active) setAvatarUrl(profile?.avatar_url || getStoredProfile().avatarUrl || ""); })
      .catch(error => console.warn("Home profile unavailable:", error instanceof Error ? error.message : error));
    return () => { active = false; unsubscribe(); };
  }, [session?.user.id]);
  useEffect(() => {
    let active = true;
    Promise.all([listRepairers(), listProducts()])
      .then(([repairerRows, productRows]) => {
        if (!active) return;
        setRepairers(repairerRows as any[]);
        setProducts(productRows as any[]);
      })
      .catch(error => console.warn("Home listings unavailable:", error instanceof Error ? error.message : error));
    return () => { active = false; };
  }, []);
  const formatPrice = (product: any) => {
    const amount = Number(product.price);
    if (!Number.isFinite(amount)) return "Price on request";
    const currency = String(product.currency || "GHS");
    try { return new Intl.NumberFormat("en-GH", { style: "currency", currency }).format(amount); }
    catch { return `${currency} ${amount.toLocaleString()}`; }
  };
  const categoryCount = (id: string) => {
    const terms = homeCategoryTerms[id] || [];
    return products.filter(product => terms.some(term => String(product.category || "").toLowerCase().includes(term))).length;
  };
  const openShopCategory = (id: string) => router.push({ pathname: "/shop", params: { category: id } } as never);
  return <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={homeStyles.content} onScroll={onScroll} scrollEventThrottle={16}>
    <View style={homeStyles.top}>
      <Pressable onPress={() => router.push("/profile" as never)} style={homeTileStyles.profileButton} accessibilityRole="button" accessibilityLabel="Open profile menu">
        {avatarUrl ? <Image source={{ uri: avatarUrl }} style={homeTileStyles.profileImage} /> : <View style={homeTileStyles.profileFallback}><Ionicons name="person-outline" size={18} color={colors.muted} /></View>}
      </Pressable>
      <IconButton name="notifications-outline" />
    </View>
    <Pressable style={[homeStyles.hero, homeTileStyles.hero]} onPress={() => router.push("/repair")}><Image source={repairImg} style={homeStyles.heroImage} resizeMode="cover" /><View style={homeStyles.overlay} /><View style={homeStyles.heroCopy}><Text style={homeStyles.heroKicker}>REPAIR, WITHOUT THE RUNAROUND</Text><Text style={homeStyles.heroTitle}>Find a trusted repairer near you.</Text><View style={homeStyles.heroButton}><Text style={homeStyles.heroButtonText}>Start a repair</Text><Ionicons name="arrow-forward" size={17} color="#fff" /></View></View></Pressable>
    <View style={[homeTileStyles.tileRow, homeTileStyles.firstTileRow]}>{homeCategoryTiles.slice(0, 3).map(item => <Pressable key={item.id} onPress={() => openShopCategory(item.id)} style={({ pressed }) => [homeTileStyles.categoryTile, { width: smallTileWidth }, pressed && homeStyles.pressed]}><Text style={homeTileStyles.categoryTitle}>{item.label}</Text><Text style={homeTileStyles.itemCount}>{categoryCount(item.id)} items</Text><Image source={item.image} style={homeTileStyles.categoryImage} resizeMode="contain" /></Pressable>)}</View>
    <View style={homeTileStyles.tileRow}>
      <Pressable onPress={() => router.push("/delivery" as never)} style={({ pressed }) => [homeTileStyles.courierTile, { width: smallTileWidth * 2 + 8 }, pressed && homeStyles.pressed]}><Text style={homeTileStyles.courierTitle}>Courier</Text><Text style={homeTileStyles.courierCopy}>Fast local delivery</Text><Image source={courierImage} style={homeTileStyles.courierImage} resizeMode="contain" /></Pressable>
      <Pressable onPress={() => router.push("/repair")} style={({ pressed }) => [homeTileStyles.bookTile, { width: smallTileWidth }, pressed && homeStyles.pressed]}><Text style={homeTileStyles.bookTitle}>Book a repairer</Text><Ionicons name="arrow-forward" size={19} color="#fff" style={homeTileStyles.bookArrow} /></Pressable>
    </View>
    <View style={homeTileStyles.tileRow}>{homeCategoryTiles.slice(3).map(item => <Pressable key={item.id} onPress={() => openShopCategory(item.id)} style={({ pressed }) => [homeTileStyles.categoryTile, { width: smallTileWidth }, pressed && homeStyles.pressed]}><Text style={homeTileStyles.categoryTitle}>{item.label}</Text><Text style={homeTileStyles.itemCount}>{categoryCount(item.id)} items</Text><Image source={item.image} style={homeTileStyles.categoryImage} resizeMode="contain" /></Pressable>)}</View>
    {repairers.length > 0 && <View style={homeStyles.popularSection}>
      <SectionTitle title="Approved repairers" action="See all" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={homeStyles.listRow}>
        {repairers.map(item => {
          const id = String(item.user_id || item.profile?.id || item.id);
          const name = item.business_name || item.profile?.full_name || item.profile?.username || "Repairer";
          const image = item.profile?.avatar_url;
          const area = item.service_area || item.profile?.location || "Location not listed";
          const rating = Number(item.average_rating);
          return <Pressable key={id} onPress={() => router.push({ pathname: "/profile/[id]", params: { id } } as never)} style={homeStyles.listCard}>
            {image ? <Image source={{ uri: image }} style={homeStyles.listImage} /> : <View style={[homeStyles.listImage, homeStyles.listImageEmpty]}><Ionicons name="construct-outline" size={25} color={colors.blue} /></View>}
            <Text style={homeStyles.listName} numberOfLines={1}>{name}</Text>
            <Text style={homeStyles.listMeta} numberOfLines={1}>{area}</Text>
            <Text style={homeStyles.listMeta}>{rating > 0 ? `★ ${rating.toFixed(1)}` : "Approved repairer"}</Text>
          </Pressable>;
        })}
      </ScrollView>
    </View>}
    {products.length > 0 && <View style={homeStyles.popularSection}>
      <SectionTitle title="Shop listings" action="Shop" />
      <View style={homeStyles.productRow}>{products.slice(0, 2).map(product => {
        const image = product.image_url || product.image || product.image_urls?.[0];
        return <Pressable key={String(product.id)} onPress={() => router.push(("/product/" + product.id) as never)} style={homeStyles.product}>
          {image ? <Image source={{ uri: image }} style={homeStyles.productImage} resizeMode="cover" /> : <View style={[homeStyles.productImage, homeStyles.listImageEmpty]}><Ionicons name="cube-outline" size={25} color={colors.muted} /></View>}
          <Text style={homeStyles.productName} numberOfLines={2}>{product.name}</Text>
          <Text style={homeStyles.productPrice}>{formatPrice(product)}</Text>
        </Pressable>;
      })}</View>
    </View>}
  </ScrollView>;
}

function RepairPage({ onScroll }: PageProps) {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const [repairSlide, setRepairSlide] = useState(0);
  const slideWidth = Math.max(width - 36, 280);
  const issues = ["Broken screen", "Battery", "Charging port", "Camera", "Speaker", "Water damage", "Software", "Motherboard"];
  const icons = ["phone-portrait-outline", "battery-half-outline", "flash-outline", "camera-outline", "volume-medium-outline", "water-outline", "code-slash-outline", "hardware-chip-outline"];
  const issueImages = ["https://images.unsplash.com/photo-1601784551446-20c9e07cdbdb?auto=format&fit=crop&w=700&q=85", "https://images.unsplash.com/photo-1609592424773-4a4e5f4d31f1?auto=format&fit=crop&w=700&q=85", "https://images.unsplash.com/photo-1583863788434-e58a36330cf0?auto=format&fit=crop&w=700&q=85", "https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=700&q=85", "https://images.unsplash.com/photo-1545454675-3531b543be5d?auto=format&fit=crop&w=700&q=85", "https://images.unsplash.com/photo-1559825481-12a05cc00344?auto=format&fit=crop&w=700&q=85", "https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=700&q=85", "https://images.unsplash.com/photo-1518779578993-ec3579fee39f?auto=format&fit=crop&w=700&q=85"];
  const issueEmojis = ["📱", "🔋", "⚡", "📸", "🔊", "💧", "🧩", "🛠️"];
  return <ScrollView contentContainerStyle={repairStyles.content} onScroll={onScroll} scrollEventThrottle={16}><View style={repairStyles.head}><IconButton name="chevron-back" onPress={() => router.back()} /><Text style={repairStyles.title}>Request a repair</Text><View style={{ width: 42 }} /></View><Text style={repairStyles.step}>1 of 3</Text><Text style={repairStyles.h1}>What needs fixing?</Text><Text style={repairStyles.sub}>Choose the issue and we’ll match you with verified repairers.</Text><ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} style={repairStyles.carousel} onMomentumScrollEnd={event => setRepairSlide(Math.round(event.nativeEvent.contentOffset.x / slideWidth))}>{repairSlides.map(slide => <View key={slide.title} style={[repairStyles.slide, { width: slideWidth }]}><Image source={{ uri: slide.image }} style={repairStyles.slideImage} resizeMode="cover" /><View style={repairStyles.slideShade} /><View style={repairStyles.slideCopy}><Text style={repairStyles.slideTitle}>{slide.title}</Text><Text style={repairStyles.slideText}>{slide.copy}</Text></View></View>)}</ScrollView><View style={repairStyles.slideDots}>{repairSlides.map((slide, index) => <View key={slide.title} style={[repairStyles.slideDot, index === repairSlide && repairStyles.slideDotActive]} />)}</View><Pressable onPress={() => router.push("/repair/select-device" as never)} style={({ pressed }) => [repairStyles.device, pressed && { opacity: 0.78 }]}><Ionicons name="phone-portrait-outline" size={25} color={colors.ink} /><View style={{ flex: 1 }}><Text style={repairStyles.deviceTitle}>iPhone 13 Pro</Text><Text style={repairStyles.deviceSub}>Tap to change device</Text></View><Ionicons name="chevron-forward" size={19} color={colors.muted} /></Pressable><View style={repairStyles.grid}>{issues.map((item, index) => <Pressable key={item} onPress={() => router.push(("/repair/options?issue=" + encodeURIComponent(item)) as never)} style={({ pressed }) => [repairStyles.issue, pressed && { transform: [{ scale: 0.97 }] }]}><Image source={{ uri: issueImages[index] }} style={repairStyles.issueImage} resizeMode="cover" /><Text style={repairStyles.issueEmoji}>{issueEmojis[index]}</Text><View style={repairStyles.issueBody}><View style={repairStyles.issueIcon}><Ionicons name={icons[index] as keyof typeof Ionicons.glyphMap} size={20} /></View><Text style={repairStyles.issueText}>{item}</Text></View></Pressable>)}</View><Pressable style={repairStyles.cta}><Text style={repairStyles.ctaText}>Continue</Text><Ionicons name="arrow-forward" size={18} color="#fff" /></Pressable></ScrollView>;
}

type CommunityStory = {
  id: string; author_id: string; name: string; image: string; profile_avatar_url?: string; media_type?: string; caption: string; created_at?: string;
  likes_count: number; liked_by_me: boolean; view_count?: number; views_count?: number; views?: number;
};
type MediaViewerSelection = { postId: string; mediaIndex: number; uri: string; isVideo: boolean };
type MessageSummary = {
  id: string; other_user?: { id: string; full_name?: string; username?: string; avatar_url?: string };
  last_message?: { body?: string; created_at?: string }; unread_count: number;
};
type MessageRecipient = { id: string; full_name?: string; username?: string; avatar_url?: string; location?: string };

function storyReplyParts(body?: string) {
  const match = String(body || "").match(/^Replied to your story(?: “([^”]*)”)?(?::\s*|\n)([\s\S]*)$/);
  return match ? { caption: match[1] || "", text: match[2] || "" } : null;
}

function formatRelativeTimestamp(value: string | undefined, now: number) {
  if (!value) return "";
  const timestamp = new Date(value).getTime();
  if (Number.isNaN(timestamp)) return "";
  const elapsed = Math.max(0, now - timestamp);
  if (elapsed < 10_000) return "Just now";
  if (elapsed < 60_000) return `${Math.floor(elapsed / 1_000)} sec ago`;
  if (elapsed < 3_600_000) return `${Math.floor(elapsed / 60_000)} min ago`;
  if (elapsed < 86_400_000) return `${Math.floor(elapsed / 3_600_000)} hr ago`;
  if (elapsed < 7 * 86_400_000) {
    const days = Math.floor(elapsed / 86_400_000);
    return `${days} day${days === 1 ? "" : "s"} ago`;
  }
  const date = new Date(timestamp);
  return `${String(date.getDate()).padStart(2, "0")}/${String(date.getMonth() + 1).padStart(2, "0")}/${date.getFullYear()}`;
}

function StoryTile({ story, count = 1, onPress }: { story: CommunityStory; count?: number; onPress: () => void }) {
  return <Pressable onPress={onPress} style={feedStyles.storyTile}>
    {story.media_type === "text" ? <View style={[feedStyles.storyImage, feedStyles.textStoryTile]}><Text style={feedStyles.storyTileText} numberOfLines={4}>{story.caption}</Text></View> : <Image source={{ uri: story.media_type === "video" ? story.profile_avatar_url || "" : story.image }} style={feedStyles.storyImage} />}
    <View style={feedStyles.storyShade} />
    <View style={feedStyles.storyRing}>{story.profile_avatar_url ? <Image source={{ uri: story.profile_avatar_url }} style={feedStyles.storyAvatar} /> : <View style={[feedStyles.storyAvatar, feedStyles.storyAvatarFallback]}><Ionicons name="person" size={18} color={colors.muted} /></View>}</View>
    {count > 1 && <View style={feedStyles.storyCountBadge}><Text style={feedStyles.storyCountText}>{count}</Text></View>}
    {story.media_type === "video" && <View style={feedStyles.storyVideoBadge}><Ionicons name="play" size={11} color="#fff" /></View>}
    <Text style={feedStyles.storyName} numberOfLines={2}>{story.name}</Text>
  </Pressable>;
}
function MessagesPage({ onClose, onOpenProfile, onUnreadCountChange, initialSelected }: { onClose: () => void; onOpenProfile: (id: string) => void; onUnreadCountChange: (count: number) => void; initialSelected: string | null }) {
  const slide = useRef(new Animated.Value(1)).current;
  const [selected, setSelected] = useState<string | null>(initialSelected);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [newMessageMode, setNewMessageMode] = useState(false);
  const [conversations, setConversations] = useState<MessageSummary[]>([]);
  const [messages, setMessages] = useState<any[]>([]);
  const messagesScroll = useRef<ScrollView | null>(null);
  const [recipients, setRecipients] = useState<MessageRecipient[]>([]);
  const [recipientSearch, setRecipientSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const active = conversations.find(item => item.id === selected);
  const activeName = active?.other_user?.full_name || active?.other_user?.username || "Conversation";
  const loadConversations = async () => {
    try {
      const rows = await listMyConversations() as MessageSummary[];
      setConversations(rows);
      onUnreadCountChange(rows.reduce((total, item) => total + Number(item.unread_count || 0), 0));
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load messages.");
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { Animated.timing(slide, { toValue: 0, duration: 520, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(); }, [slide]);
  useEffect(() => {
    if (initialSelected) {
      setSelected(initialSelected);
      setNewMessageMode(false);
    }
  }, [initialSelected]);
  useEffect(() => {
    void loadConversations();
    const unsubscribe = subscribeMyConversationMessages(() => { void loadConversations(); });
    return unsubscribe;
  }, []);
  useEffect(() => {
    const frame = requestAnimationFrame(() => messagesScroll.current?.scrollToEnd({ animated: true }));
    return () => cancelAnimationFrame(frame);
  }, [messages.length, selected]);
  useEffect(() => {
    if (!selected) { setMessages([]); return; }
    let activeRequest = true;
    const refresh = async () => {
      try {
        const rows = await listConversationMessages(selected);
        if (activeRequest) setMessages(rows as any[]);
        await markConversationRead(selected);
        if (activeRequest) void loadConversations();
      } catch (reason) {
        if (activeRequest) setError(reason instanceof Error ? reason.message : "Could not load this conversation.");
      }
    };
    void refresh();
    const unsubscribe = subscribeConversationMessages(selected, () => { void refresh(); });
    return () => { activeRequest = false; unsubscribe(); };
  }, [selected]);
  useEffect(() => {
    if (!newMessageMode) return;
    let activeRequest = true;
    listMessageRecipients(recipientSearch).then(rows => {
      if (activeRequest) setRecipients(rows as MessageRecipient[]);
    }).catch(reason => {
      if (activeRequest) setError(reason instanceof Error ? reason.message : "Could not find Fixora members.");
    });
    return () => { activeRequest = false; };
  }, [newMessageMode, recipientSearch]);
  const openRecipient = async (recipient: MessageRecipient) => {
    try {
      setError("");
      const conversationId = await getOrCreateConversation(recipient.id);
      await loadConversations();
      setSelected(conversationId);
      setNewMessageMode(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not start this conversation.");
    }
  };
  const sendMessage = async () => {
    const body = draft.trim();
    if (!body || !selected || sending) return;
    setSending(true);
    setError("");
    try {
      const sentMessage = await sendConversationMessage(selected, body);
      setDraft("");
      setMessages(current => current.some(message => message.id === sentMessage.id)
        ? current
        : [...current, { ...sentMessage, is_mine: true }]);
      void listConversationMessages(selected).then(rows => setMessages(rows as any[])).catch(reason => {
        console.warn("Sent message refresh unavailable:", reason instanceof Error ? reason.message : reason);
      });
      await loadConversations();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not send this message.");
    } finally {
      setSending(false);
    }
  };
  const formatMessageTime = (value?: string) => {
    if (!value) return "";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "" : date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  };
  return <Animated.View style={[feedStyles.messageOverlay, { opacity: slide.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), transform: [{ translateX: slide.interpolate({ inputRange: [0, 1], outputRange: [0, 420] }) }, { scale: slide.interpolate({ inputRange: [0, 1], outputRange: [1, 0.98] }) }] }]}>
      <KeyboardAvoidingView style={feedStyles.messageKeyboard} behavior={Platform.OS === "ios" ? "padding" : "height"} keyboardVerticalOffset={0}>
      <View style={feedStyles.messageHeader}>
        <Pressable onPress={assistantOpen ? () => setAssistantOpen(false) : selected ? () => setSelected(null) : newMessageMode ? () => setNewMessageMode(false) : onClose} hitSlop={10}><Ionicons name="arrow-back" size={23} color={colors.ink} /></Pressable>
        <View style={feedStyles.messageTitleWrap}><Text style={feedStyles.messageTitle}>{assistantOpen ? "Fixora Repair Guide" : selected ? activeName : newMessageMode ? "New message" : "Messages"}</Text>{(selected || assistantOpen) && <Text style={feedStyles.messageSubtitle}>{assistantOpen ? "Safe device repair advice" : "Conversation"}</Text>}</View>
        {!assistantOpen && !selected && !newMessageMode && <Pressable style={feedStyles.newMessageButton} hitSlop={8} onPress={() => setNewMessageMode(true)} accessibilityRole="button" accessibilityLabel="Start a new message"><Ionicons name="create-outline" size={21} color={colors.ink} /></Pressable>}
      </View>
      {assistantOpen ? <RepairAssistant onOpenRepairer={onOpenProfile} /> : selected ? <View style={feedStyles.chatBody}>
        <View style={feedStyles.chatIntro}>
          <Pressable onPress={() => active?.other_user?.id && onOpenProfile(active.other_user.id)} accessibilityRole="button" accessibilityLabel={"View " + activeName + " profile"}>
            {active?.other_user?.avatar_url ? <Image source={{ uri: active.other_user.avatar_url }} style={feedStyles.chatAvatar} /> : <View style={[feedStyles.chatAvatar, feedStyles.avatarFallback]}><Ionicons name="person" size={28} color={colors.muted} /></View>}
            <Text style={feedStyles.chatName}>{activeName}</Text>
          </Pressable>
        </View>
        <ScrollView ref={messagesScroll} style={feedStyles.sentMessages} contentContainerStyle={feedStyles.chatMessages} keyboardShouldPersistTaps="always">
          {messages.map(message => {
            const storyReply = storyReplyParts(message.body);
            return <View key={message.id} style={[feedStyles.sentBubble, storyReply && feedStyles.storyReplyMessage, !message.is_mine && feedStyles.receivedBubble]}>
            {storyReply && <View style={feedStyles.storyReplyMessageHeader}><Ionicons name="play-circle" size={14} color={message.is_mine ? "#fff" : colors.blue} /><Text style={[feedStyles.storyReplyMessageLabel, !message.is_mine && feedStyles.receivedText]}>Replied to a story{storyReply.caption ? ` · ${storyReply.caption}` : ""}</Text></View>}
            <Text style={[feedStyles.sentText, !message.is_mine && feedStyles.receivedText]}>{storyReply ? storyReply.text : message.body}</Text>
            <Text style={[feedStyles.messageTime, !message.is_mine && feedStyles.receivedTime]}>{formatMessageTime(message.created_at)}</Text>
          </View>;
          })}
          {!messages.length && <Text style={feedStyles.chatIntroText}>Start the conversation with a message.</Text>}
        </ScrollView>
        {!!error && <Text style={feedStyles.messageError}>{error}</Text>}
        <View style={feedStyles.chatComposer}><TextInput value={draft} onChangeText={setDraft} onSubmitEditing={sendMessage} returnKeyType="send" placeholder="Message..." placeholderTextColor={colors.muted} style={feedStyles.messageInput} /><Pressable onPress={sendMessage} disabled={sending} hitSlop={8} accessibilityRole="button" accessibilityLabel="Send message"><Ionicons name="arrow-up-circle" size={30} color={draft.trim() && !sending ? colors.blue : colors.line} /></Pressable></View>
      </View> : <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={feedStyles.messageList} keyboardShouldPersistTaps="always">
        {newMessageMode ? <>
          <Text style={feedStyles.newMessageHint}>Choose a Fixora member to start a conversation.</Text>
          <View style={feedStyles.recipientSearch}><Ionicons name="search-outline" size={18} color={colors.muted} /><TextInput value={recipientSearch} onChangeText={setRecipientSearch} placeholder="Search members" placeholderTextColor={colors.muted} style={feedStyles.messageInput} /></View>
          {recipients.map(item => <Pressable key={item.id} onPress={() => void openRecipient(item)} style={({ pressed }) => [feedStyles.messageRow, pressed && feedStyles.pressed]}>
            {item.avatar_url ? <Image source={{ uri: item.avatar_url }} style={feedStyles.messageAvatar} /> : <View style={[feedStyles.messageAvatar, feedStyles.avatarFallback]}><Ionicons name="person" size={20} color={colors.muted} /></View>}
            <View style={feedStyles.messageCopy}><Text style={feedStyles.messageName}>{item.full_name || item.username || "Fixora member"}</Text><Text style={feedStyles.messagePreview}>{item.location || (item.username ? `@${item.username}` : "")}</Text></View>
          </Pressable>)}
          {!recipients.length && <Text style={feedStyles.emptyMessages}>No members found.</Text>}
        </> : <>
          {loading && <Text style={feedStyles.emptyMessages}>Loading conversations…</Text>}
          {!!error && <Text style={feedStyles.messageError}>{error}</Text>}
          <Pressable onPress={() => { setSelected(null); setAssistantOpen(true); }} style={({ pressed }) => [feedStyles.messageRow, pressed && feedStyles.pressed]}>
            <View style={[feedStyles.messageAvatar, { backgroundColor: colors.blue, alignItems: "center", justifyContent: "center" }]}><Ionicons name="construct-outline" size={20} color="#fff" /></View>
            <View style={feedStyles.messageCopy}><Text style={feedStyles.messageName}>Fixora Repair Guide</Text><Text style={feedStyles.messagePreview}>Safe repair advice and nearby professionals</Text></View>
            <Ionicons name="chevron-forward" size={17} color={colors.muted} />
          </Pressable>
          {conversations.map(item => {
            const user = item.other_user;
            const name = user?.full_name || user?.username || "Fixora member";
            return <Pressable key={item.id} onPress={() => setSelected(item.id)} style={({ pressed }) => [feedStyles.messageRow, pressed && feedStyles.pressed]}>
              {user?.avatar_url ? <Image source={{ uri: user.avatar_url }} style={feedStyles.messageAvatar} /> : <View style={[feedStyles.messageAvatar, feedStyles.avatarFallback]}><Ionicons name="person" size={20} color={colors.muted} /></View>}
              <View style={feedStyles.messageCopy}><Text style={feedStyles.messageName}>{name}</Text><Text style={feedStyles.messagePreview} numberOfLines={1}>{storyReplyParts(item.last_message?.body)?.caption ? `↪ Replied to story: ${storyReplyParts(item.last_message?.body)?.caption}` : storyReplyParts(item.last_message?.body) ? "↪ Replied to a story" : item.last_message?.body || "No messages yet"}</Text></View>
              <View style={feedStyles.messageMeta}>{item.unread_count > 0 && <View style={feedStyles.unread}><Text style={feedStyles.unreadText}>{item.unread_count}</Text></View>}</View>
            </Pressable>;
          })}
          {!loading && conversations.length === 0 && !error && <Text style={feedStyles.emptyMessages}>No conversations yet. Start a message with a Fixora member.</Text>}
        </>}
      </ScrollView>}
    </KeyboardAvoidingView>
  </Animated.View>;
}
function CommunityPage({ onScroll, onOverlayChange, messageTo, storyId, isActive = true }: PageProps) {
  const router = useRouter();
  const { session } = useAuth();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [routeFocused, setRouteFocused] = useState(false);
  useFocusEffect(useCallback(() => {
    setRouteFocused(true);
    return () => setRouteFocused(false);
  }, []));
  const [appIsActive, setAppIsActive] = useState(AppState.currentState === "active");
  const communityIsActive = isActive && routeFocused && appIsActive;
  const [story, setStory] = useState<CommunityStory | null>(null);
  const currentStoryIdRef = useRef<string | null>(null);
  const advancedStoryIdRef = useRef<string | null>(null);
  const [stories, setStories] = useState<CommunityStory[]>([]);
  const storyGroups = Array.from(stories.reduce((groups, item) => {
    const key = item.author_id || item.id;
    const group = groups.get(key) || [];
    group.push(item);
    groups.set(key, group);
    return groups;
  }, new Map<string, CommunityStory[]>()).values());
  const [feedRows, setFeedRows] = useState<any[]>([]);
  const [activeFeedPostId, setActiveFeedPostId] = useState<string | null>(null);
  const [mediaViewer, setMediaViewer] = useState<MediaViewerSelection | null>(null);
  const postLayouts = useRef(new Map<string, { y: number; height: number }>());
  const recordedPostViews = useRef(new Set<string>());
  const feedScrollY = useRef(0);
  const feedViewportHeight = useRef(0);
  const [clockNow, setClockNow] = useState(() => Date.now());
  const [commenterAvatar, setCommenterAvatar] = useState(() => getStoredProfile().avatarUrl || "");
  const [messagesOpen, setMessagesOpen] = useState(false);
  const [composeOpen, setComposeOpen] = useState(false);
  const [composeFabVisible, setComposeFabVisible] = useState(true);
  const composeFabVisibleRef = useRef(true);
  const composeFabOpacity = useRef(new Animated.Value(1)).current;
  const lastFeedScrollY = useRef(0);
  const [postDraft, setPostDraft] = useState("");
  const [postImages, setPostImages] = useState<ImagePicker.ImagePickerAsset[]>([]);
  const [uploadingPost, setUploadingPost] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [storyReplyText, setStoryReplyText] = useState("");
  const [storyDraft, setStoryDraft] = useState("");
  const [storyTextOpen, setStoryTextOpen] = useState(false);
  const [storyPickerOpen, setStoryPickerOpen] = useState(false);
  const [sendingStoryReply, setSendingStoryReply] = useState(false);
  const [uploadingStory, setUploadingStory] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [initialMessageRecipient, setInitialMessageRecipient] = useState<string | null>(null);
  const [storyReturn, setStoryReturn] = useState<{ kind: "community" | "messages"; recipient: string | null }>({ kind: "community", recipient: null });
  const storyLikePending = useRef(new Set<string>());
  const storyLikeTapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const storyHeartValue = useRef(new Animated.Value(0)).current;
  const storyPausedRef = useRef(false);
  const storyPauseRef = useRef<() => void>(() => {});
  const storyProgressValue = useRef(new Animated.Value(0)).current;
  const storyRemainingMs = useRef(5_000);
  const storyAnimationDuration = useRef(5_000);
  const storyAnimationStartedAt = useRef(Date.now());
  const dimensions = useRef({ width, height });
  dimensions.current = { width, height };
  const recordPostViewOnce = (postId: string) => {
    if (!session?.user.id || recordedPostViews.current.has(postId)) return;
    recordedPostViews.current.add(postId);
    void recordPostView(postId)
      .then(count => setFeedRows(rows => rows.map(row => String(row.id) === postId ? { ...row, view_count: count } : row)))
      .catch(error => {
        recordedPostViews.current.delete(postId);
        console.warn("Post view was not saved:", error instanceof Error ? error.message : error);
      });
  };
  useEffect(() => { recordedPostViews.current.clear(); }, [session?.user.id]);
  const checkVisiblePostViews = () => {
    if (!communityIsActive || !feedViewportHeight.current) return;
    const top = feedScrollY.current;
    setActiveFeedPostId(visibleVideo(postLayouts.current, videoIds, top, feedViewportHeight.current, recordPostViewOnce));
  };
  const handleCommunityScroll = (event: any) => {
    onScroll(event);
    const nextY = Math.max(0, event.nativeEvent.contentOffset.y);
    feedScrollY.current = nextY;
    checkVisiblePostViews();
    const delta = nextY - lastFeedScrollY.current;
    if (nextY > 8 && Math.abs(delta) < 3) return;
    lastFeedScrollY.current = nextY;
    const nextVisible = nextY <= 8 || delta < 0;
    if (nextVisible === composeFabVisibleRef.current) return;
    composeFabVisibleRef.current = nextVisible;
    setComposeFabVisible(nextVisible);
    Animated.timing(composeFabOpacity, {
      toValue: nextVisible ? 1 : 0,
      duration: 340,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  };
  const canNativeBack = useRef(router.canGoBack());
  canNativeBack.current = router.canGoBack();
  useEffect(() => {
    const subscription = AppState.addEventListener("change", state => setAppIsActive(state === "active"));
    return () => subscription.remove();
  }, []);
  useEffect(() => {
    if (communityIsActive) {
      const frame = requestAnimationFrame(checkVisiblePostViews);
      return () => cancelAnimationFrame(frame);
    }
    setMediaViewer(null);
    currentStoryIdRef.current = null;
    setStory(null);
    return undefined;
  }, [communityIsActive]);
  useEffect(() => {
    if (!story) return;
    const timer = setInterval(() => setClockNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, [story?.id]);
  useEffect(() => {
    let mounted = true;
    const refreshUnread = () => listMyConversations().then(rows => {
      if (mounted) setUnreadCount((rows as MessageSummary[]).reduce((total, item) => total + Number(item.unread_count || 0), 0));
    }).catch(error => console.warn("Supabase conversations unavailable:", error instanceof Error ? error.message : error));
    listCommunityFeed().then(rows => { if (mounted) setFeedRows(rows as any[]); })
      .catch(error => console.warn("Supabase community feed unavailable:", error instanceof Error ? error.message : error));
    listStories().then(rows => { if (mounted) setStories(rows as CommunityStory[]); })
      .catch(error => console.warn("Supabase stories unavailable:", error instanceof Error ? error.message : error));
    void refreshUnread();
    const unsubscribe = subscribeMyConversationMessages(() => { void refreshUnread(); });
    return () => { mounted = false; unsubscribe(); };
  }, []);
  useEffect(() => {
    if (!session?.user.id) {
      setCommenterAvatar("");
      return;
    }
    let active = true;
    const syncStoredProfile = () => {
      const profile = getStoredProfile();
      setCommenterAvatar(profile.avatarUrl || "");
      setFeedRows(rows => rows.map(row => String(row.author_id || row.user_id || "") === session.user.id
        ? {
            ...row,
            full_name: profile.name || row.full_name,
            username: profile.handle.replace(/^@/, "") || row.username,
            avatar_url: profile.avatarUrl || row.avatar_url || "",
          }
        : row));
    };
    syncStoredProfile();
    const unsubscribe = subscribeProfile(syncStoredProfile);
    getCurrentProfile()
      .then(profile => {
        if (active) setCommenterAvatar(profile?.avatar_url || getStoredProfile().avatarUrl || "");
      })
      .catch(error => console.warn("Comment composer profile unavailable:", error instanceof Error ? error.message : error));
    return () => { active = false; unsubscribe(); };
  }, [session?.user.id]);
  useEffect(() => { onOverlayChange?.(Boolean(story || messagesOpen || composeOpen || storyTextOpen || storyPickerOpen)); }, [story, messagesOpen, composeOpen, storyTextOpen, storyPickerOpen, onOverlayChange]);
  useEffect(() => {
    if (!messageTo) return;
    let active = true;
    getOrCreateConversation(messageTo).then(conversationId => {
      if (!active) return;
      setInitialMessageRecipient(conversationId);
      setMessagesOpen(true);
    }).catch(reason => {
      if (active) Alert.alert("Message not started", reason instanceof Error ? reason.message : "Please try again.");
    });
    return () => { active = false; };
  }, [messageTo]);
  const toggleStoryLike = async (item: CommunityStory) => {
    if (storyLikePending.current.has(item.id)) return;
    storyLikePending.current.add(item.id);
    const next = !item.liked_by_me;
    const update = (current: CommunityStory) => current.id === item.id
      ? { ...current, liked_by_me: next, likes_count: Math.max(0, current.likes_count + (next ? 1 : -1)) }
      : current;
    const rollback = (current: CommunityStory) => current.id === item.id
      ? { ...current, liked_by_me: item.liked_by_me, likes_count: item.likes_count }
      : current;
    setStories(current => current.map(update));
    setStory(current => current ? update(current) : current);
    try { await setStoryLike(item.id, next); }
    catch (reason) {
      setStories(current => current.map(rollback));
      setStory(current => current ? rollback(current) : current);
      Alert.alert("Story like not saved", reason instanceof Error ? reason.message : "Please try again.");
    } finally { storyLikePending.current.delete(item.id); }
  };
  const animateStoryLike = () => {
    storyHeartValue.stopAnimation();
    storyHeartValue.setValue(0);
    Animated.sequence([
      Animated.timing(storyHeartValue, { toValue: 1, duration: 180, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.delay(360),
      Animated.timing(storyHeartValue, { toValue: 0, duration: 260, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
    ]).start();
  };
  const handleStoryMediaTap = (item: CommunityStory) => {
    if (storyLikeTapTimer.current) {
      clearTimeout(storyLikeTapTimer.current);
      storyLikeTapTimer.current = null;
      animateStoryLike();
      if (!item.liked_by_me) void toggleStoryLike(item);
      return;
    }
    storyLikeTapTimer.current = setTimeout(() => {
      storyLikeTapTimer.current = null;
    }, 280);
  };
  useEffect(() => {
    if (storyLikeTapTimer.current) {
      clearTimeout(storyLikeTapTimer.current);
      storyLikeTapTimer.current = null;
    }
    return () => {
      if (storyLikeTapTimer.current) clearTimeout(storyLikeTapTimer.current);
    };
  }, [story?.id]);
  const openStory = (item: CommunityStory, returnToMessages = false, recipient: string | null = null) => {
    setStoryReplyText("");
    storyPausedRef.current = false;
    setStoryReturn({ kind: returnToMessages ? "messages" : "community", recipient });
    if (currentStoryIdRef.current !== item.id) advancedStoryIdRef.current = null;
    currentStoryIdRef.current = item.id;
    setStory({ ...item, view_count: Number(item.view_count ?? item.views_count ?? item.views ?? 0) });
    void recordStoryView(item).then(viewCount => {
      setStories(current => current.map(row => row.id === item.id ? { ...row, view_count: viewCount } : row));
      setStory(current => current?.id === item.id ? { ...current, view_count: viewCount } : current);
    }).catch(reason => console.warn("Story view was not saved:", reason instanceof Error ? reason.message : reason));
  };
  useEffect(() => {
    if (!storyId) return;
    const matchingStory = stories.find(item => item.id === storyId);
    if (matchingStory && story?.id !== matchingStory.id) openStory(matchingStory);
  }, [storyId, stories]);
  const closeStory = () => { currentStoryIdRef.current = null; setStory(null); if (storyReturn.kind === "messages") { setMessagesOpen(true); setInitialMessageRecipient(storyReturn.recipient); } setStoryReturn({ kind: "community", recipient: null }); };
  const moveStory = (direction: -1 | 1) => {
    if (!story) return;
    const groupIndex = storyGroups.findIndex(group => group.some(item => item.id === story.id));
    if (groupIndex < 0) { closeStory(); return; }
    const group = storyGroups[groupIndex];
    const storyIndex = group.findIndex(item => item.id === story.id);
    const nextStoryIndex = storyIndex + direction;
    if (nextStoryIndex >= 0 && nextStoryIndex < group.length) { setStoryReplyText(""); openStory(group[nextStoryIndex]); return; }
    const nextGroupIndex = groupIndex + direction;
    if (nextGroupIndex < 0) return;
    if (nextGroupIndex >= storyGroups.length) { closeStory(); return; }
    const nextGroup = storyGroups[nextGroupIndex];
    setStoryReplyText("");
    openStory(direction > 0 ? nextGroup[0] : nextGroup[nextGroup.length - 1]);
  };
  const createStoryFromLibrary = async (mediaKind: "image" | "video") => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) { Alert.alert("Photo access needed", "Allow photo access to upload a story."); return; }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: mediaKind === "video" ? ["videos"] : ["images"], allowsMultipleSelection: false, selectionLimit: 1, quality: 0.85,
    });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    setUploadingStory(true);
    try {
      const mimeType = asset.mimeType || (mediaKind === "video" ? "video/mp4" : "image/jpeg");
      const extension = asset.fileName?.split(".").pop()?.toLowerCase() || mimeType.split("/")[1] || (mediaKind === "video" ? "mp4" : "jpg");
      const upload = await uploadMediaFromUri("post-media", `stories/${Date.now()}.${extension}`, asset.uri, mimeType);
      await createStory(getPublicMediaUrl("post-media", upload.path), "", mediaKind);
      setStories(await listStories() as CommunityStory[]);
    } catch (reason) { Alert.alert("Story not uploaded", reason instanceof Error ? reason.message : "Please try again."); }
    finally { setUploadingStory(false); }
  };
  const chooseStoryCreation = () => setStoryPickerOpen(true);
  const publishTextStory = async () => {
    const caption = storyDraft.trim();
    if (!caption || uploadingStory) return;
    setUploadingStory(true);
    try {
      await createStory("", caption, "text");
      setStories(await listStories() as CommunityStory[]);
      setStoryDraft("");
      setStoryTextOpen(false);
    } catch (reason) {
      Alert.alert("Story not published", reason instanceof Error ? reason.message : "Please try again.");
    } finally {
      setUploadingStory(false);
    }
  };
  const sendStoryReply = async () => {
    const text = storyReplyText.trim();
    if (!text || !story || sendingStoryReply) return;
    storyPauseRef.current();
    setSendingStoryReply(true);
    try {
      const conversationId = await getOrCreateConversation(story.author_id);
      const context = story.caption ? `Replied to your story “${story.caption}”:\n${text}` : `Replied to your story:\n${text}`;
      await sendConversationMessage(conversationId, context);
      setInitialMessageRecipient(conversationId);
      setStoryReplyText("");
      setStory(null);
      setMessagesOpen(true);
    } catch (reason) { Alert.alert("Reply not sent", reason instanceof Error ? reason.message : "Please try again."); }
    finally { setSendingStoryReply(false); }
  };
  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (story) { closeStory(); return true; }
      if (messagesOpen) { setMessagesOpen(false); setInitialMessageRecipient(null); return true; }
      if (storyPickerOpen) { setStoryPickerOpen(false); return true; }
      if (storyTextOpen) { setStoryTextOpen(false); return true; }
      if (composeOpen) { setComposeOpen(false); return true; }
      if (searchOpen) { setSearchOpen(false); setSearchText(""); return true; }
      return false;
    });
    return () => subscription.remove();
  }, [story, messagesOpen, composeOpen, storyTextOpen, storyPickerOpen, searchOpen, storyReturn]);
  const pickPostImages = async (source: "camera" | "library") => {
    const permission = source === "camera"
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(source === "camera" ? "Camera access needed" : "Photo access needed",
        source === "camera" ? "Allow camera access to take a post photo." : "Allow photo access to choose post photos.");
      return;
    }
    const result = source === "camera"
      ? await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.85 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images", "videos"], allowsMultipleSelection: true, selectionLimit: 4, quality: 0.85 });
    if (!result.canceled) setPostImages(current => [...current, ...result.assets].slice(0, 4));
  };
  const publishPost = async () => {
    const text = postDraft.trim();
    if ((!text && !postImages.length) || uploadingPost) return;
    setUploadingPost(true);
    try {
      const mediaUrls = await Promise.all(postImages.map(async (asset, index) => {
        const extension = asset.fileName?.split(".").pop()?.toLowerCase() || asset.mimeType?.split("/")[1] || "jpg";
        const uploaded = await uploadMediaFromUri(
          "post-media",
          `posts/${Date.now()}-${index}.${extension}`,
          asset.uri,
          asset.mimeType || (asset.type === "video" ? "video/mp4" : "image/jpeg"),
        );
        return getPublicMediaUrl("post-media", uploaded.path);
      }));
      await createPost(text, mediaUrls);
      setPostDraft("");
      setPostImages([]);
      setComposeOpen(false);
      setFeedRows(await listCommunityFeed() as any[]);
    } catch (error) {
      Alert.alert("Post not published", error instanceof Error ? error.message : "Please try again.");
    } finally {
      setUploadingPost(false);
    }
  };
  const posts = feedRows.map(post => ({
    id: String(post.id),
    authorId: String(post.author_id || post.user_id || ""),
    name: post.full_name || post.username || "Fixora member",
    handle: post.username ? "@" + post.username : "@community-member",
    authorImage: post.avatar_url || "",
    verified: Boolean(post.is_verified),
    createdAt: post.created_at,
    text: post.body || "",
    image: post.media_urls?.[0] || "",
    images: Array.isArray(post.media_urls) ? post.media_urls.filter(Boolean) : post.image_url ? [post.image_url] : [],
    likes: String(post.like_count ?? 0),
    comments: String(post.comment_count ?? 0),
    reposts: String(post.repost_count ?? 0),
    views: post.view_count ?? post.views_count ?? post.views,
    liked: Boolean(post.liked_by_me),
    reposted: Boolean(post.reposted_by_me),
    saved: Boolean(post.saved_by_me),
    initialComments: [] as string[],
  }));
  const query = searchText.trim().toLowerCase();
  const visiblePosts = posts.filter(post => !query || [post.name, post.handle, post.text].some(value => value.toLowerCase().includes(query)));
  const videoIds = new Set<string>(visiblePosts
    .filter(post => post.images?.some((uri: string) => isVideoMedia(uri)) || isVideoMedia(post.image))
    .map(post => post.id));
  const layoutIds = JSON.stringify(visiblePosts.map(post => post.id));
  useEffect(() => {
    const ids = new Set(JSON.parse(layoutIds));
    for (const id of postLayouts.current.keys()) {
      if (!ids.has(id)) postLayouts.current.delete(id);
    }
    if (!mediaViewer) checkVisiblePostViews();
  }, [layoutIds, mediaViewer]);
  const photoViewerItems = visiblePosts.flatMap(post => post.images
    .map((uri, mediaIndex) => ({ postId: post.id, mediaIndex, uri, isVideo: false }))
    .filter(item => Boolean(item.uri) && !isVideoMedia(item.uri)));
  const videoViewerItems = visiblePosts.flatMap(post => post.images
    .map((uri, mediaIndex) => ({ postId: post.id, mediaIndex, uri, isVideo: true }))
    .filter(item => Boolean(item.uri) && isVideoMedia(item.uri)));
  const viewerItems = mediaViewer?.isVideo ? videoViewerItems : photoViewerItems;
  const moveMediaViewer = (direction: -1 | 1) => {
    if (!mediaViewer) return;
    const index = viewerItems.findIndex(item => item.postId === mediaViewer.postId && item.mediaIndex === mediaViewer.mediaIndex);
    const nextIndex = nextMediaIndex(index, direction, viewerItems.length, mediaViewer.isVideo);
    if (nextIndex < 0) return;
    const next = viewerItems[nextIndex];
    recordPostViewOnce(next.postId);
    setActiveFeedPostId(next.postId);
    setMediaViewer(next);
  };
  const openPostMedia = (postId: string, mediaIndex: number, uri: string) => {
    if (!uri) return;
    recordPostViewOnce(postId);
    setActiveFeedPostId(postId);
    setMediaViewer({ postId, mediaIndex, uri, isVideo: isVideoMedia(uri) });
  };
  const moveStoryRef = useRef(moveStory);
  moveStoryRef.current = moveStory;
  const advanceStoryOnce = (expectedStoryId: string) => {
    if (currentStoryIdRef.current !== expectedStoryId || advancedStoryIdRef.current === expectedStoryId) return;
    advancedStoryIdRef.current = expectedStoryId;
    moveStoryRef.current(1);
  };
  const storyPan = useRef(PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, gesture) => {
      const size = dimensions.current;
      const startsAtSystemEdge = gesture.x0 < 26 || gesture.x0 > size.width - 26;
      if (startsAtSystemEdge && canNativeBack.current) return false;
      return Math.abs(gesture.dx) > 14 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.15;
    },
    onPanResponderTerminationRequest: () => false,
    onPanResponderRelease: (_, gesture) => {
      const size = dimensions.current;
      const startsAtSystemEdge = gesture.x0 < 26 || gesture.x0 > size.width - 26;
      if (startsAtSystemEdge && !canNativeBack.current && gesture.dx > 55) { moveStoryRef.current(-1); return; }
      if (gesture.dx <= -55) moveStoryRef.current(1);
      else if (gesture.dx >= 55) moveStoryRef.current(-1);
    },
  })).current;
  const runStoryProgress = (duration: number, storyId: string) => {
    storyAnimationDuration.current = duration;
    storyAnimationStartedAt.current = Date.now();
    Animated.timing(storyProgressValue, { toValue: 1, duration, useNativeDriver: false })
      .start(({ finished }) => { if (finished) advanceStoryOnce(storyId); });
  };
  const pauseStory = () => {
    if (!story || storyPausedRef.current) return;
    storyProgressValue.stopAnimation();
    storyRemainingMs.current = Math.max(0, storyAnimationDuration.current - (Date.now() - storyAnimationStartedAt.current));
    storyPausedRef.current = true;
  };
  const resumeStory = () => {
    if (!story || !storyPausedRef.current) return;
    storyPausedRef.current = false;
    const duration = Math.max(1, storyRemainingMs.current);
    runStoryProgress(duration, story.id);
  };
  storyPauseRef.current = pauseStory;
  const currentStoryGroup = story ? storyGroups.find(group => group.some(item => item.id === story.id)) : undefined;
  const currentStoryIndex = currentStoryGroup?.findIndex(item => item.id === story?.id) ?? -1;
  useEffect(() => {
    if (!story) {
      storyProgressValue.stopAnimation();
      storyProgressValue.setValue(0);
      storyPausedRef.current = false;
      return;
    }
    storyProgressValue.setValue(0);
    storyPausedRef.current = false;
    const duration = story.media_type === "video" ? 15_000 : 5_000;
    storyRemainingMs.current = duration;
    runStoryProgress(duration, story.id);
    return () => storyProgressValue.stopAnimation();
  }, [story?.id, story?.media_type, storyProgressValue]);
  return <View style={feedStyles.root}>
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={feedStyles.content} onLayout={event => { feedViewportHeight.current = event.nativeEvent.layout.height; checkVisiblePostViews(); }} onScroll={handleCommunityScroll} scrollEventThrottle={16}>
      <View style={feedStyles.head}><Text style={feedStyles.title}>Feed</Text><View style={feedStyles.icons}><IconButton name="search-outline" onPress={() => setSearchOpen(value => !value)} /><Pressable onPress={() => { setInitialMessageRecipient(null); setMessagesOpen(true); }} style={feedStyles.messageButton} accessibilityRole="button" accessibilityLabel={unreadCount ? `${unreadCount} unread messages` : "Messages"}><Ionicons name="chatbubble-ellipses-outline" size={22} color={colors.ink} />{unreadCount > 0 && <View style={feedStyles.messageDot}><Text style={feedStyles.messageDotText}>{unreadCount > 99 ? "99+" : unreadCount}</Text></View>}</Pressable></View></View>
      {searchOpen && <Motion.View entering={FadeInDown.duration(200)} style={feedStyles.communitySearchRow}><Ionicons name="search-outline" size={18} color={colors.muted} /><TextInput autoFocus value={searchText} onChangeText={setSearchText} placeholder="Search posts and people" placeholderTextColor={colors.muted} returnKeyType="search" style={feedStyles.communitySearchInput} /><Pressable onPress={() => { setSearchText(""); setSearchOpen(false); }} hitSlop={8} accessibilityLabel="Close search"><Ionicons name="close-circle" size={19} color={colors.muted} /></Pressable></Motion.View>}
      <View style={feedStyles.tabs}><Text style={[feedStyles.tab, feedStyles.active]}>For You</Text><Text style={feedStyles.tab}>Following</Text></View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={feedStyles.stories}>
        <Pressable disabled={uploadingStory} onPress={chooseStoryCreation} style={({ pressed }) => [feedStyles.storyTile, feedStyles.createStory, pressed && feedStyles.pressed]}><View style={feedStyles.createStoryTop}><View style={feedStyles.createAvatar}><Ionicons name={uploadingStory ? "hourglass-outline" : "image-outline"} size={27} color={colors.muted} /></View><View style={feedStyles.plus}><Ionicons name="add" size={21} color="#fff" /></View></View><Text style={feedStyles.createText}>{uploadingStory ? "Uploading…" : "Create story"}</Text></Pressable>
        {storyGroups.map(group => <StoryTile key={group[0].author_id || group[0].id} story={group[0]} count={group.length} onPress={() => openStory(group[0])} />)}
      </ScrollView>
      {visiblePosts.map((post, index) => {
        const viewerMedia: PostCardViewerMedia | null = mediaViewer?.postId === post.id
          ? { ...mediaViewer, singleVideo: videoViewerItems.length === 1, onClose: () => setMediaViewer(null), onNavigate: moveMediaViewer }
          : null;
        return <PostCard key={post.id} postId={post.id} authorId={post.authorId} authorImage={post.authorImage} commenterAvatar={commenterAvatar} verified={post.verified} createdAt={post.createdAt} initialLiked={post.liked} initialReposted={post.reposted} initialSaved={post.saved} likes={post.likes} comments={post.comments} reposts={post.reposts} views={post.views} delay={Math.min(index, 5) * 80} name={post.name} handle={post.handle} text={post.text} image={post.image} images={post.images} initialComments={post.initialComments}
          onMediaOpen={mediaIndex => openPostMedia(post.id, mediaIndex, post.images[mediaIndex] || "")}
          onPostLayout={(postId, y, cardHeight) => { postLayouts.current.set(postId, { y, height: cardHeight }); checkVisiblePostViews(); }}
          mediaPlaybackActive={communityIsActive && activeFeedPostId === post.id && !messagesOpen && !composeOpen && !storyTextOpen && !storyPickerOpen}
          pausePreviewPlayback={Boolean(story || mediaViewer || messagesOpen || composeOpen || storyTextOpen || storyPickerOpen)}
          viewerMedia={viewerMedia} />;
      })}
      {visiblePosts.length === 0 && <Text style={feedStyles.noSearchResults}>No posts or people match “{searchText.trim()}”.</Text>}
    </ScrollView>
    {!story && !messagesOpen && <Animated.View pointerEvents={composeFabVisible ? "auto" : "none"} style={[feedStyles.fabMotion, { bottom: Math.max(insets.bottom, 14) + 76, opacity: composeFabOpacity, transform: [{ translateY: composeFabOpacity.interpolate({ inputRange: [0, 1], outputRange: [34, 0] }) }] }]}><Pressable onPress={() => setComposeOpen(true)} style={({ pressed }) => [feedStyles.fab, pressed && feedStyles.fabPressed]} accessibilityRole="button" accessibilityLabel="Create a community post"><Ionicons name="add" size={32} color="#fff" /></Pressable></Animated.View>}
    {story && <View style={feedStyles.storyViewer}>
      {story.media_type === "text" ? <View style={[feedStyles.storyViewerImage, feedStyles.textStoryBackground]}><Text style={feedStyles.textStoryCopy}>{story.caption}</Text></View> : <MediaPreview key={story.id} uri={story.image} mediaType={story.media_type} style={feedStyles.storyViewerImage} muted={false} loop={false} playing={communityIsActive} onPlaybackEnd={() => advanceStoryOnce(story.id)} />}
      <View style={feedStyles.storyViewerShade} />
      <Animated.View pointerEvents="none" style={[feedStyles.storyHeartOverlay, {
        opacity: storyHeartValue,
        transform: [{ scale: storyHeartValue.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0.45, 1.15, 1] }) }],
      }]}><Ionicons name="heart" size={104} color="#fff" /></Animated.View>
      <View {...storyPan.panHandlers} collapsable={false} style={feedStyles.storyGestureSurface}>
        <Pressable style={feedStyles.storyPreviousZone} onPress={() => moveStory(-1)} accessibilityRole="button" accessibilityLabel="Previous story" />
        <Pressable style={feedStyles.storyPauseZone} onPressIn={pauseStory} onPressOut={resumeStory} onPress={() => handleStoryMediaTap(story)} accessibilityRole="button" accessibilityLabel="Hold to pause story or double tap to like" accessibilityHint="Release to resume, or double tap to like the story" />
        <Pressable style={feedStyles.storyNextZone} onPress={() => moveStory(1)} accessibilityRole="button" accessibilityLabel="Next story" />
      </View>
      <View style={feedStyles.storyProgress}>{currentStoryGroup?.map((item, index) => <View key={item.id} style={feedStyles.storyProgressTrack}><Animated.View style={[feedStyles.storyProgressFill, { width: index < currentStoryIndex ? "100%" : index === currentStoryIndex ? storyProgressValue.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }) : "0%" }]} /></View>)}</View>
       <View style={feedStyles.storyHeader}><Pressable onPress={() => router.push({ pathname: "/profile/[id]", params: { id: story.author_id } } as never)} style={feedStyles.storyIdentity} accessibilityRole="button">{story.profile_avatar_url ? <Image source={{ uri: story.profile_avatar_url }} style={feedStyles.storyHeaderAvatar} /> : <View style={[feedStyles.storyHeaderAvatar, feedStyles.storyAvatarFallback]}><Ionicons name="person" size={16} color={colors.muted} /></View>}<View style={feedStyles.storyHeaderCopy}><Text style={feedStyles.storyHeaderName}>{story.name}</Text><Text style={feedStyles.storyHeaderTime}>{formatRelativeTimestamp(story.created_at, clockNow)}{story.author_id === session?.user.id ? ` · ${Number(story.view_count ?? story.views_count ?? story.views ?? 0)} views` : ""}</Text></View></Pressable><Pressable onPress={closeStory} style={feedStyles.storyHeaderClose} hitSlop={8}><Ionicons name="close" size={24} color="#fff" /></Pressable></View>
      {story.media_type !== "text" && <View style={feedStyles.storyViewerCopy}><Text style={feedStyles.storyViewerCaption}>{story.caption}</Text></View>}
      <KeyboardAvoidingView pointerEvents="box-none" style={feedStyles.storyComposerAvoider} behavior={Platform.OS === "ios" ? "padding" : "height"} keyboardVerticalOffset={0}><View style={[feedStyles.storyReplyPanel, { paddingBottom: Math.max(insets.bottom, 18) }]}><TextInput value={storyReplyText} onChangeText={setStoryReplyText} onFocus={pauseStory} onBlur={resumeStory} onSubmitEditing={() => void sendStoryReply()} editable={!sendingStoryReply} returnKeyType="send" placeholder="Send message" placeholderTextColor="rgba(255,255,255,.78)" style={feedStyles.storyReplyInput} /><Pressable onPress={() => void toggleStoryLike(story)} hitSlop={10} style={feedStyles.storyViewerLike} accessibilityRole="button" accessibilityLabel={story.liked_by_me ? "Unlike story" : "Like story"}><Ionicons name={story.liked_by_me ? "heart" : "heart-outline"} size={28} color={story.liked_by_me ? "#ff5574" : "#fff"} /></Pressable><Text style={feedStyles.storyLikeCount}>{story.likes_count}</Text><Pressable onPress={() => { pauseStory(); void sendStoryReply(); }} disabled={!storyReplyText.trim() || sendingStoryReply} style={feedStyles.storySend} accessibilityRole="button" accessibilityLabel="Send story reply"><Ionicons name={sendingStoryReply ? "hourglass-outline" : "paper-plane-outline"} size={26} color={storyReplyText.trim() && !sendingStoryReply ? "#fff" : "rgba(255,255,255,.45)"} /></Pressable></View></KeyboardAvoidingView>
    </View>}
    {messagesOpen && <MessagesPage onClose={() => { setMessagesOpen(false); setInitialMessageRecipient(null); }} onOpenProfile={id => router.push({ pathname: "/profile/[id]", params: { id } } as never)} onUnreadCountChange={setUnreadCount} initialSelected={initialMessageRecipient} />}
    <Modal visible={storyPickerOpen} transparent animationType="slide" onRequestClose={() => setStoryPickerOpen(false)}>
      <View style={feedStyles.composeModalRoot}><BlurView pointerEvents="none" intensity={32} experimentalBlurMethod="dimezisBlurView" style={StyleSheet.absoluteFill} />
        <Pressable style={StyleSheet.absoluteFillObject} onPress={() => setStoryPickerOpen(false)} />
        <View style={feedStyles.storyPickerSheet}>
          <View style={feedStyles.composeHeader}><Text style={feedStyles.composeTitle}>Create a story</Text><Pressable onPress={() => setStoryPickerOpen(false)} hitSlop={8} accessibilityLabel="Close story options"><Ionicons name="close" size={22} color={colors.ink} /></Pressable></View>
          <View style={feedStyles.storyPickerOptions}>
            <Pressable onPress={() => { setStoryPickerOpen(false); void createStoryFromLibrary("image"); }} style={feedStyles.storyPickerOption} accessibilityRole="button" accessibilityLabel="Upload a photo story"><Ionicons name="image-outline" size={26} color={colors.blue} /><Text style={feedStyles.storyPickerOptionText}>Photo</Text></Pressable>
            <Pressable onPress={() => { setStoryPickerOpen(false); void createStoryFromLibrary("video"); }} style={feedStyles.storyPickerOption} accessibilityRole="button" accessibilityLabel="Upload a video story"><Ionicons name="videocam-outline" size={26} color={colors.blue} /><Text style={feedStyles.storyPickerOptionText}>Video</Text></Pressable>
            <Pressable onPress={() => { setStoryPickerOpen(false); setStoryDraft(""); setStoryTextOpen(true); }} style={feedStyles.storyPickerOption} accessibilityRole="button" accessibilityLabel="Write a text story"><Ionicons name="text-outline" size={26} color={colors.blue} /><Text style={feedStyles.storyPickerOptionText}>Text</Text></Pressable>
          </View>
        </View>
      </View>
    </Modal>
    <Modal visible={composeOpen} transparent animationType="slide" onRequestClose={() => setComposeOpen(false)}>
      <View style={feedStyles.composeModalRoot}><BlurView pointerEvents="none" intensity={32} experimentalBlurMethod="dimezisBlurView" style={StyleSheet.absoluteFill} /><Pressable style={StyleSheet.absoluteFillObject} onPress={() => setComposeOpen(false)} /><KeyboardAvoidingView style={feedStyles.composeSheet} behavior={Platform.OS === "ios" ? "padding" : "height"} keyboardVerticalOffset={0}>
        <View style={feedStyles.composeHeader}><Text style={feedStyles.composeTitle}>Create post</Text><Pressable onPress={() => setComposeOpen(false)} hitSlop={8} accessibilityLabel="Close post composer"><Ionicons name="close" size={22} color={colors.ink} /></Pressable></View>
        <TextInput autoFocus multiline value={postDraft} onChangeText={setPostDraft} placeholder="Share something with the community..." placeholderTextColor={colors.muted} style={feedStyles.composeInput} textAlignVertical="top" />
        <View style={feedStyles.composeMediaActions}>
           <Pressable onPress={() => void pickPostImages("library")} style={feedStyles.addPhotoButton} accessibilityRole="button" accessibilityLabel="Choose photos or videos"><Ionicons name="images-outline" size={20} color={colors.blue} /><Text style={feedStyles.addPhotoText}>Photos & videos</Text></Pressable>
           <Pressable onPress={() => void pickPostImages("camera")} style={feedStyles.addPhotoButton} accessibilityRole="button" accessibilityLabel="Take a photo"><Ionicons name="camera-outline" size={20} color={colors.blue} /><Text style={feedStyles.addPhotoText}>Camera</Text></Pressable>
          <Text style={feedStyles.photoLimit}>{postImages.length}/4</Text>
        </View>
        {!!postImages.length && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={feedStyles.postPreviewRow}>
          {postImages.map((asset, index) => <View key={`${asset.uri}-${index}`} style={feedStyles.postPreviewWrap}>
             <MediaPreview uri={asset.uri} mediaType={asset.mimeType || (asset.type === "video" ? "video" : "image")} style={feedStyles.postPreview} />
            <Pressable onPress={() => setPostImages(current => current.filter((_, itemIndex) => itemIndex !== index))} style={feedStyles.removePostPhoto} accessibilityLabel="Remove photo"><Ionicons name="close" size={13} color="#fff" /></Pressable>
          </View>)}
        </ScrollView>}
        <View style={feedStyles.composeFooter}><Text style={feedStyles.composeHint}>{uploadingPost ? "Uploading photos…" : "Your post will appear in the community feed."}</Text><Pressable onPress={() => void publishPost()} disabled={(!postDraft.trim() && !postImages.length) || uploadingPost} style={[feedStyles.composeButton, ((!postDraft.trim() && !postImages.length) || uploadingPost) && feedStyles.composeButtonDisabled]} accessibilityRole="button" accessibilityLabel="Publish post"><Text style={feedStyles.composeButtonText}>{uploadingPost ? "Uploading…" : "Post"}</Text></Pressable></View>
      </KeyboardAvoidingView></View>
    </Modal>
    <Modal visible={storyTextOpen} transparent animationType="slide" onRequestClose={() => setStoryTextOpen(false)}>
      <View style={feedStyles.composeModalRoot}><BlurView pointerEvents="none" intensity={32} experimentalBlurMethod="dimezisBlurView" style={StyleSheet.absoluteFill} />
        <Pressable style={StyleSheet.absoluteFillObject} onPress={() => setStoryTextOpen(false)} />
        <KeyboardAvoidingView style={feedStyles.composeSheet} behavior={Platform.OS === "ios" ? "padding" : "height"} keyboardVerticalOffset={0}>
          <View style={feedStyles.composeHeader}><Text style={feedStyles.composeTitle}>Text story</Text><Pressable onPress={() => setStoryTextOpen(false)} hitSlop={8} accessibilityLabel="Close text story"><Ionicons name="close" size={22} color={colors.ink} /></Pressable></View>
          <TextInput autoFocus multiline value={storyDraft} onChangeText={setStoryDraft} placeholder="Write a story for your community..." placeholderTextColor={colors.muted} style={feedStyles.composeInput} textAlignVertical="top" />
          <View style={feedStyles.composeFooter}><Text style={feedStyles.composeHint}>{uploadingStory ? "Publishing story…" : "Text stories are visible with your active stories."}</Text><Pressable onPress={() => void publishTextStory()} disabled={!storyDraft.trim() || uploadingStory} style={[feedStyles.composeButton, (!storyDraft.trim() || uploadingStory) && feedStyles.composeButtonDisabled]} accessibilityRole="button" accessibilityLabel="Publish text story"><Text style={feedStyles.composeButtonText}>{uploadingStory ? "Publishing…" : "Share story"}</Text></Pressable></View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  </View>;
}

export function ProfileMenuPage() {
  return <ProfilePage onScroll={() => {}} />;
}

function ProfilePage({ onScroll }: PageProps) {
  const router = useRouter();
  const { session } = useAuth();
  const [profile, setProfile] = useState<any>(null);
  const [approvedRoles, setApprovedRoles] = useState<Array<"vendor" | "repairer">>([]);
  const [roleCheckLoaded, setRoleCheckLoaded] = useState(false);
  const [error, setError] = useState("");
  const profileRoutes = ["/profile/orders", "/profile/learning", "/profile/saved", "/profile/payments", "/profile/help"];
  const items = ["Orders", "My learning", "Saved posts", "Payment methods", "Help & support"];
  const icons = ["bag-outline", "play-circle-outline", "bookmark-outline", "card-outline", "help-circle-outline"];
  useFocusEffect(useCallback(() => {
    let active = true;
    if (!session) {
      setProfile(null);
      setApprovedRoles([]);
      setRoleCheckLoaded(true);
      setError("");
      return () => { active = false; };
    }
    setRoleCheckLoaded(false);
    setError("");
    Promise.all([getCurrentProfile(), listMyVendorApplications(), getMyRepairerProfile()])
      .then(([currentProfile, applications, repairerProfile]) => {
        if (!active) return;
        setProfile(currentProfile);
        const approved = (status: unknown) => String(status || "").toLowerCase() === "approved";
        const applicationRows = applications as any[];
        const vendorApplication = applicationRows.find(row => row.application_type === "vendor");
        const repairerApplication = applicationRows.find(row => row.application_type === "repairer");
        const repairerApproved = Boolean(repairerProfile?.is_approved || repairerProfile?.approved ||
          approved(repairerProfile?.approval_status || repairerProfile?.application_status || repairerProfile?.status) ||
          approved(repairerApplication?.status || repairerApplication?.application_status || repairerApplication?.review_status));
        const vendorApproved = approved(vendorApplication?.status || vendorApplication?.application_status || vendorApplication?.review_status);
        setApprovedRoles([...(vendorApproved ? ["vendor" as const] : []), ...(repairerApproved ? ["repairer" as const] : [])]);
        setRoleCheckLoaded(true);
      })
      .catch(reason => {
        if (active) {
          setError(reason instanceof Error ? reason.message : "Could not load your profile.");
          setRoleCheckLoaded(true);
        }
      });
    return () => { active = false; };
  }, [session?.user.id]));
  useEffect(() => subscribeProfile(() => {
    const current = getStoredProfile();
    setProfile((value: any) => value ? {
      ...value,
      full_name: current.name || value.full_name,
      username: current.handle.replace(/^@/, "") || value.username,
      bio: current.bio,
      avatar_url: current.avatarUrl,
    } : value);
  }), []);
  return <ScrollView contentContainerStyle={profileStyles.content} onScroll={onScroll} scrollEventThrottle={16}>
    <View style={profileStyles.head}><IconButton name="chevron-back" onPress={() => router.back()} /><Text style={profileStyles.title}>Profile</Text><IconButton name="settings-outline" onPress={() => router.push("/profile/settings" as never)} /></View>
    <View style={profileStyles.profile}>
      <Pressable onPress={() => router.push("/profile/me" as never)} style={profileStyles.avatarPressable} accessibilityRole="button" accessibilityLabel="Open your profile">
        {profile?.avatar_url ? <Image source={{ uri: profile.avatar_url }} style={profileStyles.avatar} /> : <View style={[profileStyles.avatar, profileStyles.avatarFallback]}><Ionicons name="person" size={34} color={colors.muted} /></View>}
      </Pressable>
    </View>
    <Pressable onPress={() => router.push("/profile/me" as never)} style={profileStyles.viewProfile} accessibilityRole="button">
      <Text style={profileStyles.viewProfileText}>View profile</Text><Ionicons name="arrow-forward" size={17} color={colors.ink} />
    </Pressable>
    {!!error && <Text accessibilityRole="alert" style={profileStyles.error}>{error}</Text>}
    {roleCheckLoaded && approvedRoles.includes("repairer") && !approvedRoles.includes("vendor") && <Pressable onPress={() => router.push("/repairer/dashboard" as never)} style={profileStyles.repairerLink}><Text style={profileStyles.repairerLinkText}>Repairer dashboard</Text><Ionicons name="arrow-forward" size={16} color={colors.ink} /></Pressable>}
    {roleCheckLoaded && approvedRoles.length === 0 && <Pressable onPress={() => router.push("/profile/join" as never)} style={profileStyles.join}><View style={profileStyles.joinIcon}><Ionicons name="construct" size={21} color="#fff" /></View><View style={{ flex: 1 }}><Text style={profileStyles.joinTitle}>Join as a repairer or vendor</Text><Text style={profileStyles.joinSub}>Get jobs, sell products and publish tutorials.</Text></View><Ionicons name="chevron-forward" size={19} color={colors.muted} /></Pressable>}
    {approvedRoles.includes("vendor") && <View style={profileStyles.vendorQuickActions}>{[{ label: "Shop", section: "shop", icon: "storefront-outline" }, { label: "Balance", section: "balance", icon: "wallet-outline" }, { label: "Products", section: "products", icon: "cube-outline" }, { label: "Orders", section: "orders", icon: "receipt-outline" }].map(action => <Pressable key={action.label} onPress={() => router.push({ pathname: "/vendor-shop", params: { section: action.section } } as never)} style={({ pressed }) => [profileStyles.vendorQuickAction, pressed && { opacity: 0.72 }]} accessibilityRole="button"><View style={profileStyles.vendorQuickActionIcon}><Ionicons name={action.icon as keyof typeof Ionicons.glyphMap} size={19} color={colors.ink} /></View><Text style={profileStyles.vendorQuickActionText}>{action.label}</Text></Pressable>)}</View>}
    {items.map((item, index) => approvedRoles.includes("vendor") && item === "Orders" ? null : <Pressable key={item} onPress={() => router.push(profileRoutes[index] as never)} style={({ pressed }) => [profileStyles.item, pressed && { opacity: 0.76 }]}><View style={profileStyles.itemIcon}><Ionicons name={icons[index] as keyof typeof Ionicons.glyphMap} size={19} color={colors.ink} /></View><Text style={profileStyles.itemText}>{item}</Text><Ionicons name="chevron-forward" size={17} color={colors.muted} /></Pressable>)}
  </ScrollView>;
}

function MorePage({ onScroll }: PageProps) {
  return <ScrollView contentContainerStyle={moreStyles.content} onScroll={onScroll} scrollEventThrottle={16}>
    <Text style={moreStyles.title}>More</Text>
    <Text style={moreStyles.copy}>More options will appear here.</Text>
  </ScrollView>;
}

const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: colors.card }, root: { flex: 1 }, viewport: { flex: 1, overflow: "hidden" }, track: { flexDirection: "row", height: "100%" }, page: { flexShrink: 0, height: "100%" } });
const homeStyles = StyleSheet.create({ content: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 118 }, top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" }, eyebrow: { fontSize: 13, color: colors.muted }, greeting: { fontSize: 24, fontWeight: "800", letterSpacing: -0.7, color: colors.ink, marginTop: 3 }, search: { height: 50, borderRadius: 17, backgroundColor: colors.soft, flexDirection: "row", alignItems: "center", paddingHorizontal: 15, gap: 10, marginTop: 18 }, searchText: { fontSize: 13, color: colors.muted }, chips: { marginTop: 18 }, hero: { height: 250, borderRadius: radius.xl, overflow: "hidden", marginTop: 20 }, heroImage: { width: "100%", height: "100%" }, overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,.35)" }, heroCopy: { position: "absolute", left: 20, right: 20, bottom: 20 }, heroKicker: { fontSize: 10, fontWeight: "800", letterSpacing: 1.2, color: "#fff", opacity: 0.85 }, heroTitle: { fontSize: 27, lineHeight: 31, fontWeight: "800", letterSpacing: -0.8, color: "#fff", marginTop: 7, maxWidth: 300 }, heroButton: { alignSelf: "flex-start", marginTop: 14, paddingHorizontal: 15, paddingVertical: 10, borderRadius: 16, backgroundColor: colors.blue, flexDirection: "row", gap: 8, alignItems: "center" }, heroButtonText: { color: "#fff", fontSize: 13, fontWeight: "700" }, actionsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 26 }, quick: { width: "48%", minHeight: 76, borderRadius: 18, backgroundColor: colors.soft, padding: 12, flexDirection: "row", alignItems: "center", gap: 11 }, quickIcon: { width: 40, height: 40, borderRadius: 14, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" }, quickText: { fontSize: 13, fontWeight: "700", color: colors.ink, flex: 1 }, popularSection: { marginTop: 24 }, listRow: { gap: 12, paddingBottom: 4 }, listCard: { width: 174, padding: 10, borderRadius: 17, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card }, listImage: { width: "100%", height: 100, borderRadius: 12 }, listImageEmpty: { backgroundColor: colors.soft, alignItems: "center", justifyContent: "center" }, listName: { color: colors.ink, fontSize: 13, fontWeight: "800", marginTop: 8 }, listMeta: { color: colors.muted, fontSize: 11, marginTop: 4 }, productRow: { flexDirection: "row", gap: 12 }, product: { flex: 1 }, productImage: { height: 145, width: "100%", borderRadius: radius.lg }, productName: { fontSize: 14, fontWeight: "700", marginTop: 9, color: colors.ink }, productPrice: { fontSize: 13, color: colors.muted, marginTop: 3 }, pressed: { opacity: 0.82, transform: [{ scale: 0.985 }] } });
const homeTileStyles = StyleSheet.create({
  hero: { marginTop: 24 },
  profileButton: { width: 36, height: 36, borderRadius: 18, overflow: "hidden", backgroundColor: colors.soft },
  profileImage: { width: 36, height: 36, borderRadius: 18 },
  profileFallback: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  tileRow: { flexDirection: "row", gap: 8, marginBottom: 8 },
  firstTileRow: { marginTop: 14 },
  categoryTile: { height: 96, borderRadius: 16, backgroundColor: "#F4F4F1", padding: 9, overflow: "hidden", position: "relative" },
  categoryTitle: { maxWidth: "94%", color: colors.ink, fontSize: 11, lineHeight: 13, fontWeight: "800" },
  itemCount: { marginTop: 3, color: "#999996", fontSize: 9, zIndex: 2 },
  categoryImage: { position: "absolute", width: 82, height: 68, right: -6, bottom: -8 },
  courierTile: { height: 108, borderRadius: 16, padding: 12, backgroundColor: "#F4F4F1", overflow: "hidden", position: "relative" },
  courierTitle: { color: colors.ink, fontSize: 15, fontWeight: "800" },
  courierCopy: { color: colors.muted, fontSize: 10, marginTop: 4 },
  courierImage: { position: "absolute", width: 144, height: 100, right: -10, bottom: -8 },
  bookTile: { height: 108, borderRadius: 16, padding: 10, backgroundColor: "#111", overflow: "hidden", position: "relative", justifyContent: "flex-start" },
  bookTitle: { maxWidth: 90, color: "#fff", fontSize: 12, lineHeight: 15, fontWeight: "800" },
  bookArrow: { position: "absolute", right: 10, bottom: 10 },
});
const repairStyles = StyleSheet.create({ content: { padding: 18, paddingBottom: 118 }, carousel: { marginTop: 20 }, slide: { height: 178, borderRadius: 22, overflow: "hidden", marginRight: 12 }, slideImage: { width: "100%", height: "100%" }, slideShade: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,.34)" }, slideCopy: { position: "absolute", left: 16, right: 16, bottom: 15 }, slideTitle: { color: "#fff", fontSize: 19, fontWeight: "800" }, slideText: { color: "rgba(255,255,255,.86)", fontSize: 12, lineHeight: 17, marginTop: 4 }, slideDots: { flexDirection: "row", justifyContent: "center", gap: 5, marginTop: 10 }, slideDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.line }, slideDotActive: { width: 17, backgroundColor: colors.ink }, head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, title: { fontSize: 18, fontWeight: "800" }, step: { fontSize: 12, color: colors.accent, fontWeight: "800", marginTop: 28 }, h1: { fontSize: 29, fontWeight: "800", letterSpacing: -0.8, marginTop: 6 }, sub: { fontSize: 14, lineHeight: 21, color: colors.muted, marginTop: 7 }, device: { marginTop: 22, padding: 16, borderRadius: 18, backgroundColor: colors.soft, flexDirection: "row", alignItems: "center", gap: 12 }, deviceTitle: { fontWeight: "800", fontSize: 15 }, deviceSub: { fontSize: 12, color: colors.muted, marginTop: 3 }, grid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 18 }, issue: { width: "48%", minHeight: 151, borderWidth: 1, borderColor: colors.line, borderRadius: 18, overflow: "hidden", backgroundColor: colors.card }, issueImage: { width: "100%", height: 82 }, issueEmoji: { position: "absolute", top: 56, right: 10, fontSize: 23 }, issueBody: { padding: 10, flex: 1, justifyContent: "space-between" }, issueIcon: { width: 34, height: 34, borderRadius: 12, backgroundColor: colors.soft, alignItems: "center", justifyContent: "center" }, issueText: { fontSize: 13, fontWeight: "700" }, cta: { height: 54, borderRadius: 18, backgroundColor: colors.ink, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 9, marginTop: 22 }, ctaText: { color: "#fff", fontSize: 15, fontWeight: "800" } });
const communityStyles = StyleSheet.create({ content: { paddingHorizontal: 18, paddingBottom: 118 }, head: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingTop: 8 }, title: { fontSize: 25, fontWeight: "800", letterSpacing: -0.6 }, icons: { flexDirection: "row", gap: 8 }, tabs: { flexDirection: "row", gap: 28, borderBottomWidth: 1, borderBottomColor: colors.line, marginTop: 18 }, tab: { paddingBottom: 12, fontSize: 14, fontWeight: "700", color: colors.muted }, active: { color: colors.ink, borderBottomWidth: 2, borderBottomColor: colors.ink }, compose: { height: 64, flexDirection: "row", alignItems: "center", gap: 10, borderBottomWidth: 1, borderBottomColor: colors.line }, avatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.soft, alignItems: "center", justifyContent: "center" }, placeholder: { flex: 1, color: colors.muted, fontSize: 14 } });
const profileStyles = StyleSheet.create({ content: { padding: 18, paddingBottom: 38 }, head: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" }, title: { fontSize: 26, fontWeight: "800" }, profile: { alignItems: "center", paddingTop: 24, paddingBottom: 8 }, avatarPressable: { width: 96, height: 96, borderRadius: 48, overflow: "hidden", backgroundColor: colors.soft }, avatar: { width: 96, height: 96, borderRadius: 48 }, avatarFallback: { backgroundColor: colors.soft, alignItems: "center", justifyContent: "center" }, viewProfile: { minHeight: 46, alignSelf: "center", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginBottom: 18 }, viewProfileText: { color: colors.ink, fontSize: 15, fontWeight: "700" }, error: { color: "#D74747", fontSize: 11, marginBottom: 10, textAlign: "center" }, repairerLink: { minHeight: 46, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 4 }, repairerLinkText: { color: colors.ink, fontSize: 14, fontWeight: "700" }, join: { padding: 15, borderRadius: 18, backgroundColor: colors.accentSoft, flexDirection: "row", alignItems: "center", gap: 11, marginBottom: 10 }, joinIcon: { width: 40, height: 40, borderRadius: 14, backgroundColor: colors.blue, alignItems: "center", justifyContent: "center" }, joinTitle: { fontSize: 14, fontWeight: "800" }, joinSub: { fontSize: 12, color: colors.muted, marginTop: 3 }, item: { height: 62, flexDirection: "row", alignItems: "center", gap: 12, borderBottomWidth: 1, borderBottomColor: colors.line }, itemIcon: { width: 38, height: 38, borderRadius: 13, backgroundColor: colors.soft, alignItems: "center", justifyContent: "center" }, itemText: { flex: 1, fontSize: 14, fontWeight: "700", color: colors.ink }, vendorQuickActions: { flexDirection: "row", gap: 8, marginTop: 4, marginBottom: 12 }, vendorQuickAction: { flex: 1, minHeight: 76, borderRadius: 16, backgroundColor: colors.soft, alignItems: "center", justifyContent: "center", gap: 7 }, vendorQuickActionIcon: { width: 32, height: 32, borderRadius: 11, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" }, vendorQuickActionText: { color: colors.ink, fontSize: 11, fontWeight: "700" } });
const moreStyles = StyleSheet.create({ content: { padding: 18, paddingBottom: 118 }, title: { color: colors.ink, fontSize: 26, fontWeight: "800" }, copy: { color: colors.muted, fontSize: 13, marginTop: 10 } });


const feedStyles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.card, position: "relative" },
  content: { paddingHorizontal: 18, paddingTop: 8, paddingBottom: 118 },
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  title: { fontSize: 25, fontWeight: "800", letterSpacing: -0.6, color: colors.ink },
  icons: { flexDirection: "row", alignItems: "center", gap: 12 },
  messageButton: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.soft, alignItems: "center", justifyContent: "center", position: "relative" },
  messageDot: { position: "absolute", top: -2, right: -1, width: 18, height: 18, borderRadius: 9, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: colors.card },
  messageDotText: { color: "#fff", fontSize: 10, fontWeight: "800" },
  tabs: { flexDirection: "row", gap: 36, borderBottomWidth: 1, borderBottomColor: colors.line, marginTop: 15 },
  tab: { paddingBottom: 12, fontSize: 14, fontWeight: "700", color: colors.muted },
  active: { color: colors.ink, borderBottomWidth: 2, borderBottomColor: colors.ink },
  stories: { gap: 8, paddingVertical: 16 },
  storyTile: { width: 92, height: 136, borderRadius: 16, overflow: "hidden", position: "relative", backgroundColor: colors.soft },
  storyImage: { width: "100%", height: "100%" },
  textStoryTile: { backgroundColor: "#26334a", alignItems: "center", justifyContent: "center", paddingHorizontal: 9, paddingTop: 48, paddingBottom: 34 },
  storyTileText: { color: "#fff", fontSize: 11, fontWeight: "700", lineHeight: 15, textAlign: "center" },
  storyShade: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.2)" },
  storyRing: { position: "absolute", top: 9, left: 9, width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: colors.blue, padding: 2, backgroundColor: "#fff" },
  storyAvatar: { width: "100%", height: "100%", borderRadius: 15 },
  storyCountBadge: { position: "absolute", top: 9, right: 9, minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, backgroundColor: colors.blue, alignItems: "center", justifyContent: "center", zIndex: 2 },
  storyCountText: { color: "#fff", fontSize: 10, fontWeight: "800" },
  storyAvatarFallback: { backgroundColor: colors.soft, alignItems: "center", justifyContent: "center" },
  storyVideoBadge: { position: "absolute", top: 51, left: 17, width: 20, height: 20, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,.58)" },
  storyName: { position: "absolute", left: 9, right: 7, bottom: 9, color: "#fff", fontSize: 12, fontWeight: "700" },
  createStory: { backgroundColor: "#f1f2f4", borderWidth: 1, borderColor: colors.line },
  createStoryTop: { height: 91, alignItems: "center", justifyContent: "center" },
  createAvatar: { width: 55, height: 55, borderRadius: 28, backgroundColor: "#d7d9dc", alignItems: "center", justifyContent: "center" },
  plus: { position: "absolute", bottom: 8, width: 30, height: 30, borderRadius: 15, backgroundColor: colors.blue, alignItems: "center", justifyContent: "center", borderWidth: 3, borderColor: "#fff" },
  createText: { textAlign: "center", color: colors.ink, fontSize: 12, fontWeight: "700" },
  fabMotion: { position: "absolute", right: 18, zIndex: 10 },
  fab: { width: 58, height: 58, borderRadius: 29, backgroundColor: colors.blue, alignItems: "center", justifyContent: "center", shadowColor: "#000", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.22, shadowRadius: 8, elevation: 7 },
  fabPressed: { transform: [{ scale: 0.94 }] },
  avatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.soft, alignItems: "center", justifyContent: "center" },
  placeholder: { flex: 1, color: colors.muted, fontSize: 14 },
  communitySearchRow: { height: 46, borderRadius: 15, backgroundColor: colors.soft, flexDirection: "row", alignItems: "center", gap: 9, paddingHorizontal: 13, marginTop: 10 },
  communitySearchInput: { flex: 1, color: colors.ink, fontSize: 14 },
  noSearchResults: { color: colors.muted, textAlign: "center", paddingVertical: 34, fontSize: 14 },
  composeModalRoot: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,.42)" },
  storyPickerSheet: { backgroundColor: colors.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 18, paddingTop: 17, paddingBottom: 26 },
  storyPickerOptions: { flexDirection: "row", gap: 10, marginTop: 16 },
  storyPickerOption: { flex: 1, height: 88, borderRadius: 16, backgroundColor: colors.soft, alignItems: "center", justifyContent: "center", gap: 8 },
  storyPickerOptionText: { color: colors.ink, fontSize: 13, fontWeight: "700" },
  composeSheet: { minHeight: 300, maxHeight: "88%", backgroundColor: colors.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 18, paddingTop: 17, paddingBottom: 18 },
  composeHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: colors.line },
  composeTitle: { color: colors.ink, fontSize: 18, fontWeight: "800" },
  composeInput: { minHeight: 150, maxHeight: 230, color: colors.ink, fontSize: 16, lineHeight: 23, paddingTop: 14 },
  composeMediaActions: { flexDirection: "row", alignItems: "center", justifyContent: "flex-start", gap: 14, paddingVertical: 8 },
  addPhotoButton: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 9, paddingVertical: 8, borderRadius: 14, backgroundColor: "#f1f5fb" },
  addPhotoText: { color: colors.blue, fontSize: 12, fontWeight: "800" },
  photoLimit: { color: colors.muted, fontSize: 11, marginLeft: "auto" },
  postPreviewRow: { gap: 8, paddingBottom: 10 },
  postPreviewWrap: { position: "relative" },
  postPreview: { width: 68, height: 68, borderRadius: 12 },
  removePostPhoto: { position: "absolute", top: 4, right: 4, width: 21, height: 21, borderRadius: 11, backgroundColor: "rgba(0,0,0,.66)", alignItems: "center", justifyContent: "center" },
  composeFooter: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 12 },
  composeHint: { flex: 1, color: colors.muted, fontSize: 11, marginRight: 10 },
  composeButton: { minWidth: 78, height: 40, borderRadius: 20, backgroundColor: colors.blue, alignItems: "center", justifyContent: "center", paddingHorizontal: 15 },
  composeButtonDisabled: { opacity: 0.42 },
  composeButtonText: { color: "#fff", fontSize: 14, fontWeight: "800" },
  storyComposerAvoider: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, justifyContent: "flex-end", zIndex: 8 },
  storyGestureSurface: { position: "absolute", left: 0, right: 0, top: 96, bottom: 106, zIndex: 4, flexDirection: "row" },
  storyPreviousZone: { flex: 0.32 },
  storyPauseZone: { flex: 0.36 },
  storyNextZone: { flex: 0.32 },
  storyProgress: { position: "absolute", top: 42, left: 9, right: 9, flexDirection: "row", gap: 4, zIndex: 7 },
  storyProgressTrack: { flex: 1, height: 2, borderRadius: 2, backgroundColor: "rgba(255,255,255,.4)", overflow: "hidden" },
  storyProgressFill: { width: "0%", height: "100%", backgroundColor: "#fff" },
  storyHeader: { position: "absolute", top: 55, left: 15, right: 14, flexDirection: "row", alignItems: "center", gap: 9, zIndex: 7 },
  storyIdentity: { flex: 1, flexDirection: "row", alignItems: "center", gap: 9 },
  storyHeaderAvatar: { width: 36, height: 36, borderRadius: 18, borderWidth: 1.5, borderColor: "#fff" },
  storyHeaderCopy: { flex: 1 },
  storyHeaderName: { color: "#fff", fontSize: 14, fontWeight: "800" },
  storyHeaderTime: { color: "rgba(255,255,255,.82)", fontSize: 12, marginTop: 2 },
  storyHeaderClose: { width: 38, height: 38, alignItems: "center", justifyContent: "center" },
  storyReplyPanel: { backgroundColor: "#090a0e", flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 13, paddingTop: 13, paddingBottom: 22 },
  storyViewerLike: { width: 34, height: 48, alignItems: "center", justifyContent: "center" },
  storyReplyInput: { flex: 1, height: 52, borderRadius: 27, backgroundColor: "#0d0f14", borderWidth: 1.2, borderColor: "rgba(255,255,255,.72)", paddingHorizontal: 18, color: "#fff", fontSize: 15 },
  storySend: { width: 34, height: 48, alignItems: "center", justifyContent: "center" },
  storyLikeCount: { color: "#fff", fontSize: 11, fontWeight: "700" },
  storyReplyBubble: { alignSelf: "flex-end", maxWidth: "94%", backgroundColor: "#eef5ff", borderRadius: 14, padding: 10, marginBottom: 8 },
  storyReplyContext: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 7 },
  storyReplyContextImage: { width: 34, height: 34, borderRadius: 8 },
  storyReplyLabel: { color: colors.blue, fontSize: 11, fontWeight: "800" },
  storyReplyCaption: { color: colors.muted, fontSize: 10, marginTop: 2 },
  storyViewer: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: "#101114", zIndex: 5 },
  storyViewerImage: { position: "absolute", left: 0, right: 0, top: 0, bottom: 106, width: "100%", backgroundColor: "#101114" },
  storyHeartOverlay: { position: "absolute", left: 0, right: 0, top: 0, bottom: 106, alignItems: "center", justifyContent: "center", zIndex: 6 },
  textStoryBackground: { backgroundColor: "#26334a", alignItems: "center", justifyContent: "center", paddingHorizontal: 30 },
  textStoryCopy: { color: "#fff", fontSize: 27, fontWeight: "800", lineHeight: 36, textAlign: "center" },
  storyViewerShade: { position: "absolute", left: 0, right: 0, top: 0, bottom: 106, backgroundColor: "rgba(0,0,0,0.22)" },
  storyViewerCopy: { position: "absolute", left: 22, right: 22, bottom: 132 },
  storyViewerName: { color: "#fff", fontSize: 24, fontWeight: "800" },
  storyViewerCaption: { color: "rgba(255,255,255,0.92)", fontSize: 15, fontWeight: "700", textShadowColor: "rgba(0,0,0,.5)", textShadowRadius: 5 },
  pressed: { opacity: 0.82 },
  messageOverlay: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: colors.card, zIndex: 8, paddingHorizontal: 18, paddingTop: 8 },
  messageKeyboard: { flex: 1 },
  messageHeader: { height: 60, flexDirection: "row", alignItems: "center", gap: 16, borderBottomWidth: 1, borderBottomColor: colors.line },
  messageTitleWrap: { flex: 1 },
  messageTitle: { color: colors.ink, fontSize: 22, fontWeight: "800" },
  messageSubtitle: { color: colors.green, fontSize: 11, marginTop: 2 },
  newMessageButton: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.soft, alignItems: "center", justifyContent: "center" },
  messageList: { paddingTop: 7, paddingBottom: 24 },
  messageRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 15, borderBottomWidth: 1, borderBottomColor: colors.line },
  messageAvatar: { width: 50, height: 50, borderRadius: 25 },
  avatarFallback: { backgroundColor: colors.soft, alignItems: "center", justifyContent: "center" },
  messageCopy: { flex: 1 },
  messageName: { color: colors.ink, fontSize: 15, fontWeight: "700" },
  messagePreview: { color: colors.muted, fontSize: 13, marginTop: 5 },
  newMessageHint: { color: colors.muted, fontSize: 13, paddingVertical: 14 },
  recipientSearch: { height: 46, borderRadius: 15, backgroundColor: colors.soft, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, marginBottom: 8 },
  emptyMessages: { color: colors.muted, textAlign: "center", paddingVertical: 24, fontSize: 13, lineHeight: 19 },
  messageError: { color: colors.accent, fontSize: 12, paddingVertical: 6 },
  messageMeta: { alignItems: "flex-end", gap: 6 },
  messageTime: { color: colors.muted, fontSize: 11 },
  unread: { minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, backgroundColor: colors.blue, alignItems: "center", justifyContent: "center" },
  unreadText: { color: "#fff", fontSize: 10, fontWeight: "800" },
  chatBody: { flex: 1 },
  chatIntro: { alignItems: "center", paddingTop: 35, paddingBottom: 20 },
  chatAvatar: { width: 66, height: 66, borderRadius: 33 },
  chatName: { color: colors.ink, fontSize: 17, fontWeight: "800", marginTop: 10 },
  chatIntroText: { color: colors.muted, fontSize: 12, marginTop: 5 },
  sentMessages: { flex: 1 },
  chatMessages: { flexGrow: 1, justifyContent: "flex-end", gap: 8, paddingBottom: 12 },
  sentBubble: { alignSelf: "flex-end", maxWidth: "82%", backgroundColor: colors.blue, borderRadius: 18, borderBottomRightRadius: 5, paddingHorizontal: 14, paddingVertical: 10 },
  receivedBubble: { alignSelf: "flex-start", backgroundColor: colors.soft, borderBottomRightRadius: 18, borderBottomLeftRadius: 5 },
  storyReplyMessage: { minWidth: 170, borderTopLeftRadius: 10 },
  storyReplyMessageHeader: { flexDirection: "row", alignItems: "center", gap: 5, marginBottom: 6, paddingBottom: 5, borderBottomWidth: 1, borderBottomColor: "rgba(255,255,255,.28)" },
  storyReplyMessageLabel: { flex: 1, color: "#fff", fontSize: 10, fontWeight: "800" },
  sentText: { color: "#fff", fontSize: 14 },
  receivedText: { color: colors.ink },
  receivedTime: { color: colors.muted, textAlign: "left" },
  chatComposer: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.line },
  messageInput: { flex: 1, height: 42, borderRadius: 21, backgroundColor: colors.soft, paddingHorizontal: 15, color: colors.ink, fontSize: 14 },
});
