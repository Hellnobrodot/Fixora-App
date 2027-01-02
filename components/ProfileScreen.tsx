import {ContentSkeleton} from "./ContentSkeleton";
import {TrustBadge} from "./TrustBadge";
import {rememberStory,useStoryRings} from "../data/storyRings";
import LottieView from "lottie-react-native"
import {CourseCard} from "./Academy";
import {useComposeMotion} from "./useComposeMotion"
import {WatchButton} from "./Watching"
import {Offers} from "./Offers"
import { ProfilePhotoPreview } from "./ProfilePhotoPreview";
import {Image} from "./DeviceImage"
import {Dialog as Alert} from "./Dialogs"
import {useCachedRows} from "../data/screenCache"
import {storedStories} from "../data/fixoraRepository"
import {profiles as profileCache} from "../data/chat"
import {identitySource} from "./identity"
import {LiveRooms} from "./LiveRooms"
import {CreateStory} from "./CreateStory"
import {StoryViewer} from "./StoryViewer"
import {recordPostView} from "../data/fixoraRepository"
import {Publish} from "./Publish"
import {Composer} from "./Composer"
import * as Picker from "expo-image-picker"
import {getPublicMediaUrl,uploadMediaFromUri} from "../data/fixoraRepository"
import {storyMedia} from "../data/storyMedia"
import {supabase} from "../supabase"
import {Ink} from "./Swipe"
import {Scene} from "./Scene"
import {MediaPager,type Selection} from "./MediaPager";
import { visibleVideo } from "./playback";
import { isVideoMedia } from "./MediaPreview";
import { useIsFocused } from "@react-navigation/native";
import { FilledIcon as Ionicons } from "./FilledIcon";
import { useLocalSearchParams,useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable } from "./TouchFeedback";
import { useWindowDimensions,  Share, Animated,  ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors } from "../constants/theme";
import { PostCard } from "./PostCard";
import { hasPostSnapshot, addProfilePost, getProfile, getProfilePosts, loadProfileFromSupabase, ProfilePost, subscribeProfile, subscribeProfilePosts } from "../data/profileStore";
import { useAuth } from "../data/AuthContext";
import { cachedCounts, getMyProfileStats, getMyRepairerProfile, getPublicProfile, getRepairerProfile, listMyProducts, listMyTutorials, listProfileProducts, listProfileTutorials, listStories, setUserFollow } from "../data/fixoraRepository";

const tabs = [
  { label: "Posts", icon: "list-outline" },
  { label: "Shop", icon: "storefront-outline" },
  { label: "Services", icon: "construct-outline" },
  { label: "Class", icon: "school-outline" },
] as const;
type Tab = typeof tabs[number]["label"];
export default function ProfileScreen({profileId}:{profileId?:string}){
  const uid=useAuth().session?.user.id;
  return <ProfileBody key={(uid||"guest")+":"+(profileId||"")} profileId={profileId}/>;
}
function ProfileBody({ profileId }: { profileId?: string }) {
  const router = useRouter();
  const focused = useIsFocused();
  const { session } = useAuth();
  const [photo,viewPhoto]=useState("");
  const x=useRef(new Animated.Value(0)).current,outer=useRef<ScrollView>(null); const pager=useRef<ScrollView>(null)
  const {width}=useWindowDimensions()
  const [heights,setHeights]=useState<Record<number,number>>({})
  const [tab, setTab] = useState<Tab>("Posts");
  const [visited,visit]=useState(() => new Set<Tab>(["Posts"]));
  const [postLimit,extend]=useState(6);
  function prepare(label:Tab){
    visit(old=>old.has(label)?old:new Set([...old,label]));
  }
  const pageIndex=tabs.findIndex(t=>t.label===tab)
  useEffect(()=>{pager.current?.scrollTo({x:width*pageIndex,animated:false})},[width])
  const [profile, setProfile] = useState(getProfile());
  const cacheKey=(session?.user.id||"guest")+":"+profileId;
  const [publicData, setPublicData] = useState<any>(()=>profileCache.get(cacheKey)||null);
  const followRequest = useRef(false);
  const [composing, setComposing] = useState(false);
  const {compose}=useLocalSearchParams<{compose?:string}>()
  useEffect(()=>{if(compose==="1"&&!profileId&&session){setComposing(true);router.setParams({compose:"0"})}},[compose,profileId,session?.user.id])
  const viewed=useRef(new Set<string>())
  useEffect(()=>{viewed.current.clear()},[session?.user.id])
  const record=(id:string)=>{if(!session||!focused||tab!=="Posts"||viewed.current.has(id))return;viewed.current.add(id);void recordPostView(id,"profile").catch(()=>viewed.current.delete(id))}

  const [posts, setPosts] = useState<ProfilePost[]>(getProfilePosts());
  const [stats, setStats] = useState<{followers?:number;following?:number}>(()=>cachedCounts()??{});
  const [addingStory,addStory]=useState(false)
  const [watching,watch]=useState(false),[storiesVersion,bumpStories]=useState(0)
  const watchedStory=useStoryRings();
  const [activeStories, setActiveStories] = useState<any[]>(()=>storedStories(profileId||session?.user.id).reverse());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const motion=useComposeMotion();const profileScrollY = useRef(0);
  const profileViewportHeight = useRef(0);
  const profileContentY = useRef(0);
  const postsSectionY = useRef(0);
  const postLayouts = useRef(new Map<string, { y: number; height: number }>());
  const [activePostId, setActivePostId] = useState<string | null>(null);

  const updateActivePost = () => {
    if (!profileViewportHeight.current) return;
    const top = profileScrollY.current - profileContentY.current - postsSectionY.current;
    const visible=new Set<string>()
    setActivePostId(visibleVideo(postLayouts.current, videoIds, top, profileViewportHeight.current,id=>{visible.add(id);record(id)}));
    viewed.current=visible
  };

  const [boundary,bound]=useState<string>("");const [retryBlock,checkBlock]=useState(0);const targetProfileId = String(publicData?.profile?.id || profileId || session?.user.id || "");
  const isSelf = targetProfileId===session?.user.id || !profileId || profileId === session?.user.id || Boolean(publicData?.isSelf);
  useEffect(() => { if (!isSelf) return; return subscribeProfile(() => setProfile({ ...getProfile() })); }, [isSelf]);
  useEffect(() => { if (!isSelf) return; return subscribeProfilePosts(() => setPosts([...getProfilePosts()])); }, [isSelf]);
  useEffect(() => {
    if(!focused)return;
    let mounted = true;
    setPublicData((old:any)=>profileCache.get(cacheKey)||null);
    setLoading(true); setError("");
    if (!profileId || profileId === session?.user.id) {
      const local=cachedCounts(); if(local)setStats(local);
      if (!session) { setLoading(false); return () => { mounted = false; }; }
      Promise.all([
        loadProfileFromSupabase().catch(reason => { if (mounted && !getProfile().name) setError("Could not load profile."); }),
        getMyProfileStats().then(value => { if (mounted) setStats(value); }).catch(reason => { if (mounted && !cachedCounts()) setError("Could not refresh follower counts."); }),
      ]).finally(() => { if (mounted) setLoading(false); });
    } else {
      // Keep the block check authoritative and independent of the posts query.
      const boundaries=session ? Promise.resolve(supabase.rpc("fixora_boundaries")) : null;
      const cached=profileCache.get(cacheKey);
      function allow(result:any,id:string){
        if(!mounted)return false;
        if(!result)return true;
        if(result.error||!Array.isArray(result.data)){bound("error");return false}
        const found=result.data.filter((x:any)=>x.blocked_id===id);
        bound(found.some((x:any)=>x.mine)?"mine":found.length?"other":"ok");
        return !found.length;
      }
      if(boundaries && cached?.profile?.id===profileId)
        void boundaries.then(result=>allow(result,profileId)).catch(()=>{if(mounted)bound("error")});
      Promise.all([getPublicProfile(profileId),boundaries]).then(async ([value,result]) => {
        if(value&&!allow(result,value.profile.id))return;
        if (!mounted) return;
        if (!value) { setPublicData(null);bound("error");setError("This Brelap profile is unavailable."); return; }
        if (value.isSelf) {
          await loadProfileFromSupabase().catch(reason => { if (mounted && !getProfile().name) setError("Could not load profile."); });
          if (!mounted) return;
          setProfile({ ...getProfile() }); setPosts([...getProfilePosts()]);
          const ownStats = await getMyProfileStats().catch(() => null);
          if (mounted && ownStats) setStats(ownStats);
        }
        if(profileCache.size>30)profileCache.clear();
        profileCache.set(cacheKey,value);
        setPublicData(value);
        if(!value.isSelf)setStats({followers:value.followers,following:value.following});
      }).catch(reason => { if (mounted) setError(reason instanceof Error ? reason.message : "Could not load this profile."); })
        .finally(() => { if (mounted) setLoading(false); });
    }
    return () => { mounted = false; };
  }, [profileId, session?.user.id,focused,retryBlock]);
  useEffect(() => {
    let active = true;
    if (!focused) return;
    if (!targetProfileId) { setActiveStories([]); return () => { active = false; }; }
    listStories(targetProfileId).then(rows => {
      if (active) setActiveStories((rows as any[]).filter(item => String(item.author_id) === targetProfileId).reverse());
    }).catch(() => { if(active)setActiveStories(storedStories(targetProfileId).reverse()); });
    return () => { active = false; };
  }, [targetProfileId,focused,storiesVersion]);

  const openConnections = (type: "followers" | "following") => {
    if (!targetProfileId || (isSelf && !session?.user.id)) { router.push("/sign-in" as never); return; }
    router.push({ pathname: "/profile/[id]/connections", params: { id: targetProfileId, type } } as never);
  };
  const toggleFollow = async () => {
    if (!targetProfileId || !publicData || followRequest.current) return;
    if (!session?.user.id) { router.push("/sign-in" as never); return; }
    const wasFollowing = Boolean(publicData.isFollowing);
    const wasFollowerCount = Number(publicData.followers ?? stats.followers ?? 0);
    const shouldFollow = !wasFollowing;
    const nextFollowerCount = Math.max(0, wasFollowerCount + (shouldFollow ? 1 : -1));
    followRequest.current = true;
    setPublicData((current: any) => current ? { ...current, isFollowing: shouldFollow, followers: nextFollowerCount } : current);
    setStats(current => ({ ...current, followers: nextFollowerCount }));
    try {
      await setUserFollow(targetProfileId, shouldFollow);
    } catch (reason) {
      setPublicData((current: any) => current ? { ...current, isFollowing: wasFollowing, followers: wasFollowerCount } : current);
      setStats(current => ({ ...current, followers: wasFollowerCount }));
      Alert.alert("Follow not updated", reason instanceof Error ? reason.message : "Please try again.");
    } finally {
      followRequest.current = false;
    }
  };
  const openMessage = () => {
    if (!targetProfileId || isSelf) return;
    if (!session?.user.id) { router.push("/sign-in" as never); return; }
    router.push({ pathname: "/chat", params: { messageTo: targetProfileId } } as never);
  };

  const displayProfile = !isSelf && publicData?.profile ? {
    name: publicData.profile.full_name || publicData.profile.username || "Brelap member",
    handle: publicData.profile.username ? "@" + publicData.profile.username : "",
    bio: publicData.profile.bio || "", company: publicData.profile.company || "",
    location: publicData.profile.location || "", website: publicData.profile.website || "",
    joined: publicData.profile.created_at ? "Joined " + new Date(publicData.profile.created_at).toLocaleDateString() : "",
    avatarUrl: publicData.profile.avatar_url || "",
    coverImageUrl: publicData.profile.cover_image || publicData.profile.cover_image_url || "",
    dateOfBirth: "",
    verified: Boolean(publicData.profile.is_verified),
  } : profile;
  const visibleStats = !isSelf && publicData ? { followers: publicData.followers || 0, following: publicData.following || 0 } : stats;
  const visiblePosts: ProfilePost[] = !isSelf && publicData ? (publicData.posts || []).map((post: any) => ({
    id: String(post.id), authorId: String(post.author_id || targetProfileId),
    name: post.full_name || displayProfile.name, handle: post.username ? "@" + post.username : displayProfile.handle,
    text: post.body || "", image: post.media_urls?.[0] || "", images: Array.isArray(post.media_urls) ? post.media_urls.filter(Boolean) : [], editedAt:post.edited_at,createdAt: post.created_at || "",
    likes: Number(post.like_count || 0), comments: Number(post.comment_count || 0), reposts: Number(post.repost_count || 0),
    likedByMe: Boolean(post.liked_by_me), repostedByMe: Boolean(post.reposted_by_me), savedByMe: Boolean(post.saved_by_me),
  })) : isSelf ? posts : [];

  const videoIds = new Set<string>(visiblePosts
    .filter(post => post.images?.some((uri: string) => isVideoMedia(uri)) || isVideoMedia(post.image))
    .map(post => post.id));
  const layoutIds = JSON.stringify(visiblePosts.map(post => post.id));
  useEffect(() => {
    const ids = new Set(JSON.parse(layoutIds));
    for (const id of postLayouts.current.keys()) {
      if (!ids.has(id)) postLayouts.current.delete(id);
    }
    updateActivePost();
  }, [layoutIds, tab]);
  if(!isSelf&&session&&boundary!=="ok")return <SafeAreaView style={[s.safe,{padding:24}]}><Pressable onPress={()=>router.back()}><Ionicons name="chevron-back" size={24}/></Pressable><View style={{flex:1,alignItems:"center",justifyContent:"center",gap:14}}>
{boundary==="mine"||boundary==="other"?<><LottieView autoPlay loop source={require("../assets/characters/Oops.json")} style={{width:160,height:160}}/>{!!displayProfile.avatarUrl&&<Image source={{uri:displayProfile.avatarUrl}} style={{width:60,height:60,borderRadius:30}}/>}<Text style={{fontWeight:"700",fontSize:18}}>{displayProfile.name}</Text><Text>{boundary==="mine"?"You blocked this user":"This user is unavailable"}</Text>{boundary==="mine"&&<Pressable style={{padding:14,borderRadius:24,backgroundColor:colors.blue}} onPress={async()=>{const {error}=await supabase.from("member_blocks").delete().eq("blocked_id",targetProfileId);if(error)return Alert.alert("Could not unblock");checkBlock(x=>x+1)}}><Text style={{color:"white",fontWeight:"700"}}>Unblock</Text></Pressable>}</>:boundary==="error"||error?<Pressable onPress={()=>checkBlock(x=>x+1)}><Text>Profile unavailable · Retry</Text></Pressable>:<ContentSkeleton kind="profile" count={1}/>}</View></SafeAreaView>
  if(isSelf && !loading && error && !profile.name && !profile.handle && !posts.length)return <SafeAreaView style={[s.safe,{padding:20}]} edges={["top"]}>
    <Pressable onPress={()=>router.back()} accessibilityLabel="Back"><Ionicons name="chevron-back" size={24}/></Pressable>
    <Pressable style={{paddingVertical:30}} onPress={()=>checkBlock(n=>n+1)}><Text style={s.sectionCopy}>Profile unavailable on this device. Tap to retry.</Text></Pressable>
  </SafeAreaView>;
  if (isSelf && loading && !profile.name && !profile.handle && !posts.length) return <SafeAreaView style={s.safe} edges={["top"]}><ContentSkeleton kind="profile" count={1}/><ContentSkeleton kind="cards" count={2}/></SafeAreaView>;
  if (!isSelf && loading && !publicData) return <SafeAreaView style={s.safe} edges={["top"]}><ContentSkeleton kind="profile" count={1}/></SafeAreaView>;
  if (!isSelf && error && !publicData) return <SafeAreaView style={s.safe} edges={["top"]}><Text style={s.error}>{error}</Text></SafeAreaView>;

  const shareProfile = () => {
    if(!targetProfileId)return;
    const url="fixora-standalone://profile/"+encodeURIComponent(targetProfileId)
    Share.share({message:[displayProfile.name,displayProfile.handle,url].filter(Boolean).join("\n")}).catch(()=>Alert.alert("Could not share profile"))
  }
  return <SafeAreaView style={s.safe} edges={["top"]}>
    <ScrollView ref={outer} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets showsVerticalScrollIndicator={false} contentContainerStyle={s.content} onLayout={event => { profileViewportHeight.current = event.nativeEvent.layout.height; updateActivePost(); }} onScroll={event => { motion.follow(event.nativeEvent);profileScrollY.current = event.nativeEvent.contentOffset.y;
      if(tab==="Posts" && postLimit<visiblePosts.length && profileScrollY.current+profileViewportHeight.current+650>event.nativeEvent.contentSize.height)
        extend(postLimit+6);
      updateActivePost(); }} scrollEventThrottle={16}>
      <View style={s.header}>
        <Pressable onPress={() => router.back()} hitSlop={10}><Ionicons name="chevron-back" size={27} color={colors.ink} /></Pressable>
        <Text style={s.headerTitle}>Profile</Text>
        <View style={s.headerActions}><Pressable accessibilityLabel="Share profile" onPress={shareProfile} hitSlop={10}><Ionicons name="share-outline" size={22} color={colors.ink} /></Pressable>{!isSelf&&session&&<Pressable accessibilityLabel="Report member" onPress={()=>router.push({pathname:"/profile/controls",params:{page:"Report a problem",targetType:"profile",targetId:targetProfileId}})}><Ionicons name="flag" size={20} color={colors.ink}/></Pressable>}{!isSelf&&session&&<Pressable accessibilityLabel="Block member" onPress={()=>Alert.alert("Block member?","This removes follows and stops direct messages.",[{text:"Cancel"},{text:"Block",style:"destructive",onPress:async()=>{const {error}=await supabase.from("member_blocks").insert({blocked_id:targetProfileId});if(error&&error.code!=="23505")Alert.alert("Block failed",error.message);else router.back()}}])}><Ionicons name="person-remove" size={21} color={colors.ink}/></Pressable>}{isSelf&&<Pressable accessibilityLabel="Profile settings" onPress={()=>router.push("/profile/settings")} hitSlop={8}><Ionicons name="settings" size={22} color={colors.ink} /></Pressable>}</View>
      </View>
      <Animated.View onLayout={event => { profileContentY.current = event.nativeEvent.layout.y; updateActivePost(); }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="View cover photo"
          disabled={!displayProfile.coverImageUrl}
          onPress={() => viewPhoto(displayProfile.coverImageUrl)}
          style={s.cover}
        >
          {!!displayProfile.coverImageUrl && (
            <Image source={identitySource(displayProfile.coverImageUrl)} style={s.coverImage} />
          )}
        </Pressable>
        <View style={s.identityBlock}>
           <Pressable onPress={() => { if(activeStories[0]) Alert.alert(displayProfile.name,"",[{text:"View story",onPress:()=>watch(true)},{text:"View profile photo",onPress:()=>viewPhoto(displayProfile.avatarUrl)},{text:"Cancel",style:"cancel"}]);else viewPhoto(displayProfile.avatarUrl); }} accessibilityRole="button" onLongPress={()=>viewPhoto(displayProfile.avatarUrl)} accessibilityLabel={activeStories.length ? "View active story" : "Profile photo"} style={[s.avatarWrap, activeStories.length > 0 && s.avatarStoryRing,activeStories.length>0&&activeStories.every(watchedStory)&&{borderColor:"#afb2b6"}]}>{displayProfile.avatarUrl ? <Image source={identitySource(displayProfile.avatarUrl)} style={s.avatar} /> : <View style={[s.avatar, s.avatarPlaceholder]}><Ionicons name="person" size={35} color={colors.muted} /></View>}{!isSelf&&displayProfile.verified && <View style={s.avatarBadge}><Ionicons name="checkmark" size={12} color="#fff" /></View>}</Pressable>
          {isSelf&&session&&<Pressable accessibilityRole="button" accessibilityLabel="Add to your story" hitSlop={6} onPress={()=>addStory(true)} style={[s.avatarBadge,{left:75,top:12,width:29,height:29,borderRadius:15}]}><Ionicons name="add" color="white" size={21}/></Pressable>}
          <View style={s.nameRow}><Text style={s.name}>{displayProfile.name}</Text>{displayProfile.verified ? <TrustBadge id={targetProfileId}/> : isSelf ? <Pressable onPress={() => router.push("/profile/join" as never)} style={s.getVerified}><Ionicons name="checkmark-circle" size={15} color={colors.blue} /><Text style={s.getVerifiedText}>Get verified</Text></Pressable> : null}</View>
          {!!displayProfile.handle.trim() && <Text style={s.handle}>{displayProfile.handle}</Text>}
          {!!displayProfile.bio.trim() && <Text style={s.bio}>{displayProfile.bio}</Text>}
          <InfoRow icon="briefcase-outline" text={displayProfile.company} />
          {(!!displayProfile.location.trim() || !!displayProfile.website.trim()) && <View style={s.infoLine}><InfoRow icon="location-outline" text={displayProfile.location} /><InfoRow icon="link-outline" text={displayProfile.website} linked /></View>}
          {!!displayProfile.joined && <InfoRow icon="calendar-outline" text={displayProfile.joined} />}
          <View style={s.following}><Pressable onPress={() => openConnections("following")} style={s.connectionStat} accessibilityRole="button" accessibilityLabel={(visibleStats.following ?? "—") + " following"}><Text style={s.followNumber}>{visibleStats.following ?? "—"}</Text><Text style={s.followLabel}> Following</Text></Pressable><Pressable onPress={() => openConnections("followers")} style={s.connectionStat} accessibilityRole="button" accessibilityLabel={(visibleStats.followers ?? "—") + " followers"}><Text style={s.followNumber}>{visibleStats.followers ?? "—"}</Text><Text style={s.followLabel}> Followers</Text></Pressable></View>
          <View style={s.actions}>{isSelf ? <><Pressable onPress={shareProfile} style={s.secondaryButton}><Text style={s.secondaryText}>Share</Text></Pressable><Pressable onPress={() => router.push("/profile/edit" as never)} style={s.secondaryButton}><Text style={s.secondaryText}>Edit profile</Text></Pressable></> : <><Pressable onPress={openMessage} style={s.secondaryButton}><Text style={s.secondaryText}>Message</Text></Pressable><Pressable onPress={() => void toggleFollow()} style={[s.secondaryButton, s.publicFollow]}><Text style={[s.secondaryText, s.publicFollowText]}>{publicData?.isFollowing ? "Following" : "Follow"}</Text></Pressable></>}</View>
        </View>
        {loading && !displayProfile.name && <ContentSkeleton kind="profile" count={1}/>}
        {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
        {!session && isSelf && <Pressable onPress={() => router.push("/sign-in" as never)} style={s.signIn}><Text style={s.signInText}>Sign in to load your profile</Text></Pressable>}
{targetProfileId&&<LiveRooms profile={targetProfileId}/>}
        <View style={s.tabBar}><Ink x={x} width={width} count={tabs.length}/>{tabs.map((item,i)=><ProfileTab x={x} i={i} width={width} key={item.label} item={item} active={tab===item.label} onPress={()=>{prepare(item.label);pager.current?.scrollTo({x:i*width,animated:true})}}/>)}</View>
        <Animated.ScrollView keyboardShouldPersistTaps="handled" ref={pager} horizontal pagingEnabled directionalLockEnabled showsHorizontalScrollIndicator={false}
        style={{height:x.interpolate({inputRange:tabs.map((_,i)=>i*width),outputRange:tabs.map((_,i)=>Math.max(310,heights[i]||0)),extrapolate:"clamp"}),flexGrow:0}} contentContainerStyle={{alignItems:"flex-start"}}
        onLayout={e=>{postsSectionY.current=e.nativeEvent.layout.y;updateActivePost()}}
        onScroll={e=>{x.setValue(e.nativeEvent.contentOffset.x);const next=tabs[Math.round(e.nativeEvent.contentOffset.x/width)]?.label;if(next&&next!==tab){prepare(next);setTab(next)}}} scrollEventThrottle={16}>
        {tabs.map(({label},i)=><View key={label} style={{width}} onLayout={e=>{const h=Math.ceil(e.nativeEvent.layout.height);setHeights(old=>old[i]===h?old:{...old,[i]:h})}}>
        {!visited.has(label)?<View style={{height:310}}/>:label==="Posts"&&!visiblePosts.length&&loading?<ContentSkeleton kind="cards" count={2}/>:label==="Posts"&&!visiblePosts.length&&isSelf&&!hasPostSnapshot()?<Text style={s.sectionCopy}>Connect to load posts on this device.</Text>:label==="Posts"?<Posts limit={postLimit} seen={record} posts={visiblePosts} profile={displayProfile} currentUserId={targetProfileId} canCompose={isSelf} activePostId={focused&&!addingStory&&!watching&&!composing&&tab==="Posts" ? activePostId : null} onSectionLayout={()=>{}} onPostLayout={(postId, y, height) => { postLayouts.current.set(postId, { y, height }); updateActivePost(); }} onCompose={() => setComposing(true)} />:label==="Shop"?<ShopTab profileId={isSelf?undefined:targetProfileId}/>:label==="Services"?<ServicesTab profileId={isSelf?undefined:targetProfileId}/>:<ClassesTab profileId={isSelf?undefined:targetProfileId}/>}
        </View>)}</Animated.ScrollView>
      </Animated.View>
    </ScrollView>
    {!!photo && <ProfilePhotoPreview uri={photo} close={() => viewPhoto("")} />}
    {addingStory&&<CreateStory close={()=>addStory(false)} refresh={()=>bumpStories(n=>n+1)}/>}
    {watching&&focused&&activeStories[0]&&<StoryViewer watched={rememberStory} profile items={activeStories} start={activeStories[0].id} close={()=>watch(false)} refresh={()=>bumpStories(n=>n+1)}/>}
    {isSelf&&composing&&<Publish close={()=>setComposing(false)} refresh={()=>{bumpStories(n=>n+1);loadProfileFromSupabase().catch(()=>Alert.alert("Reopen profile to refresh"));getMyProfileStats().then(setStats).catch(()=>{});outer.current?.scrollTo({y:postsSectionY.current+profileContentY.current-46,animated:true})}}/>}
    {isSelf&&session&&tab==="Posts"&&!composing&&<Animated.View pointerEvents={motion.visible?"auto":"none"} style={[{position:"absolute",right:18,bottom:32},motion.style]}><Pressable onPress={()=>setComposing(true)} accessibilityLabel="Create a profile post" accessibilityRole="button" style={({pressed})=>({width:58,height:58,borderRadius:29,alignItems:"center",justifyContent:"center",backgroundColor:colors.blue,elevation:5,transform:[{scale:pressed?.94:1}]})}><Ionicons name="add" size={32} color="white"/></Pressable></Animated.View>}
  </SafeAreaView>;
}

function ProfileTab({ x,width,i,item, active, onPress }: { x:Animated.Value;width:number;i:number;item: typeof tabs[number]; active: boolean; onPress: () => void }) {
 const fade=x.interpolate({inputRange:[(i-1)*width,i*width,(i+1)*width],outputRange:[0,1,0],extrapolate:"clamp"})
 return <Pressable accessibilityRole="tab" accessibilityLabel={item.label} accessibilityState={{selected:active}} onPress={onPress} style={s.tab}>
 <View><Ionicons name={item.icon} size={20} color={colors.muted}/><Animated.View style={{position:"absolute",opacity:fade}}><Ionicons name={item.icon} size={20} color={colors.blue}/></Animated.View></View>
 <Animated.View style={{overflow:"hidden",width:Animated.multiply(fade,Math.max(30,width/tabs.length-31)),opacity:fade}}><Text numberOfLines={1} adjustsFontSizeToFit style={[s.tabText,{width:Math.max(30,width/tabs.length-31)}]}>{item.label}</Text></Animated.View>
 </Pressable>
}
function InfoRow({ icon, text, linked }: { icon: keyof typeof Ionicons.glyphMap; text: string; linked?: boolean }) { if (!text?.trim()) return null; return <View style={s.infoRow}><Ionicons name={icon} size={16} color={colors.muted} /><Text style={[s.infoText, linked && s.linkText]}>{text}</Text></View>; }
function Posts({ limit,seen,posts, profile, currentUserId, canCompose, activePostId, onSectionLayout, onPostLayout, onCompose, }: { limit:number; seen:(id:string)=>void; posts: ProfilePost[]; profile: ReturnType<typeof getProfile>; currentUserId: string; canCompose: boolean; activePostId: string | null; onSectionLayout: (y: number) => void; onPostLayout: (postId: string, y: number, height: number) => void; onCompose: () => void; }) {
  const [viewer,setViewer]=useState<Selection|null>(null);
  const focused=useIsFocused();
  useEffect(()=>{if(!focused)setViewer(null)},[focused]);
  return <View onLayout={event => onSectionLayout(event.nativeEvent.layout.y)} style={s.section}>
    {posts.length === 0 && <View style={s.empty}><Scene name="posts"/><Text style={s.emptyTitle}>No posts yet</Text><Text style={s.emptyCopy}>Your repairs, products, and lessons will appear here.</Text></View>}
    {viewer && focused && <MediaPager onSeen={seen} posts={posts} start={viewer} avatar={profile.avatarUrl} close={()=>setViewer(null)}/>}
    {posts.slice(0,limit).map((post, index) => <PostCard onRemove={()=>{if(canCompose)void loadProfileFromSupabase().catch(()=>{});onPostLayout(post.id,0,0)}} onEdit={()=>{if(canCompose)void loadProfileFromSupabase().catch(()=>{})}} gutter={17} onMediaOpen={mediaIndex=>{seen(post.id);setViewer({postId:post.id,mediaIndex,isVideo:isVideoMedia(post.images?.[mediaIndex]||post.image)})}} pausePreviewPlayback={!!viewer} key={post.id} authorPressDisabled postId={post.id} authorId={post.authorId || currentUserId} authorImage={profile.avatarUrl} commenterAvatar={profile.avatarUrl} verified={profile.verified} createdAt={post.createdAt} editedAt={post.editedAt} name={post.name || profile.name || "Brelap member"} handle={post.handle || profile.handle} text={post.text} image={post.image} images={post.images} mediaPlaybackActive={activePostId === post.id} onPostLayout={onPostLayout} likes={String(post.likes ?? 0)} comments={String(post.comments ?? 0)} reposts={String(post.reposts ?? 0)} initialLiked={Boolean(post.likedByMe)} initialReposted={Boolean(post.repostedByMe)} initialSaved={Boolean(post.savedByMe)} delay={Math.min(index, 5) * 80} />)}
  </View>;
}
function ShopTab({ profileId }: { profileId?: string }) { const router=useRouter();
  const [rows,setRows,cached]=useCachedRows<any>("shop:"+(profileId||"undefined"));
  const [loading, setLoading] = useState(!cached);
  const [error, setError] = useState("");
  useEffect(() => { let mounted = true; (profileId ? listProfileProducts(profileId) : listMyProducts()).then(data => { if (mounted) setRows(data as any[]); }).catch(e => { if (mounted) setError(e instanceof Error ? e.message : "Could not load products."); }).finally(() => { if (mounted) setLoading(false); }); return () => { mounted = false; }; }, [profileId]);
  return <View style={s.section}>{!profileId&&<Pressable onPress={()=>router.push("/vendor-shop" as never)}><Text style={{fontSize:16,color:colors.blue,fontWeight:"700",paddingVertical:14}}>Manage my shop</Text></Pressable>}<SectionHead title="Shop" copy="Products from this profile." />{loading && !cached && <ContentSkeleton count={2}/>}{!!error && <Text style={s.error}>{error}</Text>}{!loading && !error && !rows.length && <><Scene name="shop"/><Text style={s.emptyCopy}>No products listed.</Text></>}<View style={s.shopGrid}>{rows.map(item => <Pressable onPress={()=>router.push(("/product/"+item.id) as never)} key={item.id} style={s.product}>{item.image_urls?.[0] ? <Image source={{ uri: item.image_urls[0] }} style={s.productImage} /> : <View style={[s.productImage, {alignItems:"center", justifyContent:"center"}]}><Ionicons name="storefront-outline" size={32} color={colors.muted}/></View>}<View style={s.productBody}>
    <Text style={s.productTitle} numberOfLines={2}>{item.name}</Text>
    <Text style={[s.productMeta,{flexGrow:1}]}>{item.stock_quantity > 0 ? item.stock_quantity+" in stock" : "Out of stock"}</Text>
    <Text style={s.price}>{item.currency} {item.price}</Text><WatchButton product={item.id} owner={item.seller_id}/>
  </View></Pressable>)}</View></View>;
}
function ServicesTab({ profileId }: { profileId?: string }) {
  const [services,writeServices,cached]=useCachedRows<any>("services:"+profileId); const row=services[0],setRow=(data:any)=>writeServices([data]);
  const [loading, setLoading] = useState(!cached);
  const [error, setError] = useState("");
  useEffect(() => { let mounted = true; (profileId ? getRepairerProfile(profileId) : getMyRepairerProfile()).then(data => { if (mounted) setRow(data); }).catch(e => { if (mounted) setError(e instanceof Error ? e.message : "Could not load services."); }).finally(() => { if (mounted) setLoading(false); }); return () => { mounted = false; }; }, [profileId]);
  const items = (row?.services || []).map((title: string) => ({ title, meta: row.service_area || "", icon: "construct-outline" as const }));
  const router = useRouter();
  return <><View style={s.section}>
    {!profileId && <Pressable onPress={()=>router.push("/services-manage" as never)}>
      <Text style={{fontSize:16,color:colors.blue,fontWeight:"700",paddingVertical:14}}>Manage my services</Text>
    </Pressable>}
    <Offers owner={profileId}/>
  </View>{loading && !cached && <ContentSkeleton count={2}/>}{!!error && <Text style={s.error}>{error}</Text>}{!!items.length && <ListTab title="Repair specialties" copy={row.description || "Services on this repairer profile."} items={items} />}</>;
}
function ClassesTab({ profileId }: { profileId?: string }) {
  const [rows,setRows,cached]=useCachedRows<any>("classes:"+profileId);
  const [loading, setLoading] = useState(!cached);
  const [error, setError] = useState("");
  useEffect(() => { let mounted = true; (profileId ? listProfileTutorials(profileId) : listMyTutorials()).then(data => { if (mounted) setRows(data as any[]); }).catch(e => { if (mounted) setError(e instanceof Error ? e.message : "Could not load courses."); }).finally(() => { if (mounted) setLoading(false); }); return () => { mounted = false; }; }, [profileId]);
  const router=useRouter()
 return <View style={s.section}><SectionHead title="Courses and classes" copy="Learn at your own pace or join a scheduled class."/>
 {!profileId&&<Pressable style={s.listItem} onPress={()=>router.push("/learn")}><Text style={s.productTitle}>Open Brelap Academy</Text></Pressable>}
 {loading && !cached && <ContentSkeleton count={2}/>}{!!error&&<Text style={s.error}>{error}</Text>}
 {!loading&&!rows.length&&<Text style={s.sectionCopy}>No courses published yet.</Text>}
 <View style={{flexDirection:"row",flexWrap:"wrap",justifyContent:"space-between",rowGap:8}}>{rows.map(x=><CourseCard key={x.id} item={x}/>)}</View></View>
}
function ListTab({ title, copy, items }: { title: string; copy: string; items: Array<{ title: string; meta: string; icon: keyof typeof Ionicons.glyphMap }> }) { return <View style={s.section}><SectionHead title={title} copy={copy} />{items.map(item => <Pressable key={item.title} style={s.listItem}><View style={s.listIcon}><Ionicons name={item.icon} size={21} color={colors.blue} /></View><View style={{ flex: 1 }}><Text style={s.productTitle}>{item.title}</Text><Text style={s.productMeta}>{item.meta}</Text></View></Pressable>)}</View>; }
function SectionHead({ title, copy }: { title: string; copy: string }) { return <View style={s.sectionHead}><View><Text style={s.sectionTitle}>{title}</Text><Text style={s.sectionCopy}>{copy}</Text></View></View>; }

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.card }, content: { paddingBottom: 100 }, header: { height: 50, paddingHorizontal: 18, flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: colors.card }, headerTitle: { color: colors.ink, fontSize: 18, fontWeight: "800" }, headerActions: { flexDirection: "row", gap: 19 }, cover: { height: 106, backgroundColor: "#d4dce1", overflow: "hidden" }, coverImage: { width: "100%", height: "100%", position: "absolute" }, coverOrb: { width: 210, height: 210, borderRadius: 105, backgroundColor: "rgba(255,255,255,.23)", position: "absolute", right: -45, top: -90 }, identityBlock: { paddingHorizontal: 17, paddingBottom: 17, backgroundColor: colors.card }, avatarWrap: { width: 82, height: 82, borderRadius: 41, padding: 4, backgroundColor: colors.card, position: "absolute", top: -41, left: 17 }, avatarStoryRing: { borderWidth: 2, borderColor: colors.blue }, avatar: { width: "100%", height: "100%", borderRadius: 38 }, avatarPlaceholder: { backgroundColor: colors.soft, alignItems: "center", justifyContent: "center" }, avatarBadge: { position: "absolute", right: -1, bottom: 3, width: 24, height: 24, borderRadius: 12, backgroundColor: colors.blue, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: colors.card }, nameRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6, marginTop: 47 },
  getVerified: { flexDirection: "row", alignItems: "center", gap: 4, borderWidth: 1, borderColor: "#cbd0d3", borderRadius: 18, paddingHorizontal: 8, paddingVertical: 4 },
  getVerifiedText: { color: colors.ink, fontSize: 14, fontWeight: "800" },
  connectionStat: { flexDirection: "row", alignItems: "baseline" }, name: { color: colors.ink, fontSize: 20, fontWeight: "800", letterSpacing: -0.4 }, verified: { width: 18, height: 18, borderRadius: 10, backgroundColor: colors.blue, alignItems: "center", justifyContent: "center" }, handle: { color: colors.muted, fontSize: 13, marginTop: 3 }, bio: { color: colors.ink, fontSize: 14, lineHeight: 20, marginTop: 16, maxWidth: 370 }, infoLine: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 7 }, infoRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 7 }, infoText: { color: colors.muted, fontSize: 14 }, linkText: { color: "#2b9cca" }, following: { flexDirection: "row", gap:18, flexWrap:"wrap", alignItems: "baseline", marginTop: 15 }, followNumber: { color: colors.ink, fontSize: 14, fontWeight: "800" }, followLabel: { color: colors.muted, fontSize: 13 }, actions: { flexDirection: "row", gap: 9, marginTop: 13 }, secondaryButton: { flex: 1, height: 41, borderRadius: 24, borderWidth: 1, borderColor: "#cbd0d3", alignItems: "center", justifyContent: "center" }, secondaryText: { color: colors.ink, fontSize: 15, fontWeight: "800" }, publicFollow: { backgroundColor: colors.ink, borderColor: colors.ink }, publicFollowText: { color: "#fff" }, tabBar: { height: 51, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line, flexDirection: "row", backgroundColor: colors.card }, tab: { flex: 1, flexDirection:"row", alignItems: "center", justifyContent: "center", gap: 5, borderBottomWidth: 3, borderBottomColor: "transparent" }, tabActive: { borderBottomColor: "transparent" }, tabText: { flexShrink:1, color: colors.ink, fontSize: 14, fontFamily:"JakartaBold" }, section: { paddingHorizontal: 17, marginTop: 10 }, compose: { minHeight: 50, paddingHorizontal: 11, backgroundColor: colors.soft, flexDirection: "row", alignItems: "center", gap: 9 }, composeAvatar: { width: 30, height: 30, borderRadius: 17 }, composeText: { flex: 1, color: colors.muted, fontSize: 14 }, composer: { padding: 12, borderBottomWidth: 1, borderColor: colors.line }, postInput: { minHeight: 74, color: colors.ink, fontSize: 14, textAlignVertical: "top" }, editorActions: { flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: 15, marginTop: 10 }, cancel: { color: colors.muted, fontSize: 13, fontWeight: "700" }, publish: { paddingHorizontal: 15, paddingVertical: 9, backgroundColor: colors.ink, borderRadius: 17 }, publishText: { color: "#fff", fontSize: 14, fontWeight: "800" }, empty: { alignItems: "center", paddingVertical: 38, borderBottomWidth: 1, borderColor: colors.line }, emptyTitle: { color: colors.ink, fontSize: 17, fontWeight: "800", marginTop: 11 }, emptyCopy: { color: colors.muted, fontSize: 13, marginTop: 5, textAlign: "center" }, post: { paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: colors.line }, postHead: { flexDirection: "row", alignItems: "center", gap: 9 }, postAvatar: { width: 34, height: 34, borderRadius: 19 }, postName: { color: colors.ink, fontSize: 13, fontWeight: "800" }, postMeta: { color: colors.muted, fontSize: 13, marginTop: 3 }, postText: { color: colors.ink, fontSize: 14, lineHeight: 20, marginTop: 10 }, postActions: { flexDirection: "row", justifyContent: "space-between", marginTop: 14, paddingRight: 16 }, sectionHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }, sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: "800" }, sectionCopy: { color: colors.muted, fontSize: 14, marginTop: 3 }, shopGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 14 },
  product: { width: "48.5%", borderRadius: 18, overflow: "hidden", backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line },
  productImage: { width: "100%", aspectRatio: 1.15, backgroundColor: colors.soft },
  productBody: { paddingHorizontal: 11, paddingBottom: 13, flexGrow: 1 }, productTitle: { color: colors.ink, fontSize: 13, fontWeight: "800", marginTop: 8 }, productMeta: { color: colors.muted, fontSize: 13, marginTop: 4 }, price: { color: colors.ink, fontSize: 14, fontWeight: "800", marginTop: 5 }, listItem: { minHeight: 58, flexDirection: "row", alignItems: "center", gap: 11, borderBottomWidth: 1, borderBottomColor: colors.line }, listIcon: { width: 38, height: 38, borderRadius: 13, backgroundColor: colors.soft, alignItems: "center", justifyContent: "center" }, loading: { color: colors.muted, fontSize: 13, textAlign: "center", paddingVertical: 18 }, error: { color: "#D74747", fontSize: 14, padding: 12 }, signIn: { margin: 18, padding: 14, backgroundColor: colors.blue, borderRadius: 12 }, signInText: { color: "#fff", textAlign: "center", fontWeight: "800" },
});
