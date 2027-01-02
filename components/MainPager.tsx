import {resolveStory} from "../data/replyStory";
import {ImageBackground} from "react-native"
import {ContentSkeleton} from "./ContentSkeleton";
import {enqueue,listenQueue,queued,retryPending} from "../data/outbox"
import {rememberStory,useStoryRings} from "../data/storyRings";
import {parseReply,ReplyPreview} from "./ReplyPreview";
import {MarketRails} from "./MarketRails"
import {Unavailable,useInboxControls} from "./InboxControls"
import {RepairBubble,useThreadRepairs} from "./RepairDecision"
import { CardBackdrop } from "./CardBackdrop";
import {Pin} from "lucide-react-native";import {usePinChoice,PinnedLine} from "./PinChoice";
import {OrderPager,useSwipe} from "./OrderKit"
import {useComposeMotion} from "./useComposeMotion"
import {WatchButton} from "./Watching"
import {usePreferences,visiblePost} from "../data/localPreferences"
import {Menu as InboxMenuIcon,Settings as InboxSettings,UserRound as InboxProfile,Shield as InboxShield} from "./StudioIcons"
import {Studio} from "./Studio"
import {FlatList,TextInput as InboxSearch} from "react-native";
import { messagePreview, plainNotice } from "../data/alerts";
import {RecentCalls} from "./RecentCalls"
import {MessageGroups} from "./MessageGroups"
import {MessageCircle,UsersRound,Phone} from "./StudioIcons"
import {CallCard,useCallHistory} from "./CallHistory"
import {timeline,dayLabel,badgeLabel} from "../data/callTimeline"
import {MarketHighlights} from "./Offers"
import {onPostDeleted} from "../data/postDeletion"
import {Image} from "./DeviceImage"
import {Dialog as Alert} from "./Dialogs"
import {read, save as saveSnapshot} from "../data/device"
import {storedStories} from "../data/fixoraRepository"
import {MessageMenu} from "./MessageMenu"
import {Vibration,Keyboard} from "react-native"
import {usePreventRemove} from "@react-navigation/native"
import {ContentBoundary} from "./ContentBoundary";
import {Pressable,ScrollView} from "./TouchFeedback";
import {ChatDock} from "./ChatDock";

import {ChatActions,ChatBar,ChatContent,Receipts,Ticks,useReceipts} from "./ChatTools"
import {inbox,threads,receipt} from "../data/chat"
import {useIsFocused} from "@react-navigation/native"
import {Presence} from "./Activity"
import {identitySource} from "./identity"
import {RelativeTime} from "./RelativeTime"
import {LiveRooms} from "./LiveRooms"
import {ChatWallpaper} from "./ChatWallpaper"
import Store from "@react-native-async-storage/async-storage"
import {CreateStory} from "./CreateStory"
import {StoryViewer} from "./StoryViewer"
import {Fragment,memo,type ReactNode} from "react"
import {Suggestions,Reels} from "./Discover"
import {Publish} from "./Publish"
import {FadeOutUp,FadeIn,FadeOut} from "react-native-reanimated"
import {Composer,KeyboardDock} from "./Composer"
import {Scene} from "./Scene"
import {MediaPager} from "./MediaPager";
import { visibleVideo } from "./playback";
import { BlurView } from "expo-blur";
import Motion, { FadeInDown } from "react-native-reanimated";
import { forYou, type FeedSignal } from "../data/feedRanking";
import { supabase } from "../supabase";
import { useMemo, useCallback, useEffect, useRef, useState } from "react";
import { Animated, AppState, BackHandler, Easing,  KeyboardAvoidingView, Modal, PanResponder, Platform, StyleSheet, Text, TextInput, View, useWindowDimensions } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useLocalSearchParams,useFocusEffect, useRouter } from "expo-router";
import { FilledIcon as Ionicons } from "./FilledIcon";
import { colors, radius } from "../constants/theme";
import { IconButton } from "./IconButton";
import { SectionTitle } from "./SectionTitle";
import { PostCard } from "./PostCard";
import { isVideoMedia, MediaPreview } from "./MediaPreview";
import { RepairAssistant } from "./RepairAssistant";
import { useAuth } from "../data/AuthContext";
import { getProfile as getStoredProfile, subscribeProfile } from "../data/profileStore";
import {
  createPost, getCurrentProfile, getMyRepairerProfile, getOrCreateConversation, getPublicMediaUrl,
  followingIds, feedPage, listCommunityFeed, listConversationMessages, listMessageRecipients, listMyConversations,
  listMyVendorApplications, listProducts, productCache, listRepairers, listStories, recordPostView,
  subscribeConversationMessages, subscribeMyConversationMessages,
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
  const pageFade=useRef(new Animated.Value(1)).current;
  const trackPosition = useRef(new Animated.Value(0)).current;
  const selectMenu = useCallback((target: number) => {
    const selectedIndex = Math.max(0, Math.min(menuRoutes.length - 1, target));
    if(pageIndex.current===selectedIndex)return;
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
    trackPosition.setValue(-selectedIndex*pageWidth)
    pageFade.setValue(.65)
    Animated.timing(pageFade,{toValue:1,duration:160,useNativeDriver:true}).start()
  }, [pageProgress, pageWidth, trackPosition]);

  const screenFocused=useIsFocused()
  useEffect(() => {
    if(!screenFocused)return
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (communityOverlayOpen || router.canGoBack()) return false;
      if (pageIndex.current > 0) {
        selectMenu(pageIndex.current - 1);
        return true;
      }
      return false;
    });
    return () => subscription.remove();
  }, [screenFocused, communityOverlayOpen, router, selectMenu]);

  return <SafeAreaView edges={["top"]} style={styles.safe}>
    <View style={styles.root}>
      {/* Main menu navigation is button-only; keep horizontal paging gestures out of this container. */}
      <View style={styles.viewport} onLayout={event => { const width = event.nativeEvent.layout.width; if(width>0&&width!==pageWidth){setPageWidth(width); trackPosition.setValue(-pageIndex.current * width);} }}>
        <Animated.View style={[styles.track, { opacity:pageFade,width: pageWidth ? pageWidth * menuRoutes.length : "400%", transform: [{ translateX: trackPosition }] }]}>
          <View style={[styles.page, { width: pageWidth || 1 }]}>{visitedPages.has(0) && <StableHomePage onScroll={onScroll} />}</View>
          <View style={[styles.page, { width: pageWidth || 1 }]}>{visitedPages.has(1) && <StableRepairPage onScroll={onScroll} />}</View>
          <View style={[styles.page, { width: pageWidth || 1 }]}>{visitedPages.has(2) && <StableCommunityPage onScroll={onScroll} onOverlayChange={setCommunityOverlayOpen} messageTo={messageTo} storyId={storyId} isActive={activePageIndex === 2} />}</View>
          <View style={[styles.page, { width: pageWidth || 1 }]}>{visitedPages.has(3) && <StableMorePage onScroll={onScroll} />}</View>
        </Animated.View>
      </View>
      {!communityOverlayOpen && <BottomNav active={menuRoutes[activePageIndex]} visibility={visibility} pageProgress={pageProgress} onSelect={index => selectMenu(index)} />}
    </View>
  </SafeAreaView>;
}

type PageProps = { onScroll: (event: any) => void; onOverlayChange?: (open: boolean) => void; messageTo?: string; storyId?: string; isActive?: boolean };

function HomePage({ onScroll }: PageProps) {
  const [searchOpen,setSearchOpen]=useState(false)
  const [searchText,setSearchText]=useState("")
  const openMarket=()=>router.push({pathname:"/market-search",params:{q:searchText.trim()}} as never)

  const router = useRouter();
  const { session } = useAuth();
  const { width } = useWindowDimensions();

  function homeRows(productRows:any[]){
        const seen=new Set();const ranked=(productRows as any[]).filter(p=>p.stock_quantity!==0&&p.seller_id!==session?.user.id).sort((a,b)=>Number(a.name.startsWith("Test ·"))-Number(b.name.startsWith("Test ·"))||Number(b.bid_count||0)-Number(a.bid_count||0));
 const varied=ranked.filter(p=>!seen.has(p.category)&&seen.add(p.category));const chosen=new Set(varied);return [...varied,...ranked.filter(p=>!chosen.has(p))];
  }
  const [listState,listStatus]=useState<"loading"|"ready"|"failed">("loading");
  const [attempt,retryProducts]=useState(0);
  const [products, setProducts] = useState<any[]>(()=>homeRows(productCache));
  const [avatarUrl, setAvatarUrl] = useState(() => getStoredProfile().avatarUrl);
  const [unread, setUnread] = useState(()=>read<number>("unread-home-activity")||0)
  useFocusEffect(useCallback(()=>{
    const uid=session?.user.id;
    if(!uid){setUnread(0);return}
    let active=true;
    const refresh=async()=>{
      const {count}=await supabase.from("notifications").select("id",{count:"exact",head:true}).eq("recipient_id",uid).neq("type","message").eq("is_read",false)
      if(active&&count!=null){setUnread(count);saveSnapshot("unread-home-activity",count,uid)}
    };
    void refresh()
    const channel=supabase.channel("home-bell-"+uid).on("postgres_changes",{event:"*",schema:"public",table:"notifications",filter:"recipient_id=eq."+uid},()=>void refresh()).subscribe()
    const poll=setInterval(()=>{if(AppState.currentState==="active")void refresh()},30000);return ()=>{active=false;clearInterval(poll);void supabase.removeChannel(channel)}
  },[session?.user.id]))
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
    listStatus("loading");
    setProducts(homeRows(productCache));
    listProducts()
      .then(productRows => {
        if (!active) return;

        setProducts(homeRows(productRows));listStatus("ready")
      })
      .catch(() => {if(active)listStatus("failed")});
    return () => { active = false; };
  }, [session?.user.id,attempt]);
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
  const [rotation]=useState(()=>Math.floor(Math.random()*4))
  const pair=(start:number,title:string)=>products.length > start && <View key={start} style={homeStyles.popularSection}>
      <Pressable onPress={()=>router.push("/shop")}><SectionTitle title={title} action="Shop" /></Pressable>
      <View style={homeStyles.productRow}>{products.slice(start,start+2).map(product => {
        const image = product.image_url || product.image || product.image_urls?.[0];
        return <Pressable key={String(product.id)} onPress={() => router.push(("/product/" + product.id) as never)} style={homeStyles.product}>
          {image ? <Image source={{ uri: image }} style={homeStyles.productImage} resizeMode="cover" /> : <View style={[homeStyles.productImage, homeStyles.listImageEmpty]}><Ionicons name="cube-outline" size={25} color={colors.muted} /></View>}
          <Text style={homeStyles.productName} numberOfLines={2}>{product.name}</Text>
          <Text numberOfLines={1} style={{fontSize:12,color:colors.muted,marginTop:3}}>{product.seller_profile?.full_name||product.shop_profile?.shop_name||"Brelap seller"}</Text><Text style={homeStyles.productPrice}>{formatPrice(product)}</Text><WatchButton product={product.id} owner={product.seller_id}/>
        </Pressable>;
      })}</View>
    </View>;
  return <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={homeStyles.content} onScroll={onScroll} scrollEventThrottle={16}>
    <View style={homeStyles.top}>
      <Pressable onPress={() => router.push("/profile" as never)} style={homeTileStyles.profileButton} accessibilityRole="button" accessibilityLabel="Open profile menu">
        {avatarUrl ? <Image source={{ uri: avatarUrl }} style={homeTileStyles.profileImage} /> : <View style={homeTileStyles.profileFallback}><Ionicons name="person-outline" size={18} color={colors.muted} /></View>}
      </Pressable>
      <View style={feedStyles.icons}><View style={{width:40}}>{!searchOpen&&<Motion.View entering={FadeIn.duration(280)} exiting={FadeOut.duration(200)}><IconButton name="search-outline" onPress={()=>setSearchOpen(true)} /></Motion.View>}</View><View><IconButton name="notifications-outline" onPress={()=>router.push("/notifications")}/>{unread>0&&<View accessible accessibilityLabel={unread+" unread notifications"} pointerEvents="none" style={{position:"absolute",right:-3,top:-2,minWidth:21,height:21,paddingHorizontal:4,alignItems:"center",justifyContent:"center",backgroundColor:"#ed2338",borderColor:"white",borderWidth:1.5,borderRadius:12}}><Text style={{color:"white",fontSize:11,fontWeight:"800"}}>{badgeLabel(unread)}</Text></View>}</View></View>
    </View>
      {searchOpen && <Motion.View entering={FadeInDown.duration(310)} exiting={FadeOutUp.duration(240)} style={feedStyles.communitySearchRow}><Pressable accessibilityLabel="Search marketplace" onPress={openMarket} hitSlop={9}><Ionicons name="search-outline" size={18} color={colors.muted} /></Pressable><TextInput autoFocus value={searchText} onChangeText={setSearchText} placeholder="Search Brelap" placeholderTextColor={colors.muted} returnKeyType="search" onSubmitEditing={openMarket} style={feedStyles.communitySearchInput} /><Pressable onPress={() => { setSearchText(""); setSearchOpen(false); }} hitSlop={8} accessibilityLabel="Close search"><Ionicons name="close-circle" size={19} color={colors.muted} /></Pressable></Motion.View>}
    <Pressable style={[homeStyles.hero, homeTileStyles.hero]} onPress={() => router.push("/repair")}><Image source={repairImg} style={homeStyles.heroImage} resizeMode="cover" /><View style={homeStyles.overlay} /><View style={homeStyles.heroCopy}><Text style={homeStyles.heroKicker}>REPAIR, WITHOUT THE RUNAROUND</Text><Text style={homeStyles.heroTitle}>Find a trusted repairer near you.</Text><View style={homeStyles.heroButton}><Text style={homeStyles.heroButtonText}>Start a repair</Text></View></View></Pressable>
    <View style={[homeTileStyles.tileRow, homeTileStyles.firstTileRow]}>{homeCategoryTiles.slice(0, 3).map(item => <Pressable key={item.id} onPress={() => openShopCategory(item.id)} style={({ pressed }) => [homeTileStyles.categoryTile, { width: smallTileWidth }, pressed && homeStyles.pressed]}><Text style={homeTileStyles.categoryTitle}>{item.label}</Text><Text style={homeTileStyles.itemCount}>{categoryCount(item.id)} items</Text><Image source={item.image} style={homeTileStyles.categoryImage} resizeMode="contain" /></Pressable>)}</View>
    <View style={homeTileStyles.tileRow}>
      <Pressable onPress={() => router.push("/delivery" as never)} style={({ pressed }) => [homeTileStyles.courierTile, { width: smallTileWidth * 2 + 8 }, pressed && homeStyles.pressed]}><Text style={homeTileStyles.courierTitle}>Courier</Text><Text style={homeTileStyles.courierCopy}>Fast local delivery</Text><Image source={courierImage} style={homeTileStyles.courierImage} resizeMode="contain" /></Pressable>
      <Pressable onPress={() => router.push("/repair")} style={({ pressed }) => [homeTileStyles.bookTile, { width: smallTileWidth }, pressed && homeStyles.pressed]}><Text style={homeTileStyles.bookTitle}>Book a repairer</Text></Pressable>
    </View>
    <View style={homeTileStyles.tileRow}>{homeCategoryTiles.slice(3).map(item => <Pressable key={item.id} onPress={() => openShopCategory(item.id)} style={({ pressed }) => [homeTileStyles.categoryTile, { width: smallTileWidth }, pressed && homeStyles.pressed]}><Text style={homeTileStyles.categoryTitle}>{item.label}</Text><Text style={homeTileStyles.itemCount}>{categoryCount(item.id)} items</Text><Image source={item.image} style={homeTileStyles.categoryImage} resizeMode="contain" /></Pressable>)}</View>
    {!products.length && listState==="loading" && <ContentSkeleton kind="grid" count={2}/>}
    {!products.length && listState==="failed" && <Pressable style={{paddingVertical:18}} onPress={()=>retryProducts(n=>n+1)}><Text>Products unavailable. Tap to retry.</Text></Pressable>}
    <MarketRails/>
    <MarketHighlights rotation={rotation} mixed={[<Suggestions key="pros"/>,...["Suggested for you","Explore the shop","More to consider","You might like","Discover more","More products"].map((title,i)=>pair(i*2,title))]}/></ScrollView>;
}

function RepairPage({ onScroll }: PageProps) {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const [repairSlide, setRepairSlide] = useState(0);
  const slideWidth = Math.max(width - 36, 280);
  const icons = ["phone-portrait-outline", "battery-half-outline", "flash-outline", "camera-outline", "volume-medium-outline", "water-outline", "code-slash-outline", "hardware-chip-outline"];
  const issues = ["Broken screen", "Battery", "Charging port", "Camera", "Speaker", "Water damage", "Software", "Motherboard"];
  return <ScrollView contentContainerStyle={repairStyles.content} onScroll={onScroll} scrollEventThrottle={16}><View style={repairStyles.head}><IconButton name="chevron-back" onPress={() => router.back()} /><Text style={repairStyles.title}>Request a repair</Text><View style={{ width: 42 }} /></View><Text style={repairStyles.step}>1 of 3</Text><Text style={repairStyles.h1}>What needs fixing?</Text><Text style={repairStyles.sub}>Choose the issue or find a workshop near you.</Text><Pressable onPress={()=>router.push("/repairers")} style={{paddingVertical:12}}><Text style={{fontFamily:"JakartaBold",color:"#215DD9",fontSize:16}}>Browse repairers by area →</Text></Pressable><ScrollView horizontal snapToInterval={slideWidth+12} decelerationRate="fast" showsHorizontalScrollIndicator={false} style={repairStyles.carousel} onMomentumScrollEnd={event => setRepairSlide(Math.round(event.nativeEvent.contentOffset.x / slideWidth))}>{repairSlides.map(slide => <View key={slide.title} style={[repairStyles.slide, { width: slideWidth }]}><Image source={{ uri: slide.image }} style={repairStyles.slideImage} resizeMode="cover" /><View style={repairStyles.slideShade} /><View style={repairStyles.slideCopy}><Text style={repairStyles.slideTitle}>{slide.title}</Text><Text style={repairStyles.slideText}>{slide.copy}</Text></View></View>)}</ScrollView><View style={repairStyles.slideDots}>{repairSlides.map((slide, index) => <View key={slide.title} style={[repairStyles.slideDot, index === repairSlide && repairStyles.slideDotActive]} />)}</View><Pressable onPress={() => router.push("/repair/options" as never)} style={({ pressed }) => [repairStyles.device, pressed && { opacity: 0.78 }]}><Ionicons name="phone-portrait-outline" size={25} color={colors.ink} /><View style={{ flex: 1 }}><Text style={repairStyles.deviceTitle}>Choose device</Text><Text style={repairStyles.deviceSub}>Brand and model</Text></View></Pressable><View style={repairStyles.grid}>{issues.map((item, index) => <Pressable key={item} onPress={() => router.push(("/repair/options?issue=" + encodeURIComponent(item)) as never)} style={({ pressed }) => [repairStyles.issue, pressed && { transform: [{ scale: 0.97 }] }]}><View style={repairStyles.issueBody}><View style={repairStyles.issueIcon}><Ionicons name={icons[index] as keyof typeof Ionicons.glyphMap} size={24} color="#fff"/></View><Text style={repairStyles.issueText}>{item}</Text></View></Pressable>)}</View><Pressable onPress={()=>router.push("/repair/options?issue=Other%20issue" as never)} style={repairStyles.cta}><Text style={repairStyles.ctaText}>Other issue</Text></Pressable></ScrollView>;
}

type CommunityStory = { watched?:boolean; expires_at?:string;
  id: string; author_id: string; name: string; image: string; profile_avatar_url?: string; media_type?: string; caption: string; created_at?: string;
  likes_count: number; liked_by_me: boolean; view_count?: number; views_count?: number; views?: number;
};
type MediaViewerSelection = { postId: string; mediaIndex: number; uri: string; isVideo: boolean };
type MessageSummary = {
  id: string; other_user?: { id: string; full_name?: string; username?: string; avatar_url?: string };
  last_message?: { body?: string; created_at?: string }; unread_count: number;
};
type MessageRecipient = { id: string; full_name?: string; username?: string; avatar_url?: string; location?: string };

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

function StoryTile({ story, onPress }: { story: CommunityStory; count?: number; onPress: () => void }) {
  return <Pressable onPress={onPress} style={feedStyles.storyTile}>
    {story.media_type === "text" ? <View style={[feedStyles.storyImage, feedStyles.textStoryTile]}><Text style={feedStyles.storyTileText} numberOfLines={4}>{story.caption}</Text></View> : <Image source={{ uri: story.media_type === "video" ? story.profile_avatar_url || "" : story.image }} style={feedStyles.storyImage} />}
    <View style={feedStyles.storyShade} />
    <View style={[feedStyles.storyRing,story.watched&&{borderColor:"#afb2b6"}]}>{story.profile_avatar_url ? <Image source={{ uri: story.profile_avatar_url }} style={feedStyles.storyAvatar} /> : <View style={[feedStyles.storyAvatar, feedStyles.storyAvatarFallback]}><Ionicons name="person" size={18} color={colors.muted} /></View>}</View>

    {story.media_type === "video" && <View style={feedStyles.storyVideoBadge}><Ionicons name="play" size={11} color="#fff" /></View>}
    <Text style={feedStyles.storyName} numberOfLines={2}>{story.name}</Text>
  </Pressable>;
}
// Leave the inbox mounted at its previous scroll position. A direct link
// can skip mounting it altogether until the user actually opens the list.
const InboxPages = memo(function InboxPages({children}:{hidden:boolean;children:ReactNode}){
  return <>{children}</>;
},(_,next)=>next.hidden);

export function MessagesPage({ stories=[],seeStory,addStory,groupCount=0,backRef,direct=false,onClose, onOpenProfile, onUnreadCountChange, initialSelected }: {stories?:CommunityStory[];seeStory?:(x:CommunityStory)=>void;addStory?:()=>void;groupCount?:number;backRef?:{current:(()=>boolean)|null};direct?:boolean; onClose: () => void; onOpenProfile: (id: string) => void; onUnreadCountChange: (count: number) => void; initialSelected: string | null }) {
  const slide = useRef(new Animated.Value(direct?0:1)).current;
  const {group:linkedRoom}=useLocalSearchParams<{group?:string}>()
  const [tab,changeTab]=useState<"Chats"|"Groups"|"Calls"|"Menu">(linkedRoom?"Groups":"Chats")
  const [selected, setSelected] = useState<string | null>(initialSelected);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const user=useAuth().session?.user.id||"";
  const focused=useIsFocused();
  const [foreground,setForeground]=useState(AppState.currentState==="active");
  useEffect(()=>{const sub=AppState.addEventListener("change",state=>setForeground(state==="active"));return ()=>sub.remove()},[]);
  const ticks=useReceipts(selected,user);
  const currentThread=useRef(selected);
  currentThread.current=selected;
  const [newMessageMode, setNewMessageMode] = useState(false);
  const [mode,filterChat]=useState(""),[findText,queryChat]=useState("")
  useEffect(()=>{filterChat("");queryChat("")},[selected])
  function matchesChat(body:string){
    if(mode==="Search")return !body.startsWith("fx")&&body.toLowerCase().includes(findText.trim().toLowerCase())
    if(mode==="Voice notes")return body.startsWith("fxmedia:voice:")
    if(mode==="Stickers")return /^fx(sticker:|media:sticker:)/.test(body)
    if(mode==="Photos and links")return body.startsWith("fxmedia:photo:")||/https?:\/\//i.test(body)
    return true
  }
  const [replyStory,viewReplyStory]=useState<CommunityStory>();
  const [preview,showPreview]=useState("")
  const [menu,showMenu]=useState<any>(null)
  function returnToInbox(){
    Keyboard.dismiss()
    if(menu)showMenu(null)
    else if(mode)filterChat("")
    else if(assistantOpen)setAssistantOpen(false)
    else if(selected){setSelected(null);setNewMessageMode(false);setError("")}
    else if(newMessageMode)setNewMessageMode(false)
    else if(tab!=="Chats")changeTab("Chats")
    else return false
    return true
  }
  usePreventRemove(focused&&!!(selected||assistantOpen||newMessageMode),()=>{returnToInbox()})
  useEffect(()=>{if(backRef){backRef.current=returnToInbox;return ()=>{backRef.current=null}}})
  const swipeBack=useRef(PanResponder.create({
    onMoveShouldSetPanResponderCapture:(event,g)=>event.nativeEvent.pageX-g.dx<52&&g.dx>12&&g.dx>Math.abs(g.dy)*1.5,
    onPanResponderRelease:(_,g)=>{if(g.dx>30||g.vx>.38){Keyboard.dismiss();setSelected(null);setNewMessageMode(false);setError("")}}
  })).current
  const prefs=usePreferences();const pins=usePinChoice(user,"chat"),msgPins=usePinChoice(user,"message:"+selected); const [filter,searchInbox]=useState(""); const [conversations, setConversations] = useState<MessageSummary[]>(()=>inbox.get(user)||[]);
  useEffect(()=>{setConversations(inbox.get(user)||[])},[user]);
  const [messages,setMessages]=useState<any[]>(()=>initialSelected?(threads.get(user+initialSelected)||[]).slice(-20):[]);
  const [earlier,showEarlier]=useState(false);
  const [loadingOlder,older]=useState(false);
  const expanded=useRef(false);
  const latestReceipt=useRef("");
  useEffect(()=>{expanded.current=false;showEarlier(false);latestReceipt.current=""},[selected]);
  async function loadOlder(){
    if(!selected||loadingOlder||!messages.length)return;
    older(true);
    try{
      const rows=await listConversationMessages(selected,messages[0].created_at);
      if(currentThread.current!==selected)return;
      expanded.current=true;
      setMessages(current=>[...rows,...current.filter(m=>!rows.some(r=>r.id===m.id))]);
      showEarlier(rows.length>=40);
    }catch{jump.current=null;setError("Unable to load older messages.")}finally{older(false)}
  }
  const router=useRouter()
  const jump=useRef<string|null>(null)
  useEffect(()=>{jump.current=null;messageOffsets.current.clear()},[selected])
  useEffect(()=>{
    const id=jump.current
    if(!id||loadingOlder)return
    if(messages.some(m=>m.id===id))return
    if(earlier){void loadOlder();return}
    jump.current=null;Alert.alert("Earlier message unavailable")
  },[messages,earlier,loadingOlder])
  const messageOffsets=useRef(new Map<string,number>());
  const messagesScroll = useRef<ScrollView | null>(null);
  const [recipients, setRecipients] = useState<MessageRecipient[]>([]);
  const [recipientSearch, setRecipientSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const sending=false; // Local enqueue is synchronous.
  function selectCached(id:string){
    setMessages((threads.has(user+id) ? threads.get(user+id)||[] : []).slice(-20))
    setError("")
    setSelected(id)
  }
  const active = conversations.find(item => item.id === selected);
  const callRows=useCallHistory(selected?active?.other_user?.id:undefined,focused&&foreground);
  const controls=useInboxControls(user,focused&&foreground);const peerId=active?.other_user?.id;const unavailable=controls.blocks[peerId];
  const repairs=useThreadRepairs(user,peerId,!!selected&&!unavailable&&focused&&foreground);
  const activeName = plainNotice(active?.other_user?.full_name || active?.other_user?.username, "Conversation");
  const loadConversations = async () => {
    try {
      const rows = await listMyConversations() as MessageSummary[];
      setConversations(rows);
      onUnreadCountChange(rows.reduce((total, item) => total + Number(item.unread_count || 0), 0));
      setError("");
    } catch (reason) {
      if(!inbox.get(user)?.length)setError("Could not load messages.");
    } finally {
      setLoading(false);
    }
  };
  const warmIds=conversations.slice(0,3).map(c=>c.id).join(",")
  useEffect(()=>{
    if(!focused||!foreground||selected||!user||!warmIds)return
    let cancelled=false
    const timer=setTimeout(async()=>{
      for(const id of warmIds.split(",")){
        if(cancelled||currentThread.current)return
        if(!threads.get(user+id)?.length)await listConversationMessages(id,undefined,true).catch(()=>{})
      }
    },180)
    return ()=>{cancelled=true;clearTimeout(timer)}
  },[warmIds,user,focused,foreground,selected])
  useEffect(() => { Animated.timing(slide, { toValue: 0, duration: 190, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(); }, [slide]);
  useEffect(() => {
    if (initialSelected) {
      setSelected(initialSelected);
      setNewMessageMode(false);
    }
  }, [initialSelected]);
  useEffect(() => {
    let timer=setTimeout(()=>void loadConversations(), inbox.has(user)?250:0);
    const unsubscribe=subscribeMyConversationMessages(()=>{clearTimeout(timer);timer=setTimeout(()=>void loadConversations(),120)});
    return ()=>{clearTimeout(timer);unsubscribe()};
  }, [user]);
  useEffect(() => {
    if(!selected)setMessages([]);
    else if(focused&&foreground&&!expanded.current){
      requestAnimationFrame(()=>{if(currentThread.current===selected){
        const recent=threads.get(user+selected)||[];
        if(recent.length)setMessages(old=>{
          const next=recent.slice(-40);
          return next.length===old.length&&old.every((r,i)=>r===next[i])?old:next;
        });
      }});
      // A switch to another thread invalidates the scheduled cache read.
    }
    setError("");
    if(!selected||!foreground||!focused)return;
    let live=true,version=0;
    async function refresh(){
      const request=++version;
      try{
        const rows=await listConversationMessages(selected!,undefined,!expanded.current);
        if(!live||request!==version)return;
        if(!expanded.current)showEarlier(rows.length>=40);
        setMessages(prev=>{
          const tail=rows[rows.length-1];
          if(!tail)return [];
          const pending=prev.filter(m=>m.conversation_id===selected&&m.is_mine&&m.created_at>tail.created_at);
          const history=expanded.current&&rows.length>=500?prev.filter(m=>m.conversation_id===selected&&m.created_at<rows[0].created_at):[];
          const merged=[...history,...rows,...pending];return prev.length===merged.length&&prev.every((m,i)=>m===merged[i])?prev:merged
        });
        const last=rows.filter(m=>!m.is_mine).pop();
        if(last?.body&&latestReceipt.current!==last.id&&!last.body.startsWith("🔒")&&AppState.currentState==="active"){
          latestReceipt.current=last.id;
          await receipt(selected!,last.created_at,true);
          if(live)void loadConversations();
        }
      }catch(e){if(live&&!threads.get(user+selected!)?.length&&!queued(user).length)setError("Could not refresh messages.")}
    }
    // Let the local transcript paint before reconciling with the server.
    const pendingRefresh=setTimeout(refresh,threads.has(user+selected)?180:0);
    const unsubscribe=subscribeConversationMessages(selected,()=>{clearTimeout(pendingRefresh);void refresh()});
    return ()=>{live=false;clearTimeout(pendingRefresh);unsubscribe()};
  },[selected,user,foreground,focused]);
  useEffect(() => {
    if (!newMessageMode) return;
    let activeRequest = true;
    const search=recipientSearch.trim().toLowerCase();
    const known=conversations.map(c=>c.other_user).filter(p=>p?.id&&
      [p.full_name,p.username].join(" ").toLowerCase().includes(search));
    setRecipients(known as MessageRecipient[]);
    const lookup=setTimeout(()=>listMessageRecipients(recipientSearch).then(rows => {
      if (activeRequest) setRecipients(rows as MessageRecipient[]);
    }).catch(reason => {
      if (activeRequest) setError(reason instanceof Error ? reason.message : "Could not find Brelap members.");
    }),search?180:0);
    return () => { activeRequest = false;clearTimeout(lookup); };
  }, [newMessageMode, recipientSearch]);
  const picking=useRef(false);
  const openRecipient = async (recipient: MessageRecipient) => {
    if(picking.current||recipient.id===user)return;
    picking.current=true;
    try {
      setError("");
      const existing=conversations.find(c=>c.other_user?.id===recipient.id)?.id;
      if(!existing){
        router.push({pathname:"/chat",params:{messageTo:recipient.id}});
        setNewMessageMode(false);
        return;
      }
      const conversationId=existing;
      selectCached(conversationId);
      void loadConversations();
      setNewMessageMode(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not start this conversation.");
    }finally{picking.current=false}
  };
  const [,bumpQueue]=useState(0)
  useEffect(()=>listenQueue(sent=>{
    bumpQueue(v=>v+1)
    if(sent&&!sent.epoch&&sent.sender_id===user){
      if(sent.conversation_id===currentThread.current)setMessages(prev=>prev.some(m=>m.id===sent.id)?prev:[...prev,sent])
      void loadConversations()
    }
  }),[user])
  const outgoing=queued(user).filter(m=>!m.epoch)
  const rawMessages=outgoing.length?[...messages,...outgoing.filter(q=>q.conversation_id===selected&&!messages.some(m=>m.id===q.id))]:messages
  const visibleMessages=rawMessages.filter(m=>m?.id).map(m=>typeof m.body==="string"?m:{...m,body:""});
  const sendMessage = async (body:string) => {
    if(!selected||!body||sending||currentThread.current!==selected)return false;
    try{setError("");await enqueue(user,selected,body);if(currentThread.current===selected)messagesScroll.current?.scrollTo({y:0,animated:false});return true}
    catch(e){setError(e instanceof Error?e.message:"Could not save message.");return false}
  };
  const inboxSwipe=useSwipe(["Chats","Calls","Groups","Menu"],tab,v=>changeTab(v as typeof tab))
  const [barWidth,measureBar]=useState(0)
  const slot=barWidth/4
  const header=(tab:string)=>(tab!=="Groups"||selected||assistantOpen||newMessageMode)&&<View style={feedStyles.messageHeader}>
        <Pressable onPress={()=>{if(!returnToInbox())onClose()}} hitSlop={10}><Ionicons name="arrow-back" size={23} color={colors.ink} /></Pressable>
        {selected&&!assistantOpen&&<Pressable onPress={() => active?.other_user?.id && onOpenProfile(active.other_user.id)} accessibilityRole="button" accessibilityLabel={"View " + activeName + " profile"}>
            {active?.other_user?.avatar_url ? <Image source={identitySource(active.other_user.avatar_url)} style={{width:42,height:42,borderRadius:21}} /> : <View style={[feedStyles.avatarFallback,{width:42,height:42,borderRadius:21}]}><Ionicons name="person" size={28} color={colors.muted} /></View>}
          </Pressable>}<View style={feedStyles.messageTitleWrap}><Text numberOfLines={1} style={[feedStyles.messageTitle,tab==="Chats"&&!selected&&!assistantOpen&&!newMessageMode&&{color:colors.blue,fontSize:25},selected&&{fontSize:15,lineHeight:20,fontWeight:"500"}]}>{assistantOpen ? "Brelap Repair Guide" : selected ? activeName : newMessageMode ? "New message" : tab==="Chats"?"Messages":tab}</Text>{assistantOpen?<Text style={feedStyles.messageSubtitle}>Safe device repair advice</Text>:selected&&active?.other_user?.id?<Presence key={active.other_user.id} peer={active.other_user.id}/>:null}</View>
        {selected&&!assistantOpen&&!unavailable&&<ChatActions filter={v=>{queryChat("");filterChat(v)}} peer={active?.other_user} profile={()=>active?.other_user?.id&&onOpenProfile(active.other_user.id)}/>}
        {!assistantOpen && !selected && !newMessageMode && tab==="Chats" && <Pressable style={feedStyles.newMessageButton} hitSlop={8} onPress={() => setNewMessageMode(true)} accessibilityRole="button" accessibilityLabel="New message"><Ionicons name="create-outline" size={22} color={colors.ink} /></Pressable>}
      </View>
  const chats=selected||assistantOpen ? null : newMessageMode ? (
    <FlatList<MessageRecipient> key="recipients" data={recipients.filter(r=>r.id!==user)}
      initialNumToRender={10} maxToRenderPerBatch={6} windowSize={5}
      keyboardShouldPersistTaps="always" contentContainerStyle={feedStyles.messageList}
      keyExtractor={item=>item.id}
      ListHeaderComponent={<>
          <Text style={feedStyles.newMessageHint}>Choose a Brelap member to start a conversation.</Text>
          <View style={feedStyles.recipientSearch}><Ionicons name="search-outline" size={18} color={colors.muted} /><TextInput value={recipientSearch} onChangeText={setRecipientSearch} placeholder="Search members" placeholderTextColor={colors.muted} style={feedStyles.messageInput} /></View>
      </>}
      ListEmptyComponent={<Text style={feedStyles.emptyMessages}>No members found.</Text>}
      renderItem={({item})=><Pressable key={item.id} onPress={() => void openRecipient(item)} style={({ pressed }) => [feedStyles.messageRow, pressed && feedStyles.pressed]}>
            {item.avatar_url ? <Image source={{ uri: item.avatar_url }} style={feedStyles.messageAvatar} /> : <View style={[feedStyles.messageAvatar, feedStyles.avatarFallback]}><Ionicons name="person" size={20} color={colors.muted} /></View>}
            <View style={feedStyles.messageCopy}><Text style={feedStyles.messageName}>{item.full_name || item.username || "Brelap member"}</Text><Text style={feedStyles.messagePreview}>{item.location || (item.username ? `@${item.username}` : "")}</Text></View>
          </Pressable>}
    />
  ) : (
    <FlatList<MessageSummary> key="inbox" showsVerticalScrollIndicator={false}
      data={pins.sorted(conversations).filter(c=>!filter||[c.other_user?.full_name,c.other_user?.username].join(" ").toLowerCase().includes(filter.toLowerCase()))}
      initialNumToRender={10} maxToRenderPerBatch={6} windowSize={5}
      keyExtractor={item=>item.id}
      contentContainerStyle={feedStyles.messageList} keyboardShouldPersistTaps="always"
      ListHeaderComponent={<>
          {!!error && <Text style={feedStyles.messageError}>{error}</Text>}
          <InboxSearch style={{fontFamily:"Jakarta",backgroundColor:"#f3f5fa",padding:12,borderRadius:20,marginVertical:10}} placeholder="Search chats" value={filter} onChangeText={searchInbox}/>
 {(!filter&&addStory)&&<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:10,paddingVertical:8}}>
 <Pressable onPress={addStory} style={{alignItems:"center",gap:7,width:74}}><View style={{width:60,height:60,alignItems:"center",justifyContent:"center",borderRadius:30,backgroundColor:"#ecf3ff"}}><Ionicons name="add-circle" color={colors.blue} size={29}/></View><Text style={{fontFamily:"JakartaSemi",fontSize:11}}>Create story</Text></Pressable>
 {stories.map(x=><Pressable key={x.id} onPress={()=>seeStory?.(x)} style={{alignItems:"center",gap:7,width:70}}><View style={{borderWidth:2,borderRadius:30,borderColor:x.watched?"#afb2b6":colors.blue,padding:2}}>{x.profile_avatar_url?<Image source={{uri:x.profile_avatar_url}} style={{width:52,height:52,borderRadius:26}}/>:<Ionicons name="person-circle" size={52} color={colors.blue}/>}</View><Text numberOfLines={1} style={{fontFamily:"JakartaSemi",fontSize:11}}>{x.name}</Text></Pressable>)}</ScrollView>}
          <Pressable onPress={() => { setSelected(null); setAssistantOpen(true); }} style={({ pressed }) => [feedStyles.messageRow, pressed && feedStyles.pressed]}>
            <View style={[feedStyles.messageAvatar, { backgroundColor: colors.blue, alignItems: "center", justifyContent: "center" }]}><Ionicons name="construct-outline" size={20} color="#fff" /></View>
            <View style={feedStyles.messageCopy}><Text style={feedStyles.messageName}>Brelap Repair Guide</Text><Text style={feedStyles.messagePreview}>Safe repair advice and nearby professionals</Text></View>

          </Pressable>

      </>}
      renderItem={({item})=>{
            const user = item.other_user;
            const name = user?.full_name || user?.username || "Brelap member";
            return <Pressable key={item.id} onLongPress={()=>user?.id?controls.open({peer:user.id,name,pinned:pins.has(item.id),pin:()=>pins.toggle(item.id),profile:()=>onOpenProfile(user.id)}):pins.choose(item.id)} onPress={() => selectCached(item.id)} style={({ pressed }) => [feedStyles.messageRow, pressed && feedStyles.pressed]}>
              {user?.avatar_url ? <Image source={{ uri: user.avatar_url }} style={feedStyles.messageAvatar} /> : <View style={[feedStyles.messageAvatar, feedStyles.avatarFallback]}><Ionicons name="person" size={20} color={colors.muted} /></View>}
              <View style={feedStyles.messageCopy}><Text style={feedStyles.messageName}>{plainNotice(name, "Brelap member")}</Text><Text style={feedStyles.messagePreview} numberOfLines={1}>{controls.blocks[user?.id]?"This person is unavailable":prefs.preview?messagePreview(outgoing.filter(m=>m.conversation_id===item.id).at(-1)?.body||item.last_message?.body):"Message"}</Text></View>
              {pins.has(item.id)&&<Pin size={16} color={colors.blue}/>}<View style={feedStyles.messageMeta}>{item.unread_count > 0 && <View style={feedStyles.unread}><Text style={feedStyles.unreadText}>{item.unread_count}</Text></View>}</View>
            </Pressable>;
      }}
      ListEmptyComponent={<>
          {loading && !conversations.length && !error && <ContentSkeleton/>}
          {!loading && conversations.length === 0 && !error && <Pressable onPress={()=>setNewMessageMode(true)}><Scene name="chat"/><Text style={feedStyles.emptyMessages}>No conversations yet. Start a message with a Brelap member.</Text><Text style={{textAlign:"center",fontFamily:"JakartaBold",color:colors.blue}}>New message</Text></Pressable>}
      </>}
    />
  );
  return <Animated.View style={[feedStyles.messageOverlay, { opacity: slide.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), transform: [{ translateX: slide.interpolate({ inputRange: [0, 1], outputRange: [0, 420] }) }, { scale: slide.interpolate({ inputRange: [0, 1], outputRange: [1, 0.98] }) }] }]}>
      {replyStory&&selected&&<StoryViewer key={replyStory.id} items={[replyStory]} start={replyStory.id} close={()=>viewReplyStory(undefined)} refresh={()=>{}}/>}
      <ChatDock>{controls.sheet}{pins.sheet}{msgPins.sheet}
      {(assistantOpen||selected||newMessageMode)&&header(tab)}
      {assistantOpen ? <RepairAssistant onOpenRepairer={onOpenProfile} /> : selected&&unavailable?<Unavailable mine={unavailable==="mine"} undo={()=>controls.block(peerId)}/>: selected ? <View {...swipeBack.panHandlers} style={feedStyles.chatBody}><ChatWallpaper/><Receipts.Provider value={ticks}><PinnedLine message={messages.find(m=>m.conversation_id===selected&&msgPins.has(m.id))} onPress={()=>{const m=messages.find(m=>msgPins.has(m.id));if(m)msgPins.choose(m.id)}}/>
        {!!mode&&<View style={{backgroundColor:"white",paddingHorizontal:16,paddingVertical:10,flexDirection:"row",alignItems:"center",gap:12}}>
        {mode==="Search"?<TextInput placeholder="Search loaded messages" autoFocus value={findText} onChangeText={queryChat} style={{flex:1,fontSize:16,padding:8}}/>:<Text style={{flex:1,fontSize:16,fontWeight:"600"}}>{mode} · {messages.filter(m=>m.conversation_id===selected&&matchesChat(m.body)).length}</Text>}
        <Pressable hitSlop={10} onPress={()=>{Keyboard.dismiss();filterChat("")}}><Ionicons name="close" size={21}/></Pressable></View>}
        <ScrollView key={selected} maintainVisibleContentPosition={{minIndexForVisible:0,autoscrollToTopThreshold:72}} ref={messagesScroll} style={[feedStyles.sentMessages,feedStyles.upright]} contentContainerStyle={feedStyles.chatMessages} keyboardShouldPersistTaps="always">
          {timeline(visibleMessages.filter(m=>m.conversation_id===selected&&matchesChat(m.body)),mode?[]:expanded.current?callRows:callRows.slice(0,40),mode?[]:repairs.items).map((message:any,i,rows) => {
            const separator=(!i||new Date(rows[i-1].created_at).toDateString()!==new Date(message.created_at).toDateString())&&<Text style={{backgroundColor:"white",paddingVertical:6,paddingHorizontal:12,alignSelf:"center",borderRadius:9,fontSize:12,color:"#4d535a",marginVertical:4}}>{dayLabel(message.created_at)}</Text>
            if(message.repair)return <View style={feedStyles.upright} key={"repair-"+message.repair.id}>{separator}<RepairBubble uid={user} r={message.repair} update={repairs.update}/></View>
            if(message.call)return <View style={feedStyles.upright} key={'call-'+message.call.id}>{separator}<CallCard user={user} peer={active?.other_user} call={message.call}/></View>
            const photo=!message.deleted_at&&message.body?.startsWith("fxmedia:photo:")

            const storyReply = message.deleted_at?null:parseReply(message.body);
            const sticker=message.body?.startsWith("fxsticker:")||message.body?.startsWith("fxmedia:sticker:");
            const short=!storyReply&&!message.body?.startsWith("fx")&&message.body?.length<=12&&!message.body.includes("\n");
            return <View style={feedStyles.upright} key={message.id} onLayout={e=>{const y=e.nativeEvent.layout.y;messageOffsets.current.set(message.id,y);if(jump.current===message.id){jump.current=null;requestAnimationFrame(()=>messagesScroll.current?.scrollTo({y:Math.max(0,y-46),animated:true}))}}}>{separator}<Pressable onPress={storyReply?async()=>{
 if(storyReply.kind==="message"){
 const y=messageOffsets.current.get(storyReply.id)
 if(y==null){if(!earlier)return Alert.alert("Earlier message unavailable");jump.current=storyReply.id;await loadOlder();return}
 messagesScroll.current?.scrollTo({y:Math.max(0,y-46),animated:true});return
 }
 if(storyReply.kind==="comment"){
 const {data}=await supabase.from("comments").select("post_id").eq("id",storyReply.id).maybeSingle()
 if(!data)return Alert.alert("Comment unavailable")
 router.push(("/community?post="+data.post_id+"&comment="+storyReply.id) as never);return
 }
 if(storyReply.kind==="story"){
 const owner=message.is_mine?peerId:user
 try{
   const row=await resolveStory(owner,storyReply,message.created_at)
   if(currentThread.current!==selected)return
   if(!row)return Alert.alert("Story expired or removed")
   Keyboard.dismiss()
   viewReplyStory(row)
 }catch{Alert.alert("Couldn’t load this story","Try again when connected.")}
 return
 }
 if(!storyReply.id)return Alert.alert("Original unavailable")
 router.push(("/community?post="+storyReply.id) as never)
 }:sticker?()=>showPreview(message.body):undefined} delayLongPress={330} onLongPress={()=>{Keyboard.dismiss();Vibration.vibrate(28);!message.pending&&showMenu(message)}} key={message.id} style={[feedStyles.sentBubble, storyReply && feedStyles.storyReplyMessage, !message.is_mine && feedStyles.receivedBubble,short&&{flexDirection:"row",alignItems:"flex-end",gap:7},(photo||sticker)&&{backgroundColor:"transparent",paddingHorizontal:0,paddingVertical:0}]}>
            {storyReply&&<ReplyPreview reply={storyReply} thread={selected} original={storyReply.kind==="message"?messages.find(m=>m.conversation_id===selected&&m.id===storyReply.id):undefined} owner={message.is_mine?peerId:user} stamp={message.created_at}/>}
            {message.deleted_at?<View style={{flexDirection:"row",alignItems:"center",gap:6,paddingVertical:2}}>
              <Ionicons name="ban-outline" size={16} color={message.is_mine?"#ffffffbb":"#788493"}/>
              <Text style={{flexShrink:1,fontSize:14,fontStyle:"italic",color:message.is_mine?"#ffffffcc":"#6d7886"}}>{message.body}</Text>
            </View>:<ContentBoundary label="this message"><ChatContent menu={()=>{Keyboard.dismiss();Vibration.vibrate(28);!message.pending&&showMenu(message)}} mine={message.is_mine} body={message.body} thread={selected}><Text style={[feedStyles.sentText, !message.is_mine && feedStyles.receivedText]}>{storyReply ? storyReply.text : message.body}</Text></ChatContent></ContentBoundary>}
            <View style={{flexDirection:"row",alignItems:"center",alignSelf:"flex-end",gap:3,...(photo?{position:"absolute" as const,bottom:7,right:8,backgroundColor:"#0008",borderRadius:10,paddingVertical:2,paddingHorizontal:6}:sticker?{backgroundColor:"#0006",borderRadius:10,paddingHorizontal:6}:null)}}><Text style={{fontSize:10,color:message.is_mine||photo||sticker?"#ffffffdf":colors.muted}}>{message.edited_at?"Edited · ":""}{new Date(message.created_at).toLocaleTimeString(undefined,{hour:"2-digit",minute:"2-digit"})}</Text>{message.failed?<Pressable onPress={()=>{try{retryPending(message.id)}catch{setError("Could not retry message")}}}><Text style={{color:"white",fontSize:12}}>Failed · Retry</Text></Pressable>:message.pending?<Ionicons name="time-outline" size={13} color="white"/>:message.is_mine&&!message.deleted_at&&<Ticks at={message.created_at}/>}</View>
          </Pressable></View>;
          }).reverse()}
          <View style={{alignItems:"center",gap:9,paddingTop:12,transform:[{scaleY:-1}],paddingBottom:10}}>

            <Text style={{maxWidth:"85%",textAlign:"center",backgroundColor:"#fff0cf",borderRadius:10,padding:10,fontSize:12,color:"#645942"}}>🔒 This version encrypts new messages and attachments. Brelap manages the keys.</Text>
          </View>
          {earlier&&<Pressable disabled={loadingOlder} onPress={loadOlder} style={{transform:[{scaleY:-1}],alignSelf:"center",padding:9,borderRadius:15,backgroundColor:"white"}}><Text style={{color:colors.blue}}>{loadingOlder?"…":"Earlier messages"}</Text></Pressable>}
        </ScrollView>
        {!!error && <Text style={feedStyles.messageError}>{error}</Text>}
        {!!preview&&<Modal transparent animationType="fade" onRequestClose={()=>showPreview("")}><Pressable onPress={()=>showPreview("")} style={{flex:1,alignItems:"center",justifyContent:"center",backgroundColor:"#08152970"}}><View pointerEvents="none" style={{transform:[{scale:1.65}]}}><ChatContent body={preview} thread={selected}><View/></ChatContent></View></Pressable></Modal>}
        {menu&&<MessageMenu pinned={msgPins.has(menu.id)} pin={()=>msgPins.toggle(menu.id)} onChange={updated=>{
          const apply=(rows:any[])=>updated?rows.map(r=>r.id===menu.id?updated:r):rows.filter(r=>r.id!==menu.id)
          threads.set(user+selected,apply(threads.get(user+selected)||messages))
          if(currentThread.current===selected)setMessages(apply)
          void loadConversations()
        }} row={menu} user={user} close={()=>showMenu(null)}/>}<ChatBar key={selected} thread={selected} user={user} send={sendMessage} busy={sending}/></Receipts.Provider>
      </View> : newMessageMode ? chats : null}
      <View style={{flex:1,marginHorizontal:-18,display:selected||assistantOpen||newMessageMode?"none":"flex"}}>
      <InboxPages hidden={!!selected||assistantOpen||newMessageMode}>
      {!selected&&!assistantOpen&&!newMessageMode&&<>
       <OrderPager swipe={inboxSwipe}>{page=><View style={{flex:1,paddingHorizontal:18}}>
       {header(page)}
       {page==="Menu"?<InboxMenu groups={()=>inboxSwipe.move(2)} newChat={()=>{changeTab("Chats");setNewMessageMode(true)}}/>:page==="Calls"?<View style={{flex:1,marginHorizontal:-18}}><RecentCalls active={tab==="Calls"&&focused&&foreground} open={onOpenProfile}/></View>:page==="Groups"?<View style={{flex:1,marginHorizontal:-18}}><MessageGroups active={!selected&&tab==="Groups"} onClose={()=>inboxSwipe.move(0)}/></View>:chats}
       </View>}</OrderPager>
      </>}
      </InboxPages>
      </View>
      {!selected&&!assistantOpen&&!newMessageMode&&<BlurView tint="light" intensity={52} experimentalBlurMethod={Platform.OS==="android"&&Number(Platform.Version)<31?"none":"dimezisBlurView"} onLayout={e=>measureBar(e.nativeEvent.layout.width)} style={{flexDirection:"row",backgroundColor:"#ffffffdc",paddingVertical:8,borderTopWidth:StyleSheet.hairlineWidth,borderColor:"#e9ebef"}}>
        {!!slot&&<Animated.View pointerEvents="none" style={{position:"absolute",top:8,height:32,width:64,borderRadius:18,left:(slot-64)/2,backgroundColor:"#deedff",transform:[{translateX:Animated.multiply(inboxSwipe.x,slot)},{scaleX:inboxSwipe.x.interpolate({inputRange:[0,.5,1,1.5,2,2.5,3],outputRange:[1,1.42,1,1.42,1,1.42,1]})}]}}/>}
        {(["Chats","Calls","Groups","Menu"] as const).map((t,i)=>{
          const range=[i-1,i,i+1]
          const focus=inboxSwipe.x.interpolate({inputRange:range,outputRange:[0,1,0],extrapolate:"clamp"})
          const tint=inboxSwipe.x.interpolate({inputRange:range,outputRange:[colors.ink,colors.blue,colors.ink],extrapolate:"clamp"})
          const Icon=[MessageCircle,Phone,UsersRound,InboxMenuIcon][i],activeTab=t===tab
          const count=i===2?groupCount:i===0?conversations.reduce((sum,x)=>sum+Number(x.unread_count||0),0):0
          return <Pressable key={t} accessibilityRole="tab" accessibilityState={{selected:activeTab}} quiet onPress={()=>inboxSwipe.move(i)} style={{flex:1,alignItems:"center",gap:3}}>
            <View style={{paddingHorizontal:21,paddingVertical:5,borderRadius:20,backgroundColor:"transparent"}}>
              <View><Animated.View style={{opacity:Animated.subtract(1,focus)}}><Icon size={22} color={colors.ink}/></Animated.View><Animated.View style={{position:"absolute",opacity:focus}}><Icon size={22} color={colors.blue}/></Animated.View></View>
              {count>0&&<View style={[feedStyles.unread,{position:"absolute",right:0,top:-3}]}><Text style={feedStyles.unreadText}>{count>99?"99+":count}</Text></View>}
            </View><Animated.Text style={{fontFamily:"JakartaSemi",fontSize:12,color:tint}}>{t}</Animated.Text>
          </Pressable>
        })}
      </BlurView>}
    </ChatDock>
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
  const [appIsActive, setAppIsActive] = useState(AppState.currentState !== "background");
  const feedPrefs=usePreferences(),playFeed=feedPrefs.autoplay; const communityIsActive = isActive && routeFocused && appIsActive;
  const cacheKey="public-feed-v2:"+(session?.user.id||"guest")
  const [offline,markOffline]=useState(false),[retry,reload]=useState(0)
  const [renderLimit,showMorePosts]=useState(6);
  const [initialFeed,waitingFeed]=useState(true);
  const cursor=useRef(0),fetching=useRef(false),epoch=useRef(0)
  const refreshedFeed=useRef({at:0,key:"",retry:-1});
  const loadPage=useCallback(async(reset=false)=>{
    if(!reset&&(fetching.current||cursor.current<0))return
    const ticket=++epoch.current, offset=reset?0:cursor.current
    fetching.current=true
    try{
      const {rows,more}=await feedPage(offset)
      // Only enrich IDs already returned by the RLS-filtered feed. Older
      // backends and slow connections retain local recency and personalization.
      if (rows.length && epoch.current === ticket) {
        void (async()=>{
        const controller = new AbortController()
        const timer = setTimeout(() => controller.abort(), 900)
        try {
          const {data} = await supabase.rpc("feed_signals", {ids: rows.map(r => r.id)}).abortSignal(controller.signal)
          const signals = new Map((data as FeedSignal[] | null)?.map(s => [s.post_id, s]))
          if(epoch.current===ticket&&signals.size)setFeedRows(old=>old.map(row=>signals.has(row.id)?{...row,feedSignal:signals.get(row.id)}:row))
        } catch { /* optional enrichment */ }
        finally { clearTimeout(timer) }
        })()
      }
      if(epoch.current!==ticket)return
      cursor.current=more?offset+12:-1
      setFeedRows(old=>{
        const ids=new Set(rows.map(r=>r.id))
        const tail=more?old.slice(offset+rows.length).filter(r=>!ids.has(r.id)):[]
        return [...old.slice(0,offset),...rows,...tail].slice(0,Math.max(200,offset+rows.length))
      })
      markOffline(false)
    }catch{if(ticket===epoch.current)markOffline(true)}
    finally{if(ticket===epoch.current){fetching.current=false;waitingFeed(false)}}
  },[cacheKey])
  useEffect(()=>{let active=true;Store.getItem(cacheKey).then(v=>{if(v&&active&&cursor.current===0){const data=JSON.parse(v);if(Array.isArray(data))setFeedRows(old=>old.length||cursor.current!==0?old:data.filter(x=>x?.id && (!x.body||typeof x.body==="string")).slice(0,200))}}).catch(()=>{})
   return ()=>{active=false;epoch.current++;cursor.current=0}},[cacheKey])
  useFocusEffect(useCallback(()=>{
    if(!isActive)return;
    let live=true;
    const recent=refreshedFeed.current;
    if(recent.key!==cacheKey||recent.retry!==retry||Date.now()-recent.at>30000){
      refreshedFeed.current={at:Date.now(),key:cacheKey,retry};
      listStories().then(rows=>{if(live)setStories(rows as CommunityStory[])}).catch(()=>{});
      void loadPage(true);
    }
    return ()=>{live=false};
  },[isActive,retry,loadPage,cacheKey]))
  const [story, setStory] = useState<CommunityStory | null>(null);
  const [stories, setStories] = useState<CommunityStory[]>(()=>storedStories());
  const watchedStory=useStoryRings();
  const storyGroups = Array.from(stories.reduce((groups, item) => {
    const key = item.author_id || item.id;
    const group = groups.get(key) || [];
    group.unshift(item);
    groups.set(key, group);
    return groups;
  }, new Map<string, CommunityStory[]>()).values());
  const storyTiles=storyGroups.map(g=>g.find(x=>!watchedStory(x))||{...g[0],watched:true});
  const feedProgress=useRef(new Animated.Value(0)).current
  const [followingOnly, setFollowingOnly] = useState(false);
  const [following, setFollowing] = useState<Set<string> | null>(null);
  useEffect(() => {
    if (!communityIsActive) return;
    let live = true;
    if(!session)setFollowing(null);
    followingIds().then(ids=>{if(live)setFollowing(ids)}).catch(()=>{
      if(live&&followingOnly){feedProgress.setValue(0);setFollowingOnly(false);Alert.alert("Cannot load followed accounts");}
    });
    return () => {live=false};
  }, [communityIsActive,followingOnly,session?.user.id]);
  const feedList=useRef<ScrollView>(null)
  useEffect(()=>onPostDeleted(id=>setFeedRows(old=>old.filter(r=>r.id!==id))),[])
  const [feedRows, setFeedRows] = useState<any[]>(()=>{
    const saved=read<any[]>(cacheKey);
    return Array.isArray(saved)?saved.filter(x=>x?.id && (!x.body||typeof x.body==="string")):[];
  });
  useEffect(()=>{
    if(!feedRows.length && cursor.current===0)return;
    // Merge page and ranking updates before serializing the same feed twice.
    const timer=setTimeout(()=>{
      const rows=feedRows.filter(r=>r.visibility==="public").slice(0,200);
      if(!saveSnapshot(cacheKey,rows,session?.user.id) && !offline && cursor.current!==0)
        void Store.setItem(cacheKey,JSON.stringify(rows)).catch(()=>{});
    },350);
    return ()=>clearTimeout(timer);
  },[cacheKey,feedRows,offline,session?.user.id])
  useEffect(()=>{
    if(!communityIsActive)return;
    function expire(){
      const now=Date.now();
      setStories(old=>{
        const next=old.filter(s=>Date.parse(s.expires_at||"")>now||(!s.expires_at&&Date.parse(s.created_at||"")+86400000>now));
        return old.length===next.length?old:next;
      });
    }
    expire();
    const id=setInterval(expire,30000);
    return ()=>clearInterval(id);
  },[communityIsActive])
  const [activeFeedPostId, setActiveFeedPostId] = useState<string | null>(null);
  const [mediaViewer, setMediaViewer] = useState<MediaViewerSelection | null>(null);
  const postLayouts = useRef(new Map<string, { y: number; height: number }>());
  const recordedPostViews = useRef(new Set<string>());
  const feedScrollY = useRef(0);
  const feedViewportHeight = useRef(0);
  const [commenterAvatar, setCommenterAvatar] = useState(() => getStoredProfile().avatarUrl || "");
  const chatBack=useRef<(()=>boolean)|null>(null)
  const [messagesOpen, setMessagesOpen] = useState(false);
  const entry=useLocalSearchParams<{compose?:string;conversation?:string;post?:string;group?:string}>()
  const [linkedPost,setLinkedPost]=useState<any>()
  const [excluded,exclude]=useState(new Set<string>())
  useFocusEffect(useCallback(()=>{
   let current=true;setLinkedPost(undefined)
   async function resolve(){
    const blocks=session?await supabase.rpc("fixora_boundaries"):{data:[],error:null}
    if(!current||blocks.error)return
    const ids=new Set<string>(blocks.data.map((x:any)=>x.blocked_id));exclude(ids)
    if(!entry.post)return
    const {data}=await supabase.from("posts_feed").select("*").eq("id",entry.post).maybeSingle()
    if(current&&data&&!ids.has(data.author_id)){setLinkedPost(data);feedList.current?.scrollTo({y:0,animated:false})}
   }
   void resolve()
   return()=>{current=false}
  },[entry.post,session?.user.id]))
  const [composeOpen,setComposeOpen]=useState(entry.compose==="1");
  useEffect(()=>{if(entry.group)setMessagesOpen(true)},[entry.group]);
  useEffect(()=>{if(entry.conversation){setInitialMessageRecipient(entry.conversation);setMessagesOpen(true)}},[entry.conversation]);
  const motion=useComposeMotion();
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [storyPickerOpen, setStoryPickerOpen] = useState(false);
  const [privateCount, setUnreadCount] = useState(0);
  const [groupCount,setGroupCount]=useState(0);
  const unreadCount=privateCount+groupCount;
  useEffect(()=>{
    if(!session?.user.id){setGroupCount(0);return}
    if(!communityIsActive)return
    let live=true
    const refresh=async()=>{const {data}=await supabase.rpc("fixora_groups",{action:"badge"});if(live&&typeof data==="number")setGroupCount(data)}
    void refresh()
    const t=setInterval(()=>{if(AppState.currentState==="active")void refresh()},messagesOpen?8000:20000)
    return ()=>{live=false;clearInterval(t)}
  },[communityIsActive,session?.user.id,messagesOpen]);
  const [initialMessageRecipient, setInitialMessageRecipient] = useState<string | null>(null);
  const recordPostViewOnce = (postId: string,origin:"feed"|"reels"="feed") => {
    if (!session?.user.id || (origin==="feed"&&recordedPostViews.current.has(postId))) return;
    recordedPostViews.current.add(postId);
    void recordPostView(postId,origin)
      .catch(error => {
        recordedPostViews.current.delete(postId);
        console.warn("Post view was not saved:", error instanceof Error ? error.message : error);
      });
  };
  useEffect(() => { recordedPostViews.current.clear(); }, [session?.user.id]);
  const checkVisiblePostViews = () => {
    if (!communityIsActive || !feedViewportHeight.current) return;
    const top = feedScrollY.current;
    const current=new Set<string>()
    setActiveFeedPostId(visibleVideo(postLayouts.current, videoIds, top, feedViewportHeight.current,id=>{current.add(id);recordPostViewOnce(id)}));
    recordedPostViews.current=current;
  };
  const handleCommunityScroll = (event: any) => {
    onScroll(event);
    const {contentSize,contentOffset,layoutMeasurement}=event.nativeEvent
    if(contentSize.height-contentOffset.y-layoutMeasurement.height<750){
      if(renderLimit<matchingPosts.length)showMorePosts(renderLimit+6);
      else if(!offline)void loadPage()
    }
    const nextY = Math.max(0, event.nativeEvent.contentOffset.y);
    feedScrollY.current = nextY; feedViewportHeight.current=event.nativeEvent.layoutMeasurement.height;
    checkVisiblePostViews();
    motion.follow(event.nativeEvent);
  };
  useEffect(() => {
    const subscription = AppState.addEventListener("change", state => setAppIsActive(state === "active"));
    return () => subscription.remove();
  }, []);
  useEffect(() => {
    if (communityIsActive) {
      const frame = requestAnimationFrame(checkVisiblePostViews);
      return () => cancelAnimationFrame(frame);
    }
    if(!isActive||!routeFocused){setMediaViewer(null);setStory(null)}
    return undefined;
  }, [communityIsActive]);
  useEffect(() => {
    let mounted = true;
    if(messagesOpen||!communityIsActive)return;
    const refreshUnread = () => listMyConversations().then(rows => {
      if (mounted) setUnreadCount((rows as MessageSummary[]).reduce((total, item) => total + Number(item.unread_count || 0), 0));
    }).catch(error => console.warn("Supabase conversations unavailable:", error instanceof Error ? error.message : error));
    void refreshUnread();
    const unsubscribe = subscribeMyConversationMessages(() => { void refreshUnread(); });
    return () => { mounted = false; unsubscribe(); };
  }, [messagesOpen,communityIsActive]);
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
  useEffect(() => { onOverlayChange?.(Boolean(story || messagesOpen || composeOpen || storyPickerOpen)); }, [story, messagesOpen, composeOpen, storyPickerOpen, onOverlayChange]);
  useEffect(() => {
    if (!messageTo||!session||messageTo===session.user.id) return;
    let active = true;
    const cachedId=inbox.get(session.user.id)?.find(item=>item.other_user?.id===messageTo)?.id;
    if(cachedId){setInitialMessageRecipient(cachedId);setMessagesOpen(true);return}
    getOrCreateConversation(messageTo).then(conversationId => {
      if (!active) return;
      setInitialMessageRecipient(conversationId);
      setMessagesOpen(true);
    }).catch(reason => {
      if (active) Alert.alert("Message not started", reason instanceof Error ? reason.message : "Please try again.");
    });
    return () => { active = false; };
  }, [messageTo,session?.user.id]);
  const closeStory=()=>setStory(null)
  const refreshStories=()=>listStories().then(rows=>setStories(rows as CommunityStory[])).catch(()=>{})
  const opened=useRef("")
  useEffect(()=>{if(storyId&&opened.current!==storyId){const row=stories.find(s=>s.id===storyId);if(row){opened.current=storyId;setStory(row)}}},[storyId,stories])
  const screenFocused=useIsFocused()
  useEffect(() => {
    if(!screenFocused)return
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (story) { closeStory(); return true; }
      if (messagesOpen) { if(chatBack.current?.())return true; setMessagesOpen(false); setInitialMessageRecipient(null); return true; }
      if (storyPickerOpen) { setStoryPickerOpen(false); return true; }
      if (composeOpen) { setComposeOpen(false); return true; }
      if (searchOpen) { setSearchOpen(false); setSearchText(""); return true; }
      return false;
    });
    return () => subscription.remove();
  }, [screenFocused, story, messagesOpen, composeOpen, storyPickerOpen, searchOpen]);
  const recommended = useMemo(() => forYou(feedRows.filter(x=>visiblePost(x,feedPrefs)), following,Date.now(),feedPrefs), [feedRows, following,feedPrefs]);
  // A page containing only fixtures cannot generate a scroll event.
  useEffect(() => {
    if (communityIsActive && !offline && !followingOnly && !searchText.trim() &&
        !recommended.length && cursor.current > 0) void loadPage()
  }, [communityIsActive, offline, followingOnly, searchText, recommended, loadPage])
  const query = searchText.trim().toLowerCase();
  const matchingPosts = useMemo(()=>{
  const timeline = followingOnly || searchText.trim() ? feedRows.filter(x=>visiblePost(x,feedPrefs)) : recommended;
  const linked = entry.post && !timeline.some(row => row.id === entry.post)
    ? (linkedPost?.id===entry.post?linkedPost:feedRows.find(row => row.id === entry.post)) : null;
  const posts = (linked ? [linked, ...timeline] : timeline).filter(p=>!excluded.has(p.author_id)).map(post => ({
    id: String(post.id),
    authorId: String(post.author_id || post.user_id || ""),
    name: post.full_name || post.username || "Brelap member",
    handle: post.username ? "@" + post.username : "@community-member",
    authorImage: post.avatar_url || "",
    verified: Boolean(post.is_verified),
    editedAt:post.edited_at,createdAt: post.created_at,
    text: post.body || "",
    image: typeof post.media_urls?.[0]==="string"?post.media_urls[0]:"",
    images: Array.isArray(post.media_urls) && post.media_urls.length ? [...new Set<string>(post.media_urls.filter((uri:unknown)=>typeof uri==="string"&&uri))] : post.image_url ? [post.image_url] : [],
    likes: String(post.like_count ?? 0),
    comments: String(post.comment_count ?? 0),
    reposts: String(post.repost_count ?? 0),
    views: post.view_count ?? post.views_count ?? post.views,
    liked: Boolean(post.liked_by_me),
    reposted: Boolean(post.reposted_by_me),
    saved: Boolean(post.saved_by_me),
    initialComments: [] as string[],
  }));
  return (entry.post?[...posts].sort((a,b)=>Number(b.id===entry.post)-Number(a.id===entry.post)):posts).filter(post=>!followingOnly || following?.has(post.authorId)).filter(post => !query || [post.name, post.handle, post.text].some(value => String(value).toLowerCase().includes(query)));
  },[entry.post,linkedPost,feedRows,followingOnly,following,query,feedPrefs,recommended,excluded]);
  const visiblePosts=useMemo(()=>matchingPosts.slice(0,renderLimit),[matchingPosts,renderLimit]);
  const videoIds = useMemo(()=>new Set<string>(visiblePosts
    .filter(post => post.images?.some((uri: string) => isVideoMedia(uri)) || isVideoMedia(post.image))
    .map(post => post.id)),[visiblePosts]);
  const layoutIds = JSON.stringify(visiblePosts.map(post => post.id));
  useEffect(() => {
    const ids = new Set(JSON.parse(layoutIds));
    for (const id of postLayouts.current.keys()) {
      if (!ids.has(id)) postLayouts.current.delete(id);
    }
    if (!mediaViewer) checkVisiblePostViews();
  }, [layoutIds, mediaViewer,communityIsActive]);
  const openPostMedia = (postId: string, mediaIndex: number, uri: string) => {
    if (!uri) return;
    recordPostViewOnce(postId);
    setActiveFeedPostId(postId);
    setMediaViewer({ postId, mediaIndex, uri, isVideo: isVideoMedia(uri) });
  };
  return <View style={feedStyles.root}>
    <ScrollView ref={feedList} showsVerticalScrollIndicator={false} contentContainerStyle={feedStyles.content} onLayout={event => { feedViewportHeight.current = event.nativeEvent.layout.height; checkVisiblePostViews(); }} onScroll={handleCommunityScroll} scrollEventThrottle={16}>
      <View style={feedStyles.head}><Text style={feedStyles.title}>Feed</Text><View style={feedStyles.icons}><View style={{width:40}}>{!searchOpen&&<Motion.View entering={FadeIn.duration(280)} exiting={FadeOut.duration(200)}><IconButton name="search-outline" onPress={() => setSearchOpen(true)} /></Motion.View>}</View><Pressable onPress={() => { setInitialMessageRecipient(null); setMessagesOpen(true); }} style={feedStyles.messageButton} accessibilityRole="button" accessibilityLabel={unreadCount ? `${unreadCount} unread messages` : "Messages"}><Ionicons name="chatbubble-ellipses-outline" size={22} color={colors.ink} />{unreadCount > 0 && <View style={feedStyles.messageDot}><Text style={feedStyles.messageDotText}>{unreadCount > 99 ? "99+" : unreadCount}</Text></View>}</Pressable></View></View>
      {searchOpen && <Motion.View entering={FadeInDown.duration(310)} exiting={FadeOutUp.duration(240)} style={feedStyles.communitySearchRow}><Ionicons name="search-outline" size={18} color={colors.muted} /><TextInput autoFocus value={searchText} onChangeText={setSearchText} placeholder="Search posts and people" placeholderTextColor={colors.muted} returnKeyType="search" style={feedStyles.communitySearchInput} /><Pressable onPress={() => { setSearchText(""); setSearchOpen(false); }} hitSlop={8} accessibilityLabel="Close search"><Ionicons name="close-circle" size={19} color={colors.muted} /></Pressable></Motion.View>}
      <View style={feedStyles.tabs}><Animated.View style={{position:"absolute",bottom:0,left:10,height:3,width:68,backgroundColor:colors.blue,borderRadius:2,transform:[{translateX:feedProgress.interpolate({inputRange:[0,1],outputRange:[0,94]})},{scaleX:feedProgress.interpolate({inputRange:[0,.5,1],outputRange:[1,1.6,1]})}]}}/>{["For You","Following"].map((label,i)=><Pressable key={label} style={{width:88,alignItems:"center"}} accessibilityRole="tab" accessibilityState={{selected:followingOnly===Boolean(i)}} onPress={()=>{Animated.spring(feedProgress,{toValue:i,damping:20,stiffness:175,useNativeDriver:true}).start();setFollowingOnly(Boolean(i))}} hitSlop={8}><Text style={[feedStyles.tab,followingOnly===Boolean(i)&&feedStyles.active]}>{label}</Text></Pressable>)}</View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={feedStyles.stories}>
        <Pressable onPress={()=>setStoryPickerOpen(true)} style={({ pressed }) => [feedStyles.storyTile, feedStyles.createStory, pressed && feedStyles.pressed]}><View style={feedStyles.createStoryTop}><View style={feedStyles.createAvatar}><Ionicons name="image-outline" size={27} color={colors.muted} /></View><View style={feedStyles.plus}><Ionicons name="add" size={21} color="#fff" /></View></View><Text style={feedStyles.createText}>Create story</Text></Pressable>
        <ContentBoundary label="live rooms"><LiveRooms/></ContentBoundary>
        {storyTiles.map(tile => <ContentBoundary label="this story" key={tile.author_id || tile.id}><StoryTile story={tile} onPress={() => setStory(tile)} /></ContentBoundary>)}
      </ScrollView>
      {initialFeed && !feedRows.length && <ContentSkeleton kind="cards" count={2}/>}
      {!initialFeed && followingOnly && !visiblePosts.length && <Text style={{padding:22,color:colors.muted}}>{following?"No matching posts from people you follow.":"Loading…"}</Text>}
      {visiblePosts.map((post, index) => {
        return <Fragment key={post.id}><ContentBoundary label="this post"><PostCard onRemove={()=>setFeedRows(rows=>rows.filter(r=>r.id!==post.id))} onEdit={body=>setFeedRows(rows=>rows.map(r=>r.id===post.id?{...r,body,edited_at:new Date().toISOString()}:r))} gutter={18} key={post.id} postId={post.id} authorId={post.authorId} authorImage={post.authorImage} commenterAvatar={commenterAvatar} verified={post.verified} createdAt={post.createdAt} editedAt={post.editedAt} initialLiked={post.liked} initialReposted={post.reposted} initialSaved={post.saved} likes={post.likes} comments={post.comments} reposts={post.reposts} views={post.views} delay={Math.min(index, 5) * 80} name={post.name} handle={post.handle} text={post.text} image={post.image} images={post.images} initialComments={post.initialComments}
          onMediaOpen={mediaIndex => openPostMedia(post.id, mediaIndex, post.images?.[mediaIndex] || post.image || "")}
          onPostLayout={(postId, y, cardHeight) => { postLayouts.current.set(postId, { y, height: cardHeight }); checkVisiblePostViews(); }}
          mediaPlaybackActive={playFeed && communityIsActive && activeFeedPostId === post.id && !messagesOpen && !composeOpen && !storyPickerOpen}
          pausePreviewPlayback={Boolean(story || mediaViewer || messagesOpen || composeOpen || storyPickerOpen)}
           /></ContentBoundary>
           {index===Math.min(1,visiblePosts.length-1)&&!query&&!followingOnly&&<><Reels posts={visiblePosts} open={(id,index,uri)=>{recordPostViewOnce(id,"reels");openPostMedia(id,index,uri)}} active={communityIsActive&&!story&&!mediaViewer&&!messagesOpen&&!composeOpen}/><MarketHighlights/><Suggestions/></>}
           </Fragment>;
      })}
      {offline?<Pressable onPress={()=>reload(n=>n+1)} style={{alignItems:"center",padding:22}}><Scene name="offline" width={146}/><Text style={{fontSize:18,fontWeight:"800"}}>Can’t refresh the feed</Text><Text style={{marginVertical:10}}>Check your connection for more posts.</Text><Text style={{color:colors.blue,fontWeight:"700"}}>Try again</Text></Pressable>:!visiblePosts.length&&!query&&!followingOnly&&<Suggestions/>}
      {!!query&&!followingOnly&&visiblePosts.length === 0 && <Text style={feedStyles.noSearchResults}>No posts or people match “{searchText.trim()}”.</Text>}
    </ScrollView>
    {!story && !messagesOpen && <Animated.View pointerEvents={motion.visible ? "auto" : "none"} style={[feedStyles.fabMotion, { bottom: Math.max(insets.bottom, 14) + 76, ...motion.style }]}><Pressable onPress={() => setComposeOpen(true)} style={({ pressed }) => [feedStyles.fab, pressed && feedStyles.fabPressed]} accessibilityRole="button" accessibilityLabel="Create a community post"><Ionicons name="add" size={32} color="#fff" /></Pressable></Animated.View>}
    {mediaViewer && communityIsActive && <MediaPager posts={visiblePosts} start={mediaViewer} close={()=>setMediaViewer(null)} commenterAvatar={commenterAvatar} onSeen={id=>recordPostViewOnce(id,"reels")}/>}
    {story&&<StoryViewer watched={rememberStory} items={storyGroups.flat()} start={story.id} close={closeStory} refresh={refreshStories} onReply={id=>{setInitialMessageRecipient(id);setMessagesOpen(true)}}/>}
    {messagesOpen && <MessagesPage stories={storyTiles} seeStory={x=>setStory(x)} addStory={()=>setStoryPickerOpen(true)} groupCount={groupCount} backRef={chatBack} onClose={() => { setMessagesOpen(false); setInitialMessageRecipient(null); }} onOpenProfile={id => router.push({ pathname: "/profile/[id]", params: { id } } as never)} onUnreadCountChange={setUnreadCount} initialSelected={initialMessageRecipient} />}
    {storyPickerOpen&&<ContentBoundary label="story editor" close={()=>setStoryPickerOpen(false)}><CreateStory close={()=>setStoryPickerOpen(false)} refresh={refreshStories}/></ContentBoundary>}
    {composeOpen&&<Publish close={()=>setComposeOpen(false)} refresh={()=>{setFollowingOnly(false);feedProgress.setValue(0);setSearchText("");feedList.current?.scrollTo({y:0,animated:true});void loadPage(true);listStories().then(rows=>setStories(rows as CommunityStory[])).catch(()=>{})}}/>}
  </View>;
}

export function ProfileMenuPage() {
  return <ProfilePage onScroll={() => {}} />;
}

function ProfilePage({ onScroll }: PageProps) {
  const router = useRouter();
  const { session } = useAuth();
  const [profile, setProfile] = useState<any>(()=>read("ownRow")||null);
  const [approvedRoles, setApprovedRoles] = useState<Array<"vendor" | "repairer">>(()=>read<Array<"vendor"|"repairer">>("menu-roles")||[]);
  const [roleCheckLoaded, setRoleCheckLoaded] = useState(false);
  const [error, setError] = useState("");
  const profileRoutes = ["/profile/orders", "/watched","/offers","/recent-products","/profile/learning", "/profile/saved", "/profile/payments", "/profile/help"];
  const items = ["Orders","Watched items","Bids & offers","Recently viewed", "My learning", "Saved posts", "Payment methods", "Help & support"];
  const icons = ["bag-outline","heart","hammer","time", "play-circle-outline", "bookmark-outline", "card-outline", "help-circle-outline"];
  useFocusEffect(useCallback(() => {
    let active = true;
    if (!session) {
      setProfile(null);
      setApprovedRoles([]);
      setRoleCheckLoaded(true);
      setError("");
      return () => { active = false; };
    }
    const saved=read<any>("ownRow");
    if(saved?.id===session.user.id)setProfile(saved);
    const roles=read<Array<"vendor"|"repairer">>("menu-roles");
    if(roles)setApprovedRoles(roles);
    setRoleCheckLoaded(!!roles);
    setError("");
    void getCurrentProfile().then(row=>{if(active&&row)setProfile(row)}).catch(()=>{});
    Promise.all([listMyVendorApplications(), getMyRepairerProfile().catch(()=>undefined)])
      .then(([applications, repairerProfile]) => {
        if (!active) return;

        const approved = (status: unknown) => String(status || "").toLowerCase() === "approved";
        const applicationRows = applications as any[];
        const vendorApplication = applicationRows.find(row => row.application_type === "vendor");
        const repairerApplication = applicationRows.find(row => row.application_type === "repairer");
        const repairerApproved = Boolean(repairerProfile?.is_approved || repairerProfile?.approved ||
          approved(repairerProfile?.approval_status || repairerProfile?.application_status || repairerProfile?.status) ||
          approved(repairerApplication?.status || repairerApplication?.application_status || repairerApplication?.review_status));
        const vendorApproved = approved(vendorApplication?.status || vendorApplication?.application_status || vendorApplication?.review_status);
        const roles=[...(vendorApproved ? ["vendor" as const] : []), ...(repairerApproved || (repairerProfile===undefined&&read<string[]>("menu-roles")?.includes("repairer")) ? ["repairer" as const] : [])]
        setApprovedRoles(roles);saveSnapshot("menu-roles",roles,session.user.id);
        setRoleCheckLoaded(true);
      })
      .catch(reason => {
        if (active) {
          if(!roles)setError("Could not refresh your profile.");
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
  function shortcut(i:number,layout:"tile"|"feature"|"compact"|"row"){
    const feature=layout==="feature",tile=layout==="tile";
    const label=i===8?"Delivery address":i===0?"My orders":items[i];
    const color=feature?"white":colors.ink;
    return <Pressable key={i} accessibilityRole="button" onPress={()=>router.push((i===8?"/profile/address":profileRoutes[i]) as never)}
      style={[profileStyles.shortcut,tile&&{flex:1,flexDirection:"column",minHeight:86,justifyContent:"center",paddingHorizontal:4},
        feature&&{flex:1,flexDirection:"column",alignItems:"flex-start",justifyContent:"space-between",backgroundColor:colors.blue,padding:16}]}>
      <Ionicons name={(i===8?"location":icons[i]) as keyof typeof Ionicons.glyphMap} size={feature?33:tile?23:19} color={feature?"white":colors.blue}/>
      <Text style={{fontFamily:"JakartaSemi",fontSize:feature?17:layout==="row"?14:12,color,textAlign:tile?"center":"left",flexShrink:1}}>{label}</Text>
      {layout==="row"&&<Ionicons style={{marginLeft:"auto"}} name="chevron-forward" size={16} color={colors.muted}/>}
    </Pressable>
  }
  return <ScrollView contentContainerStyle={profileStyles.content} onScroll={onScroll} scrollEventThrottle={16}>
    <View style={profileStyles.head}><IconButton name="chevron-back" onPress={() => router.back()} /><Text style={profileStyles.title}>Profile</Text><View style={{width:40}}/></View>
    <Pressable accessibilityRole="button" onPress={()=>router.push("/profile/me" as never)} style={{flexDirection:"row",alignItems:"center",gap:14,paddingVertical:14}}>
      {profile?.avatar_url ? <Image source={{uri:profile.avatar_url}} style={{width:58,height:58,borderRadius:29}}/>:<View style={{width:58,height:58,borderRadius:29,alignItems:"center",justifyContent:"center",backgroundColor:colors.soft}}><Ionicons name="person" size={25}/></View>}
      <Text style={{flex:1,fontFamily:"JakartaSemi",fontSize:15,color:colors.ink}}>View profile</Text><Ionicons name="chevron-forward" size={18}/>
    </Pressable>
    {approvedRoles.length>0?<Pressable accessibilityRole="button" onPress={()=>router.push(("/dashboard?vendor="+(approvedRoles.includes("vendor")?"1":"0")) as never)} style={{marginBottom:12,overflow:"hidden",borderRadius:18,backgroundColor:colors.blue}}>
      <ImageBackground source={require("../assets/workshop.webp")} style={{height:100}}><View style={{flex:1,flexDirection:"row",alignItems:"center",backgroundColor:"#001d5288",paddingHorizontal:20}}>
        <Text style={{color:"white",fontSize:18,fontFamily:"JakartaBold",flex:1}}>Dashboard</Text><Ionicons name="arrow-forward-circle" size={30} color="white"/>
      </View></ImageBackground>
    </Pressable>:<Pressable style={profileStyles.item} onPress={()=>router.push("/membership" as never)}><Text style={profileStyles.itemText}>Get Verified</Text></Pressable>}
    {!!error && <Text accessibilityRole="alert" style={profileStyles.error}>{error}</Text>}
    {roleCheckLoaded && approvedRoles.length === 0 && <Pressable onPress={() => router.push("/profile/join" as never)} style={profileStyles.join}><View style={profileStyles.joinIcon}><Ionicons name="construct" size={21} color="#fff" /></View><View style={{ flex: 1 }}><Text style={profileStyles.joinTitle}>Join as a repairer or vendor</Text><Text style={profileStyles.joinSub}>Get jobs, sell products and publish courses.</Text></View></Pressable>}

    {approvedRoles.includes("repairer")&&<Pressable style={profileStyles.item} onPress={()=>router.push("/repairer/dashboard" as never)}><View style={profileStyles.itemIcon}><Ionicons name="construct" size={19}/></View><Text style={profileStyles.itemText}>Workshop and reviews</Text></Pressable>}
    <View style={{gap:10,paddingVertical:12}}>
      <View style={{flexDirection:"row",gap:8}}>{[0,1,5].map(i=>shortcut(i,"tile"))}</View>
      <View style={{flexDirection:"row",gap:10}}>
        {shortcut(8,"feature")}
        <View style={{flex:1.45,gap:8}}>{[6,2,4].map(i=>shortcut(i,"compact"))}</View>
      </View>
      {[3,7].map(i=>shortcut(i,"row"))}
      <Pressable accessibilityRole="button" onPress={()=>router.push("/profile/settings" as never)} style={profileStyles.shortcut}>
        <Ionicons name="settings-outline" size={20} color={colors.blue}/><Text style={{flex:1,fontFamily:"JakartaSemi"}}>Settings</Text><Ionicons name="chevron-forward" size={16} color={colors.muted}/>
      </Pressable>
    </View>
  </ScrollView>;
}

function InboxMenu({groups,newChat}:{groups:()=>void;newChat:()=>void}){
 const router=useRouter()
 return <ScrollView contentContainerStyle={{padding:20,gap:8}}>{[[InboxProfile,"View profile",()=>router.push("/profile/me")],[MessageCircle,"New conversation",newChat],[UsersRound,"Groups and invitations",groups],[InboxShield,"Blocked accounts",()=>router.push("/profile/controls?page=Blocked%20users" as never)],[InboxSettings,"Settings and privacy",()=>router.push("/profile/settings")]].map(([Icon,title,press]:any)=><Pressable key={title} onPress={press} style={{flexDirection:"row",gap:14,alignItems:"center",paddingVertical:17}}><Icon size={23} color={colors.ink}/><Text style={{fontFamily:"JakartaSemi",fontSize:16,flex:1}}>{title}</Text><Ionicons name="chevron-forward" color={colors.muted} size={16}/></Pressable>)}</ScrollView>
}
function MorePage({onScroll}:PageProps){return <Studio onScroll={onScroll}/>}

const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: colors.card }, root: { flex: 1 }, viewport: { flex: 1, overflow: "hidden" }, track: { flexDirection: "row", height: "100%" }, page: { flexShrink: 0, height: "100%" } });
const homeStyles = StyleSheet.create({ content: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 118 }, top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" }, eyebrow: { fontSize: 13, color: colors.muted }, greeting: { fontSize: 24, fontWeight: "800", letterSpacing: -0.7, color: colors.ink, marginTop: 3 }, search: { height: 50, borderRadius: 17, backgroundColor: colors.soft, flexDirection: "row", alignItems: "center", paddingHorizontal: 15, gap: 10, marginTop: 18 }, searchText: { fontSize: 13, color: colors.muted }, chips: { marginTop: 18 }, hero: { height: 250, borderRadius: radius.xl, overflow: "hidden", marginTop: 20 }, heroImage: { width: "100%", height: "100%" }, overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,.35)" }, heroCopy: { position: "absolute", left: 20, right: 20, bottom: 20 }, heroKicker: { fontSize: 10, fontWeight: "800", letterSpacing: 1.2, color: "#fff", opacity: 0.85 }, heroTitle: { fontSize: 27, lineHeight: 31, fontWeight: "800", letterSpacing: -0.8, color: "#fff", marginTop: 7, maxWidth: 300 }, heroButton: { alignSelf: "flex-start", marginTop: 14, paddingHorizontal: 15, paddingVertical: 10, borderRadius: 16, backgroundColor: colors.blue, flexDirection: "row", gap: 8, alignItems: "center" }, heroButtonText: { color: "#fff", fontSize: 13, fontWeight: "700" }, actionsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 26 }, quick: { width: "48%", minHeight: 76, borderRadius: 18, backgroundColor: colors.soft, padding: 12, flexDirection: "row", alignItems: "center", gap: 11 }, quickIcon: { width: 40, height: 40, borderRadius: 14, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" }, quickText: { fontSize: 13, fontWeight: "700", color: colors.ink, flex: 1 }, popularSection: { marginTop: 24 }, listRow: { gap: 12, paddingBottom: 4 }, listCard: { width: 174, padding: 10, borderRadius: 17, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card }, listImage: { width: "100%", height: 100, borderRadius: 12 }, listImageEmpty: { backgroundColor: colors.soft, alignItems: "center", justifyContent: "center" }, listName: { color: colors.ink, fontSize: 13, fontWeight: "800", marginTop: 8 }, listMeta: { color: colors.muted, fontSize: 11, marginTop: 4 }, productRow: { flexDirection: "row", flexWrap:"wrap", justifyContent:"space-between",rowGap:16 }, product: { width:"48%" }, productImage: { height: 145, width: "100%", borderRadius: radius.lg }, productName: { fontSize: 14, fontWeight: "600", marginTop: 9, color: colors.ink }, productPrice: { fontSize: 13, color: colors.muted, marginTop: 3 }, pressed: { opacity: 0.82, transform: [{ scale: 0.985 }] } });
const homeTileStyles = StyleSheet.create({
  hero: { marginTop: 14 },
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
const repairStyles = StyleSheet.create({ content: { padding: 18, paddingBottom: 118 }, carousel: { marginTop: 20 }, slide: { height: 178, borderRadius: 22, overflow: "hidden", marginRight: 12 }, slideImage: { width: "100%", height: "100%" }, slideShade: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,.34)" }, slideCopy: { position: "absolute", left: 16, right: 16, bottom: 15 }, slideTitle: { color: "#fff", fontSize: 19, fontWeight: "800" }, slideText: { color: "rgba(255,255,255,.86)", fontSize: 12, lineHeight: 17, marginTop: 4 }, slideDots: { flexDirection: "row", justifyContent: "center", gap: 5, marginTop: 10 }, slideDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.line }, slideDotActive: { width: 17, backgroundColor: colors.ink }, head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, title: { fontSize: 18, fontWeight: "800" }, step: { fontSize: 12, color: colors.accent, fontWeight: "800", marginTop: 28 }, h1: { fontSize: 29, fontWeight: "800", letterSpacing: -0.8, marginTop: 6 }, sub: { fontSize: 14, lineHeight: 21, color: colors.muted, marginTop: 7 }, device: { marginTop: 22, padding: 16, borderRadius: 18, backgroundColor: colors.soft, flexDirection: "row", alignItems: "center", gap: 12 }, deviceTitle: { fontWeight: "800", fontSize: 15 }, deviceSub: { fontSize: 12, color: colors.muted, marginTop: 3 }, grid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 18 }, issue: { width: "48%", minHeight: 116, borderWidth: 1, borderColor: colors.line, borderRadius: 18, overflow: "hidden", backgroundColor: colors.card }, issueImage: { width: "100%", height: 82 }, issueEmoji: { position: "absolute", top: 56, right: 10, fontSize: 23 }, issueBody: { padding: 14, flex: 1, justifyContent: "space-between" }, issueIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: colors.blue, alignItems: "center", justifyContent: "center" }, issueText: { fontSize: 14, fontFamily:"JakartaBold" }, cta: { height: 54, borderRadius: 18, backgroundColor: colors.ink, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 9, marginTop: 22 }, ctaText: { color: "#fff", fontSize: 15, fontWeight: "800" } });
const communityStyles = StyleSheet.create({ content: { paddingHorizontal: 18, paddingBottom: 118 }, head: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingTop: 8 }, title: { fontSize: 25, fontWeight: "800", letterSpacing: -0.6 }, icons: { flexDirection: "row", gap: 8 }, tabs: { flexDirection: "row", gap: 28, borderBottomWidth: 1, borderBottomColor: colors.line, marginTop: 18 }, tab: { paddingBottom: 12, fontSize: 14, fontWeight: "700", color: colors.muted }, active: { color: colors.ink }, compose: { height: 64, flexDirection: "row", alignItems: "center", gap: 10, borderBottomWidth: 1, borderBottomColor: colors.line }, avatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.soft, alignItems: "center", justifyContent: "center" }, placeholder: { flex: 1, color: colors.muted, fontSize: 14 } });
const profileStyles = StyleSheet.create({
  shortcut:{flexDirection:"row",alignItems:"center",gap:9,borderRadius:17,padding:12,minHeight:48,backgroundColor:"#f1f5fc"}, content: { padding: 18, paddingBottom: 38 }, head: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" }, title: { fontSize: 21, fontWeight: "800" }, profile: { alignItems: "center", paddingTop: 24, paddingBottom: 8 }, avatarPressable: { width: 96, height: 96, borderRadius: 48, overflow: "hidden", backgroundColor: colors.soft }, avatar: { width: 96, height: 96, borderRadius: 48 }, avatarFallback: { backgroundColor: colors.soft, alignItems: "center", justifyContent: "center" }, viewProfile: { minHeight: 46, alignSelf: "center", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginBottom: 18 }, viewProfileText: { color: colors.ink, fontSize: 15, fontWeight: "700" }, error: { color: "#D74747", fontSize: 11, marginBottom: 10, textAlign: "center" }, repairerLink: { minHeight: 46, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 4 }, repairerLinkText: { color: colors.ink, fontSize: 14, fontWeight: "700" }, join: { padding: 15, borderRadius: 18, backgroundColor: colors.ink, flexDirection: "row", alignItems: "center", gap: 11, marginBottom: 10 }, joinIcon: { width: 40, height: 40, borderRadius: 14, backgroundColor: colors.blue, alignItems: "center", justifyContent: "center" }, joinTitle: { color:"#fff", fontSize: 14, fontWeight: "800" }, joinSub: { fontSize: 12, color: "#ddd", marginTop: 3 }, item: { height: 62, flexDirection: "row", alignItems: "center", gap: 12, borderBottomWidth: 1, borderBottomColor: colors.line }, itemIcon: { width: 38, height: 38, borderRadius: 13, backgroundColor: colors.soft, alignItems: "center", justifyContent: "center" }, itemText: { flex: 1, fontSize: 14, fontWeight: "700", color: colors.ink }, vendorQuickActions: { flexDirection: "row", gap: 8, marginTop: 4, marginBottom: 12 }, vendorQuickAction: { flex: 1, minHeight: 76, borderRadius: 16, backgroundColor: colors.soft, alignItems: "center", justifyContent: "center", gap: 7 }, vendorQuickActionIcon: { width: 32, height: 32, borderRadius: 11, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" }, vendorQuickActionText: { color: colors.ink, fontSize: 11, fontWeight: "700" } });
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
  tabs: { paddingLeft:0,flexDirection: "row", gap: 6, borderBottomWidth: 1, borderBottomColor: colors.line, marginTop: 15 },
  tab: { paddingBottom: 12, fontSize: 14, fontWeight: "700", color: colors.muted },
  active: { color: colors.ink },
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
  textStoryBackground: { backgroundColor: "#26334a", alignItems: "center", justifyContent: "center", paddingHorizontal: 30 },
  textStoryCopy: { color: "#fff", fontSize: 27, fontWeight: "800", lineHeight: 36, textAlign: "center" },
  pressed: { opacity: 0.82 },
  messageOverlay: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: colors.card, zIndex: 8, paddingHorizontal: 18, paddingTop: 8 },
  messageKeyboard: { flex: 1 },
  messageHeader: { height: 60, flexDirection: "row", alignItems: "center", gap: 10, borderBottomWidth: 1, borderBottomColor: colors.line },
  messageTitleWrap: { flex: 1,minWidth:0,justifyContent:"center" },
  messageTitle: { color: colors.ink, fontSize: 22, fontFamily:"JakartaBold" },
  messageSubtitle: { color: colors.green, fontSize: 11, marginTop: 2 },
  newMessageButton: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.soft, alignItems: "center", justifyContent: "center" },
  messageList: { paddingTop: 7, paddingBottom: 24 },
  messageRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 15, borderBottomWidth: 1, borderBottomColor: colors.line },
  messageAvatar: { width: 50, height: 50, borderRadius: 25 },
  avatarFallback: { backgroundColor: colors.soft, alignItems: "center", justifyContent: "center" },
  messageCopy: { flex: 1 },
  messageName: { color: colors.ink, fontSize: 15, fontFamily:"JakartaBold" },
  messagePreview: {fontFamily:"Jakarta",color: colors.muted, fontSize: 13, marginTop: 5 },
  newMessageHint: { color: colors.muted, fontSize: 13, paddingVertical: 14 },
  recipientSearch: { height: 46, borderRadius: 15, backgroundColor: colors.soft, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, marginBottom: 8 },
  emptyMessages: { color: colors.muted, textAlign: "center", paddingVertical: 24, fontSize: 13, lineHeight: 19 },
  messageError: { color: colors.accent, fontSize: 12, paddingVertical: 6 },
  messageMeta: { alignItems: "flex-end", gap: 6 },
  messageTime: { color: colors.muted, fontSize: 11 },
  unread: { minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, backgroundColor: colors.blue, alignItems: "center", justifyContent: "center" },
  unreadText: { color: "#fff", fontSize: 10, fontWeight: "800" },
  chatBody: { flex: 1,marginHorizontal:-18 },
  chatIntro: { alignItems: "center", paddingTop: 35, paddingBottom: 20 },
  chatAvatar: { width: 66, height: 66, borderRadius: 33 },
  chatName: { color: colors.ink, fontSize: 17, fontWeight: "800", marginTop: 10 },
  chatIntroText: { color: colors.muted, fontSize: 12, marginTop: 5 },
  sentMessages: { flex: 1,paddingHorizontal:9 },
  upright: { transform: [{scaleY:-1}] },
  chatMessages: { flexGrow: 1, gap: 8, paddingTop: 12 },
  sentBubble: { alignSelf: "flex-end", maxWidth: "82%", backgroundColor: colors.blue, borderRadius: 11, borderBottomRightRadius: 4, paddingHorizontal: 9, paddingVertical: 5 },
  receivedBubble: { alignSelf: "flex-start", backgroundColor: "white", borderBottomRightRadius: 18, borderBottomLeftRadius: 5 },
  storyReplyMessage: { minWidth: 170, borderTopLeftRadius: 10 },
  storyReplyMessageHeader: { flexDirection: "row", alignItems: "center", gap: 5, marginBottom: 6, paddingBottom: 5, borderBottomWidth: 1, borderBottomColor: "rgba(255,255,255,.28)" },
  storyReplyMessageLabel: { flex: 1, color: "#fff", fontSize: 10, fontWeight: "800" },
  sentText: { color: "#fff", fontSize: 15, flexShrink:1 },
  receivedText: { color: colors.ink },
  receivedTime: { color: colors.muted, textAlign: "left" },
  chatComposer: { paddingHorizontal:12,backgroundColor:"white",flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.line },
  messageInput: { flex: 1, height: 42, borderRadius: 21, backgroundColor: colors.soft, paddingHorizontal: 15, color: colors.ink, fontSize: 14 },
});

const StableHomePage = memo(HomePage);

const StableRepairPage = memo(RepairPage);

const StableCommunityPage = memo(CommunityPage);

const StableMorePage = memo(MorePage);
