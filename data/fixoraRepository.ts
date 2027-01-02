import { messagePreview } from "./alerts";
import {read,save,onAccount,currentAccount} from "./device"
import {batchActivity} from "./batchActivity";
import {sentSound} from "./chatSound";
import {encodeBody,decodeBody,inbox,threads,receipt} from "./chat"
import { isSupabaseConfigured, requireSupabaseConfig, supabase } from "../supabase";

function fail<T>(error: { message: string } | null, data: T | null): T {
  if (error) throw new Error(error.message);
  if (data === null) throw new Error("Supabase returned no data.");
  return data;
}

async function currentUserId(): Promise<string> {
  requireSupabaseConfig();
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  if (!data.session?.user) throw new Error("Sign in is required for this action.");
  return data.session?.user.id;
}

export async function testSupabaseConnection() {
  requireSupabaseConfig();
  const { error } = await supabase.from("products").select("id").limit(1);
  if (error) throw error;
  return true;
}

// Public reads use only tables/view already present in the supplied schema.
export let productCache:any[]=read<any[]>("products")||[];
onAccount(()=>{productCache=read<any[]>("products")||[]})
export function storedStories(profileId?:string){
 const all=read<any[]>("stories")||[]
 const list=profileId?(read<any[]>("stories:"+profileId)||all.filter(v=>v.author_id===profileId)):all
 return list.filter(s=>Date.parse(s.expires_at||"")>Date.now()||(!s.expires_at&&Date.parse(s.created_at)+86400000>Date.now()))
}

let inFlightProducts:Promise<any[]>|undefined
onAccount(()=>{inFlightProducts=undefined})
export function listProducts(category?:string){
  if(category)return fetchProducts(category)
  if(inFlightProducts)return inFlightProducts
  const request=fetchProducts().finally(()=>{if(inFlightProducts===request)inFlightProducts=undefined})
  inFlightProducts=request
  return request
}
async function priority(ids:string[]){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),650)
 try{return (await supabase.rpc("member_priority",{members:ids.slice(0,100)}).abortSignal(controller.signal)).data||{}}catch{return {}}finally{clearTimeout(timer)}
}
// Keep the order within each tier stable, and never move a result across a page.
function prioritize(rows:any[],key:string,weights:Record<string,number>){
 if(!Object.keys(weights).length)return
 for(let i=0;i<rows.length;i+=10){
 const segment=rows.slice(i,i+10)
 rows.splice(i,segment.length,...segment.sort((a,b)=>(weights[b[key]]||0)-(weights[a[key]]||0)))
 }
}
async function fetchProducts(category?: string) {
  const uid=currentAccount()
  requireSupabaseConfig();
  let query = supabase.from("products").select("*").eq("is_active", true).order("created_at", { ascending: false });
  if (category) query = query.eq("category", category);
  const { data, error } = await query;
  const products = fail(error, data) as any[];
  const sellerIds = [...new Set(products.map(product => product.seller_id).filter(Boolean))];
  if (!sellerIds.length) {
    if(!category&&currentAccount()===uid){productCache=products;save("products",products,uid)}
    return products
  }
  // Keep seller filters within URL limits. A missing badge or shop must
  // never suppress a listing returned by the active-products query.
  const sellers = new Map<string, any>(), shops = new Map<string, any>();
  const ranking = priority(sellerIds);
  for(let start=0; start<sellerIds.length; start+=60){
    const ids=sellerIds.slice(start,start+60);
    const [people,stores] = await Promise.allSettled([
      supabase.from("profiles").select("id,username,full_name,avatar_url,is_verified").in("id",ids),
      supabase.from("shop_profiles").select("*").in("user_id",ids),
    ]);
    if(people.status==="fulfilled")for(const row of people.value.data||[])sellers.set(row.id,row);
    if(stores.status==="fulfilled")for(const row of stores.value.data||[])shops.set(row.user_id,row);
  }
  prioritize(products,"seller_id",await ranking)
  const enriched=products.map(product => ({ ...product, seller_profile: sellers.get(product.seller_id) || null, shop_profile: shops.get(product.seller_id) || null }));
  if(!category&&currentAccount()===uid){productCache=enriched;save("products",enriched,uid)}
  return enriched;
}

export async function getProduct(productId: string) {
  requireSupabaseConfig();
  const { data, error } = await supabase.from("products").select("*")
    .eq("id", productId).eq("is_active", true).maybeSingle();
  if (error) throw error;
  if (!data?.seller_id) return data;
  const [{data:seller,error:sellerError},{data:shop,error:shopError}]=await Promise.all([
    supabase.from("profiles").select("id,username,full_name,avatar_url,is_verified").eq("id",data.seller_id).maybeSingle(),
    supabase.from("shop_profiles").select("*").eq("user_id",data.seller_id).maybeSingle()
  ]);
  return { ...data, seller_profile: sellerError ? null : seller, shop_profile: shopError ? null : shop };
}

export async function listPublishedTutorials() {
  requireSupabaseConfig();
  const { data, error } = await supabase.from("tutorials").select("*")
    .eq("is_published", true).order("created_at", { ascending: false });
  return fail(error, data);
}

export async function getTutorial(slugOrId: string) {
  requireSupabaseConfig();
  const { data, error } = await supabase.from("tutorials").select("*")
    .eq("is_published", true).or(`slug.eq.${slugOrId},id.eq.${slugOrId}`).maybeSingle();
  if (error) throw error;
  return data;
}

export async function followingIds() {
  const id = await currentUserId();
  const { data, error } = await supabase.from("follows").select("following_id").eq("follower_id", id);
  if (error) throw error;
  return new Set<string>(data.map(row => String(row.following_id)));
}

async function visibleMembers<T>(rows:T[],field:string):Promise<T[]>{
 const {data:{session}}=await supabase.auth.getSession()
 if(!session)return rows
 const {data,error}=await supabase.rpc("fixora_boundaries")
 if(error)throw error
 const ids=new Set(data.map((row:any)=>row.blocked_id))
 return rows.filter((row:any)=>!ids.has(row[field]))
}
export async function listCommunityFeed(){return (await feedPage(0)).rows}
export async function feedPage(offset:number) {
  requireSupabaseConfig();
  const { data, error } = await supabase.from("posts_feed").select("*")
    .order("created_at", { ascending: false }).order("id",{ascending:false}).range(offset,offset+11);
  return {rows:await visibleMembers(fail(error,data) as any[],"author_id"),more:data?.length===12};
}

export async function listComments(postId: string) {
  requireSupabaseConfig();
  const { data, error } = await supabase.from("comments").select("*")
    .eq("post_id", postId).order("created_at", { ascending: true });
  const comments = fail(error, data) as any[];
  const authorIds = [...new Set(comments.map(comment => comment.author_id).filter(Boolean))];
  if (!authorIds.length) return comments;
  const [weights,{data:profiles,error:profileError}]=await Promise.all([
    priority(authorIds),supabase.from("profiles").select("id,username,full_name,avatar_url").in("id",authorIds)
  ])
  const groups=new Map<string,any[]>()
  for(const c of comments){
    const key=c.parent_comment_id||"root"
    const group=groups.get(key)||[]
    group.push(c)
    groups.set(key,group)
  }
  for(const rows of groups.values()){prioritize(rows,"author_id",weights);rows.reverse()}
  comments.forEach((c,i)=>{comments[i]=groups.get(c.parent_comment_id||"root")!.pop()})
  if (profileError) throw profileError;
  const byId = new Map((profiles || []).map(profile => [profile.id, profile]));
  return comments.map(comment => ({ ...comment, author: byId.get(comment.author_id) ?? null }));
}

export const getPostInteractionState=batchActivity(async ids=>{
  const {data,error}=await supabase.rpc("fixora_post_activity",{post_ids:ids});
  if(error)throw error;
  return data;
});

export async function recordPostView(postId: string,origin:"feed"|"profile"|"reels"="feed") {
  const {error}=await supabase.rpc("fixora_view",{item:postId,source:origin});
  if (error) throw error;

}

export async function getPostCommentCount(postId: string) {
  requireSupabaseConfig();
  const { count, error } = await supabase.from("comments")
    .select("id", { count: "exact", head: true }).eq("post_id", postId);
  if (error) throw error;
  return count || 0;
}

export async function getProfile(userId: string) {
  requireSupabaseConfig();
  const { data, error } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
  if (error) throw error;
  return data;
}

export async function listUserPosts(userId: string) {
  requireSupabaseConfig();
  const { data, error } = await supabase.from("posts_feed").select("*")
    .eq("author_id", userId).order("created_at", { ascending: false }).limit(100);
  return fail(error, data);
}

export async function getPublicProfile(profileIdOrUsername: string) {
  requireSupabaseConfig();
  const value = profileIdOrUsername.trim();
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
  // UUID routes already identify the author. Start all independent reads
  // together. A username link needs just one preliminary ID lookup.
  const profileQuery = supabase.from("profiles").select("*");
  const byName = isUuid ? null : await profileQuery.ilike("username",value.replace(/^@/,"")).maybeSingle();
  if (byName?.error) throw byName.error;
  const id = isUuid ? value : byName?.data?.id;
  if (!id) return null;
  const viewer = supabase.auth.getSession();
  const [identity,postsResult,followersResult,followingResult,auth,follow] = await Promise.all([
    byName ?? profileQuery.eq("id",id).maybeSingle(),
    supabase.from("posts_feed").select("*",{count:"exact"}).eq("author_id",id)
      .order("created_at",{ascending:false}).limit(100),
    supabase.from("follows").select("follower_id",{count:"exact",head:true}).eq("following_id",id),
    supabase.from("follows").select("following_id",{count:"exact",head:true}).eq("follower_id",id),
    viewer,
    viewer.then(({data})=>{
      const user=data.session?.user.id;
      if(!user||user===id)return null;
      return supabase.from("follows").select("follower_id").eq("follower_id",user).eq("following_id",id).maybeSingle();
    }),
  ]);
  if(identity.error)throw identity.error;
  const profile=identity.data;
  if(!profile)return null;
  const relatedError=postsResult.error||followersResult.error||followingResult.error||follow?.error;
  if(relatedError)throw relatedError;
  const viewerId=auth.data.session?.user.id;
  const isFollowing=!!follow?.data;
  return {
    profile,
    posts: postsResult.data || [],
    postCount: postsResult.count || 0,
    followers: followersResult.count || 0,
    following: followingResult.count || 0,
    isFollowing,
    isSelf: viewerId === profile.id,
  };
}

export async function setUserFollow(profileId: string, following: boolean) {
  const follower_id = await currentUserId();
  if (follower_id === profileId) throw new Error("You cannot follow your own profile.");
  if (following) {
    const { error } = await supabase.from("follows").upsert({ follower_id, following_id: profileId });
    if (error) throw error;
  } else {
    const { error } = await supabase.from("follows").delete()
      .eq("follower_id", follower_id).eq("following_id", profileId);
    if (error) throw error;
  }
}

export async function listProfileConnections(profileId: string, type: "followers" | "following") {
  requireSupabaseConfig();
  const relationColumn = type === "followers" ? "following_id" : "follower_id";
  const personColumn = type === "followers" ? "follower_id" : "following_id";
  const { data: follows, error } = await supabase.from("follows")
    .select("follower_id,following_id").eq(relationColumn, profileId).limit(500);
  if (error) throw error;
  const personIds = [...new Set((follows || []).map(row => row[personColumn]).filter(Boolean))];
  if (!personIds.length) return [];
  const [profilesResult, auth] = await Promise.all([
    supabase.from("profiles").select("id,username,full_name,avatar_url,bio,is_verified").in("id", personIds),
    supabase.auth.getSession(),
  ]);
  if (profilesResult.error) throw profilesResult.error;
  const viewerId = auth.data.session?.user?.id;
  let followingIds = new Set<string>();
  if (viewerId) {
    const { data: viewerFollows, error: viewerFollowError } = await supabase.from("follows")
      .select("following_id").eq("follower_id", viewerId).in("following_id", personIds);
    if (viewerFollowError) throw viewerFollowError;
    followingIds = new Set((viewerFollows || []).map(row => row.following_id));
  }
  const profilesById = new Map((profilesResult.data || []).map(profile => [profile.id, profile]));
  return visibleMembers(personIds.flatMap(id => {
    const profile = profilesById.get(id);
    return profile ? [{ ...profile, is_following: followingIds.has(id) }] : [];
  }),"id");
}

const ownListeners=new Set<(row:any)=>void>();
export function onOwnProfile(fn:(row:any)=>void){ownListeners.add(fn)}
export async function getCurrentProfile() {
  const userId = await currentUserId();
  const row=await getProfile(userId);
  if(row&&userId===currentAccount()){
    save("ownRow",row,userId);
    ownListeners.forEach(fn=>fn(row));
  }
  return row;
}

export async function saveProfile(input: {
  username?: string; full_name?: string; avatar_url?: string;
  cover_image?: string; cover_image_url?: string; bio?: string;
  location?: string; website?: string; company?: string;
}) {
  const id = await currentUserId();
  const { data, error } = await supabase.from("profiles").upsert({ id, ...input })
    .select().single();
  return fail(error, data);
}

export async function createPost(body: string, mediaUrls: string[] = [],options:{visibility?:string;comment_scope?:string;created_at?:string}={}) {
  const author_id = await currentUserId();
  const { data, error } = await supabase.from("posts").insert({
    ...options,author_id, body: body.trim(), media_urls: mediaUrls,
  }).select().single();
  return fail(error, data);
}

export async function setPostLike(postId: string, liked: boolean) {
  const user_id = await currentUserId();
  if (liked) {
    const { error } = await supabase.from("post_likes").upsert({ post_id: postId, user_id }, { onConflict: "post_id,user_id", ignoreDuplicates: true });
    if (error) throw error;
  } else {
    const { error } = await supabase.from("post_likes").delete()
      .eq("post_id", postId).eq("user_id", user_id);
    if (error) throw error;
  }
}

export async function setPostRepost(postId: string, reposted: boolean) {
  const user_id = await currentUserId();
  if (reposted) {
    const { error } = await supabase.from("post_reposts").upsert({ post_id: postId, user_id });
    if (error) throw error;
  } else {
    const { error } = await supabase.from("post_reposts").delete()
      .eq("post_id", postId).eq("user_id", user_id);
    if (error) throw error;
  }
}

export async function addComment(postId: string, body: string, parentCommentId?: string) {
  const author_id = await currentUserId();
  const { data, error } = await supabase.from("comments").insert({
    post_id: postId, author_id, body: body.trim(), parent_comment_id: parentCommentId ?? null,
  }).select().single();
  return fail(error, data);
}

export async function toggleSavedPost(postId: string, saved: boolean) {
  const user_id = await currentUserId();
  if (saved) {
    const { error } = await supabase.from("saved_posts").upsert({ post_id: postId, user_id });
    if (error) throw error;
  } else {
    const { error } = await supabase.from("saved_posts").delete()
      .eq("post_id", postId).eq("user_id", user_id);
    if (error) throw error;
  }
}

export async function createRepairRequest(input: {
  repairer_id?: string | null; device_category: string; device_brand: string;
  device_model: string; issue: string; issue_details?: string; address?: string;
}) {
  const customer_id = await currentUserId();
  const { data, error } = await supabase.from("repair_requests").insert({
    customer_id, repairer_id: input.repairer_id ?? null, device_category: input.device_category,
    device_brand: input.device_brand, device_model: input.device_model, issue: input.issue,
    issue_details: input.issue_details ?? null, address: input.address ?? null,
  }).select().single();
  return fail(error, data);
}

export async function listMyRepairRequests() {
  const customer_id = await currentUserId();
  const { data, error } = await supabase.from("repair_requests").select("*")
    .eq("customer_id", customer_id).order("created_at", { ascending: false });
  return fail(error, data);
}

export async function getRepairRequest(id: string) {
  const customer_id = await currentUserId();
  const { data, error } = await supabase.from("repair_requests").select("*")
    .eq("id", id).eq("customer_id", customer_id).maybeSingle();
  if (error) throw error;
  return data;
}

export function subscribeRepairRequest(id: string, onChange: (row: any) => void) {
  requireSupabaseConfig();
  const channel = supabase.channel(`repair-request-${id}`)
    .on("postgres_changes", {
      event: "*",
      schema: "public",
      table: "repair_requests",
      filter: `id=eq.${id}`,
    }, payload => {
      if (payload.new && Object.keys(payload.new).length) onChange(payload.new);
    })
    .subscribe();
  return () => { void supabase.removeChannel(channel); };
}

function isApprovedRepairer(row: any) {
  const status = String(row.approval_status || row.application_status || row.verification_status || row.status || "").toLowerCase();
  return row.is_approved === true || row.approved === true || status === "approved" ||
    row.profile?.is_verified === true;
}

export async function listRepairers() {
  requireSupabaseConfig();
  const { data, error } = await supabase.from("repairer_profiles").select("*")
    .order("average_rating", { ascending: false });
  const repairers = fail(error, data) as any[];
  if (!repairers.length) return [];
  const ids = repairers.map(row => row.user_id);
  const { data: profiles, error: profileError } = await supabase.from("profiles")
    .select("id,username,full_name,avatar_url,location,is_verified")
    .in("id", ids);
  if (profileError) throw profileError;
  const byId = new Map((profiles || []).map(profile => [profile.id, profile]));
  return repairers.map(row => ({ ...row, profile: byId.get(row.user_id) ?? null }))
    .filter(isApprovedRepairer);
}

export async function getRepairerProfile(userId: string) {
  requireSupabaseConfig();
  const { data: profile, error: profileError } = await supabase.from("profiles")
    .select("id,username,full_name,avatar_url,location,is_verified")
    .eq("id", userId).maybeSingle();
  if (profileError) throw profileError;
  if (!profile) return null;
  const { data: repairer, error } = await supabase.from("repairer_profiles")
    .select("*").eq("user_id", userId).maybeSingle();
  if (error) throw error;
  if (!repairer) return null;
  const result = { ...repairer, profile };
  return isApprovedRepairer(result) ? result : null;
}

export async function listMyPosts() {
  const author_id = await currentUserId();
  const { data, error } = await supabase.from("posts_feed").select("*")
    .eq("author_id", author_id).order("created_at", { ascending: false });
  return fail(error, data);
}

export async function listMyProducts() {
  const seller_id = await currentUserId();
  const { data, error } = await supabase.from("products").select("*")
    .eq("seller_id", seller_id).order("created_at", { ascending: false });
  return fail(error, data);
}

export async function getMyShopProfile() {
  const user_id = await currentUserId();
  const { data, error } = await supabase.from("shop_profiles").select("*").eq("user_id", user_id).maybeSingle();
  if (error) throw error;
  return data;
}

export async function saveMyShopProfile(input: {
  shop_name: string; operating_area: string; description?: string; shop_avatar_url?: string; banner_url?: string;
}) {
  const user_id = await currentUserId();
  const applications = await listMyVendorApplications() as any[];
  const approved = applications.find(row => ["vendor","repairer"].includes(row.application_type) &&
    String(row.status || row.application_status || row.review_status || "").toLowerCase() === "approved");
  if (!approved) throw new Error("Your vendor application must be approved before setting up a shop.");
  const { data, error } = await supabase.from("shop_profiles").upsert({
    user_id, application_id: approved.id, ...input, updated_at: new Date().toISOString(),
  }, { onConflict: "user_id" }).select().single();
  return fail(error, data);
}

export async function createVendorProduct(input: {
  name: string; price: number; description: string; category: string; image_urls: string[]; stock_quantity?: number;
  auction_enabled?: boolean; auction_duration_days?: number; auction_ends_at?: string;
}) {
  const user_id = await currentUserId();
  const [applications, shop] = await Promise.all([listMyVendorApplications(), getMyShopProfile()]);
  const approved = (applications as any[]).some(row => ["vendor","repairer"].includes(row.application_type) &&
    String(row.status || row.application_status || row.review_status || "").toLowerCase() === "approved");
  if (!approved || !shop?.id) throw new Error("Set up your approved vendor shop before publishing products.");
  if (input.image_urls.length < 4) throw new Error("Add at least four product photos before publishing.");
  if (input.auction_enabled && (!Number.isInteger(input.auction_duration_days) || Number(input.auction_duration_days) < 1 || Number(input.auction_duration_days) > 6 || !input.auction_ends_at)) {
    throw new Error("Choose an auction duration from 1 to 6 days.");
  }
  const { data, error } = await supabase.from("products").insert({
    ...input, seller_id: user_id, shop_id: shop.id, is_active: true, currency: "GHS",
  }).select().single();
  return fail(error, data);
}

export async function updateMyProduct(productId: string, input: {
  name: string; price: number; description: string; category: string; image_urls: string[]; stock_quantity?: number;
  auction_enabled?: boolean; auction_duration_days?: number; auction_ends_at?: string;
}) {
  const seller_id = await currentUserId();
  if (!productId.trim()) throw new Error("Select a product to update.");
  if (input.image_urls.length < 4) throw new Error("Keep at least four product photos on the listing.");
  const { data, error } = await supabase.from("products").update(input)
    .eq("id", productId).eq("seller_id", seller_id).select().single();
  return fail(error, data);
}

export async function listProductBids(productId: string) {
  requireSupabaseConfig();
  const { data, error } = await supabase.from("product_bids").select("*")
    .eq("product_id", productId).order("amount", { ascending: false }).order("created_at", { ascending: true });
  return fail(error, data);
}

export async function placeProductBid(productId: string, amount: number) {
  const bidder_id = await currentUserId();
  if (!Number.isFinite(amount) || amount <= 0) throw new Error("Enter a valid bid amount.");
  const { data: product, error: productError } = await supabase.from("products").select("*")
    .eq("id", productId).eq("is_active", true).maybeSingle();
  if (productError) throw productError;
  if (!product || !(product.auction_enabled || product.listing_type === "auction")) throw new Error("This listing is not an auction.");
  if (product.seller_id === bidder_id) throw new Error("You cannot bid on your own listing.");
  const end = product.auction_ends_at || product.auction_end_at || product.ends_at;
  if (end && new Date(end).getTime() <= Date.now()) throw new Error("This auction has ended.");
  const bids = await listProductBids(productId) as any[];
  const currentBid = bids.reduce((highest, bid) => Math.max(highest, Number(bid.amount) || 0), Math.max(Number(product.current_bid)||0, Number(product.price)||0));
  if (amount <= currentBid) throw new Error(`Your bid must be higher than ${currentBid.toLocaleString()} GHS.`);
  const { data, error } = await supabase.from("product_bids").insert({
    product_id: productId, bidder_id, amount,
  }).select().single();
  return fail(error, data);
}

export function subscribeProductBids(productId: string, onChange: () => void) {
  requireSupabaseConfig();
  const channel = supabase.channel(`product-bids-${productId}`)
    .on("postgres_changes", {
      event: "*", schema: "public", table: "products", filter: `id=eq.${productId}`,
    }, onChange)
    .subscribe();
  return () => { void supabase.removeChannel(channel); };
}

export async function getMyVendorDashboardData() {
  const seller_id = await currentUserId();
  const [products,orders]=await Promise.all([listMyProducts(),listVendorOrders()]);
  return {products,orders,orderCount:orders.length,seller_id};
}
export async function listVendorOrders(){
  const {data,error}=await supabase.rpc("fixora_parcels");
  if(error) throw error;
  const orders=(data||[]).map((x:any)=>({...x,id:x.order_id,order_number:x.number,items:x.items.map((i:any)=>({...i,product_name:i.name}))}));
  return orders;
}

export async function setMyProductActive(productId: string, is_active: boolean) {
  const seller_id = await currentUserId();
  const { data, error } = await supabase.from("products").update({ is_active })
    .eq("id", productId).eq("seller_id", seller_id).select().single();
  return fail(error, data);
}

export async function getMyRepairerDashboardData() {
  const user_id = await currentUserId();
  const [profile, jobsResult] = await Promise.all([
    getMyRepairerProfile(),
    supabase.from("repair_requests").select("*").eq("repairer_id", user_id).order("created_at", { ascending: false }),
  ]);
  if (jobsResult.error) throw jobsResult.error;
  const serviceValues = profile?.services ?? profile?.specialties ?? profile?.service_types ?? profile?.repair_categories ?? [];
  const services = Array.isArray(serviceValues)
    ? serviceValues.filter(Boolean)
    : typeof serviceValues === "string"
      ? serviceValues.split(",").map((item: string) => item.trim()).filter(Boolean)
      : serviceValues && typeof serviceValues === "object"
        ? Object.keys(serviceValues).filter(key => Boolean((serviceValues as Record<string, unknown>)[key]))
        : [];
  return {
    profile,
    jobs: jobsResult.data || [],
    services,
    reviewCount: Number(profile?.review_count ?? profile?.rating_count ?? 0),
    averageRating: Number(profile?.average_rating ?? 0),
  };
}

export async function listProfileProducts(userId: string) {
  requireSupabaseConfig();
  const { data, error } = await supabase.from("products").select("*")
    .eq("seller_id", userId).eq("is_active", true).order("created_at", { ascending: false });
  return fail(error, data);
}

export async function getMyRepairerProfile() {
  const user_id = await currentUserId();
  const { data, error } = await supabase.from("repairer_profiles").select("*")
    .eq("user_id", user_id).maybeSingle();
  if (error) throw error;
  return data;
}

export async function listMyTutorials() {
  const author_id = await currentUserId();
  const { data, error } = await supabase.from("tutorials").select("*")
    .eq("author_id", author_id).order("created_at", { ascending: false });
  return fail(error, data);
}

export async function listProfileTutorials(userId: string) {
  requireSupabaseConfig();
  const { data, error } = await supabase.from("tutorials").select("*")
    .eq("author_id", userId).eq("is_published", true).order("created_at", { ascending: false });
  return fail(error, data);
}

// Only the profile counters are needed here. An unrelated failed order
// request must not erase the last known social counts.
type FollowCounts={ followers:number; following:number };
export function cachedCounts(){
  return read<FollowCounts>("follow-counts");
}
const pendingCounts = new Map<string,Promise<FollowCounts>>();
onAccount(()=>pendingCounts.clear());
export async function getMyProfileStats(){
  const uid=await currentUserId();
  const pending=pendingCounts.get(uid);
  if(pending)return pending;
  const task=(async()=>{
    const [followers,following]=await Promise.all([
      supabase.from("follows").select("follower_id",{count:"exact",head:true}).eq("following_id",uid),
      supabase.from("follows").select("following_id",{count:"exact",head:true}).eq("follower_id",uid),
    ]);
    if(followers.error||following.error)throw followers.error||following.error;
    if(followers.count==null||following.count==null||uid!==currentAccount())throw new Error("Counts unavailable");
    const result={followers:followers.count,following:following.count};
    save("follow-counts",result,uid);
    return result;
  })();
  pendingCounts.set(uid,task);
  try{return await task}finally{if(pendingCounts.get(uid)===task)pendingCounts.delete(uid)}
}

export async function listSavedPosts() {
  const user_id = await currentUserId();
  const { data: savedRows, error } = await supabase.from("saved_posts").select("post_id,created_at")
    .eq("user_id", user_id).order("created_at", { ascending: false });
  if (error) throw error;
  if (!savedRows?.length) return [];
  const postIds = savedRows.map(row => row.post_id).filter(Boolean);
  const { data: posts, error: postsError } = await supabase.from("posts_feed")
    .select("*").in("id", postIds);
  if (postsError) throw postsError;
  const byId = new Map((posts || []).map(post => [post.id, post]));
  return savedRows.map(row => {
    const post = byId.get(row.post_id);
    return post ? { ...post, saved_at: row.created_at } : null;
  }).filter(Boolean);
}

export async function listMyNotifications() {
  const recipient_id = await currentUserId();
  const { data, error } = await supabase.from("notifications").select("*").neq("type","message")
    .eq("recipient_id", recipient_id).order("created_at", { ascending: false });
  return fail(error, data);
}

export async function updateNotificationRead(id: string, is_read: boolean) {
  const recipient_id = await currentUserId();
  const { data, error } = await supabase.from("notifications").update({ is_read })
    .eq("id", id).eq("recipient_id", recipient_id).select().single();
  return fail(error, data);
}

export async function saveUserSettings(input: {
  repair_updates?: boolean; community_notifications?: boolean;
  message_notifications?: boolean; commerce_notifications?:boolean; nearby_recommendations?: boolean;
}) {
  const user_id = await currentUserId();
  const { data, error } = await supabase.from("user_settings")
    .upsert({ user_id, ...input, updated_at: new Date().toISOString() }).select().single();
  return fail(error, data);
}

export async function getMySettings() {
  const user_id = await currentUserId();
  const { data, error } = await supabase.from("user_settings").select("*")
    .eq("user_id", user_id).maybeSingle();
  if (error) throw error;
  return data;
}

export async function listMyOrders() {
  const customer_id = await currentUserId();
  const { data, error } = await supabase.from("orders").select("*, order_items(*)")
    .eq("customer_id", customer_id).order("created_at", { ascending: false });
  return fail(error, data);
}

export async function listMyCart() {
  const user_id = await currentUserId();
  const { data: cart, error } = await supabase.from("cart_items").select("*")
    .eq("user_id", user_id).order("created_at", { ascending: true });
  if (error) throw error;
  if (!cart?.length) return [];
  const productIds = [...new Set(cart.map(item => item.product_id))];
  const { data: products, error: productError } = await supabase.from("products")
    .select("*").in("id", productIds);
  if (productError) throw productError;
  const byId = new Map((products || []).map(product => [product.id, product]));
  return cart.filter(item=>byId.get(item.product_id)?.seller_id!==user_id).map(item => ({ ...item, product: byId.get(item.product_id) ?? null }));
}

export async function addCartItem(productId: string, quantity = 1) {
  const user_id = await currentUserId();
  if (!Number.isInteger(quantity) || quantity < 1) throw new Error("Quantity must be a positive whole number.");
  const product = await getProduct(productId);
  if (!product) throw new Error("This product is unavailable.");
  if(product.seller_id===user_id)throw new Error("You own this listing.");
  if(product.auction_enabled)throw new Error("Place a bid to purchase auction listings.");
  if (product.stock_quantity != null && quantity > product.stock_quantity) {
    throw new Error("Requested quantity exceeds available stock.");
  }
  const { data: existing, error: lookupError } = await supabase.from("cart_items")
    .select("id,quantity").eq("user_id", user_id).eq("product_id", productId).maybeSingle();
  if (lookupError) throw lookupError;
  if (existing) {
    const nextQuantity = existing.quantity + quantity;
    if (product.stock_quantity != null && nextQuantity > product.stock_quantity) {
      throw new Error("Requested quantity exceeds available stock.");
    }
    const { data, error } = await supabase.from("cart_items").update({
      quantity: nextQuantity, updated_at: new Date().toISOString(),
    }).eq("id", existing.id).select().single();
    return fail(error, data);
  }
  const { data, error } = await supabase.from("cart_items")
    .insert({ user_id, product_id: productId, quantity }).select().single();
  return fail(error, data);
}

export async function updateCartQuantity(cartItemId: string, quantity: number) {
  const user_id = await currentUserId();
  if (!Number.isInteger(quantity) || quantity < 1) throw new Error("Quantity must be a positive whole number.");
  const { data, error } = await supabase.from("cart_items").update({
    quantity, updated_at: new Date().toISOString(),
  }).eq("id", cartItemId).eq("user_id", user_id).select().single();
  return fail(error, data);
}

export async function removeCartItem(cartItemId: string) {
  const user_id = await currentUserId();
  const { error } = await supabase.from("cart_items").delete()
    .eq("id", cartItemId).eq("user_id", user_id);
  if (error) throw error;
}

export async function checkoutCart(destination: string, lines: {
  id: string; product: string; quantity: number; price: number; currency: string;
}[]) {
  const {data, error} = await supabase.rpc("checkout_cart", {destination, lines});
  if (error) throw new Error(error.message);
  return {id: data as string};
}

export async function askRepairAssistant(message: string, history: Array<{ role: "user" | "assistant"; content: string }> = []) {
  requireSupabaseConfig();
  const { data, error } = await supabase.functions.invoke("repair-assistant", {
    body: { message, history: history.slice(-8) },
  });
  if (error) {
    throw new Error("Repair advice is not connected yet. The repair-assistant Supabase function and its AI key must be configured.");
  }
  if (!data || typeof data.reply !== "string" || !data.reply.trim()) {
    throw new Error("The repair assistant returned an invalid response. Please try again.");
  }
  return {
    reply: data.reply.trim(),
    needsProfessional: data.needsProfessional === true,
  };
}

const pendingInboxes=new Map<string,Promise<any[]>>();
export async function listMyConversations(){
 const uid=await currentUserId();
 const existing=pendingInboxes.get(uid);
 if(existing)return existing;
 const request=fetchInbox(uid).finally(()=>pendingInboxes.delete(uid));
 pendingInboxes.set(uid,request);
 return request;
}
async function fetchInbox(user_id:string) {
  const {data,error}=await supabase.rpc("fixora_inbox");
  if(error)throw error;
  const previous=new Map((inbox.get(user_id)||[]).map(row=>[row.id,row.last_message]));
  const rows=await Promise.all((data||[]).filter((item:any)=>item?.id).map(async (item:any)=>{
    const m=item.last_message;
    if(m?.body){
      const cached=previous.get(item.id);
      if(cached?.envelope===m.body && cached.sender_id===m.sender_id && typeof cached.body==="string" && !cached.body.startsWith("🔒")){
        m.envelope=m.body;
        m.body=cached.body;
        return item;
      }
      m.envelope=m.body;
      m.body=await decodeBody(item.id,m);
      if(item.unread_count && m.sender_id!==user_id && !m.body.startsWith("🔒")) void receipt(item.id,m.created_at,false);
      m.body=messagePreview(m.body);
    }
    return item;
  }));
  if(JSON.stringify(inbox.get(user_id))!==JSON.stringify(rows))inbox.set(user_id,rows);
  return rows;
}

export async function listConversationMessages(conversationId:string,before?:string,recentOnly=false){
 const user=await currentUserId();
 const cachedRows=threads.get(user+conversationId)||[];
 const previous=new Map(cachedRows.map(m=>[m.id,m]));
 let page:any[];
 if(before){
   const local=cachedRows.filter(m=>m.created_at<before).slice(-40);
   if(local.length===40)return local;
   const {data,error}=await supabase.from("messages").select("*").eq("conversation_id",conversationId)
    .or("deleted_at.is.null,message_type.eq.system").lt("created_at",before)
    .order("created_at",{ascending:false}).order("id",{ascending:false}).limit(40);
   if(error)throw error;
   page=data.reverse();
 }else{
   const known=Object.fromEntries(cachedRows.filter(m=>m.envelope&&!m.body?.startsWith("🔒")).map(m=>[m.id,m.edited_at||""]));
   const {data,error}=await supabase.rpc("brelap_thread_delta",{thread_id:conversationId,known,page_size:Math.max(40,cachedRows.length)});
   if(error)throw error;
   page=data;
 }
 const rows=await Promise.all(page.map(async m=>{
   if(!m.sender_id&&previous.has(m.id))return previous.get(m.id);
   const cached=previous.get(m.id)
   if(cached&&cached.sender_id===m.sender_id&&cached.envelope===m.body&&cached.edited_at===m.edited_at&&!cached.body?.startsWith("🔒"))return cached
   return {...m,envelope:m.body,body:await decodeBody(conversationId,m),is_mine:m.sender_id===user}
 }));
 if(before){
 const newer=threads.get(user+conversationId)||[]
 threads.set(user+conversationId,[...rows,...newer.filter(m=>!rows.some(r=>r.id===m.id))].slice(-500))
 return rows
 }
 if(!threads.has(user+conversationId)&&threads.size>=12)threads.delete(threads.keys().next().value!);
 const prior=threads.get(user+conversationId)||[]
 if(prior.length!==rows.length||rows.some((r,i)=>r!==prior[i]))threads.set(user+conversationId,rows)
 return recentOnly?rows.slice(-40):rows;
}

export async function sendConversationMessage(conversationId: string, body: string) {
  const sender_id = await currentUserId();
  const { data, error } = await supabase.from("messages").insert({
    conversation_id: conversationId, sender_id, body: await encodeBody(conversationId,sender_id,body.trim()), message_type: "text",
  }).select().single();
  const inserted=fail(error,data);
  void sentSound(sender_id);
  return {...inserted,body:body.trim()};
}

export async function getOrCreateConversation(otherUserId: string) {
  const user_id = await currentUserId();
  if (!otherUserId || otherUserId === user_id) throw new Error("This conversation is unavailable.");
  const {data,error}=await supabase.rpc("fixora_open_chat",{peer:otherUserId});
  return fail(error,data) as string;
}

export async function listMessageRecipients(search = "") {
  const user_id = await currentUserId();
  let query = supabase.from("profiles").select("id,username,full_name,avatar_url,location")
    .neq("id", user_id).order("full_name", { ascending: true }).limit(30);
  const term = search.trim().replace(/[(),]/g, " ");
  if (term) query = query.or(`username.ilike.%${term}%,full_name.ilike.%${term}%`);
  const { data, error } = await query;
  return visibleMembers(fail(error,data) as any[],"id");
}

export function subscribeConversationMessages(conversationId: string, onChange: () => void) {
  requireSupabaseConfig();
  const channel = supabase.channel(`conversation-${conversationId}`)
    .on("postgres_changes", {
      event: "*", schema: "public", table: "messages", filter: `conversation_id=eq.${conversationId}`,
    }, onChange)
    .subscribe();
  return () => { void supabase.removeChannel(channel); };
}

export function subscribeMyConversationMessages(onChange: () => void) {
  requireSupabaseConfig();
  const channel = supabase.channel(`my-conversations-${Date.now()}`)
    .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, onChange)
    .subscribe();
  return () => { void supabase.removeChannel(channel); };
}

export async function listStories(profileId?:string) {
 const uid=currentAccount()
 const rows=await freshStories(profileId)
 if(uid===currentAccount()){
 save(profileId?"stories:"+profileId:"stories",rows,uid)

 }
 return rows
}
async function freshStories(profileId?:string) {
  requireSupabaseConfig();
  let query=supabase.from("stories").select("*")
  if(profileId)query=query.eq("author_id",profileId)
  const { data, error } = await query
    .order("created_at", { ascending: false }).limit(100);
  const stories = await visibleMembers(fail(error,data) as any[],"author_id");
  const now = Date.now();
  const activeStories = stories.filter(story => !story.expires_at || new Date(story.expires_at).getTime() > now);
  if (!activeStories.length) return [];

  const authorIds = [...new Set(activeStories.map(story => story.author_id || story.user_id).filter(Boolean))];
  const storyIds = activeStories.map(story => story.id);
  const [
    { data: profiles, error: profileError },
    { data: likes, error: likesError },
    { data: storyViews, error: storyViewsError },
    auth,
  ] = await Promise.all([
    authorIds.length
      ? supabase.from("profiles").select("id,username,full_name,avatar_url").in("id", authorIds)
      : Promise.resolve({ data: [], error: null }),
    supabase.from("story_likes").select("story_id,user_id").in("story_id", storyIds),
    supabase.from("story_views").select("story_id,viewer_id").in("story_id", storyIds),
    supabase.auth.getSession(),
  ]);
  if (profileError || likesError || storyViewsError) throw profileError || likesError || storyViewsError;
  const profilesById = new Map((profiles || []).map(profile => [profile.id, profile]));
  const likesByStory = new Map<string, number>();
  const watched=new Set((storyViews||[]).filter(v=>v.viewer_id===auth.data.session?.user.id).map(v=>v.story_id));const viewsByStory = new Map<string, number>();
  const likedByMe = new Set<string>();
  for (const like of likes || []) {
    likesByStory.set(like.story_id, (likesByStory.get(like.story_id) || 0) + 1);
    if (auth.data.session?.user?.id === like.user_id) likedByMe.add(like.story_id);
  }
  for (const view of storyViews || []) {
    viewsByStory.set(view.story_id, (viewsByStory.get(view.story_id) || 0) + 1);
  }
  return activeStories.map(story => {
    const authorId = story.author_id || story.user_id;
    const profile = profilesById.get(authorId);
    return {
      ...story,
      author_id: authorId,
      media_url: story.media_url || story.image_url || story.media_path || "",
      media_type: story.media_type || (/\.(mp4|m4v|mov|webm)(?:[?#].*)?$/i.test(story.media_url || story.image_url || "") ? "video" : "image"),
      caption: story.caption || "",
      profile: profile || null,
      name: profile?.full_name || profile?.username || "Brelap member",
      profile_avatar_url: profile?.avatar_url || "",
      image: story.media_type === "text" ? "" : story.media_url || story.image_url || story.media_path || profile?.avatar_url || "",
      watched:watched.has(story.id),likes_count: likesByStory.get(story.id) || 0,
      view_count: viewsByStory.get(story.id) || 0,
      liked_by_me: likedByMe.has(story.id),
    };
  });
}

export async function createStory(mediaUrl: string, caption = "", mediaType: "image" | "video" | "text" = "image") {
  const author_id = await currentUserId();
  const { data, error } = await supabase.from("stories").insert({
    user_id:author_id, author_id, media_url: mediaUrl, media_type: mediaType, caption: caption.trim(),
  }).select().single();
  return fail(error, data);
}

export async function setStoryLike(storyId: string, liked: boolean) {
  const user_id = await currentUserId();
  if (liked) {
    const { error } = await supabase.from("story_likes").upsert({ story_id: storyId, user_id });
    if (error) throw error;
  } else {
    const { error } = await supabase.from("story_likes").delete()
      .eq("story_id", storyId).eq("user_id", user_id);
    if (error) throw error;
  }
}

export async function recordStoryView(story: { id: string }) {
  const viewer_id = await currentUserId();
  const { error } = await supabase.from("story_views").upsert(
    { story_id: story.id, viewer_id },
    { onConflict: "story_id,viewer_id", ignoreDuplicates: true },
  );
  if (error) throw error;
  const { count, error: countError } = await supabase.from("story_views")
    .select("story_id", { count: "exact", head: true }).eq("story_id", story.id);
  if (countError) throw countError;
  return count || 1;
}

export async function saveTutorialProgress(input: {
  tutorial_id: string; progress_percent: number; last_position_seconds: number; completed_at?: string | null;
}) {
  const user_id = await currentUserId();
  const { data, error } = await supabase.from("tutorial_progress").upsert({
    ...input, user_id, updated_at: new Date().toISOString(),
  }).select().single();
  return fail(error, data);
}

export async function listMyTutorialProgress() {
  const user_id = await currentUserId();
  const { data, error } = await supabase.from("tutorial_progress").select("*")
    .eq("user_id", user_id).order("updated_at", { ascending: false });
  return fail(error, data);
}

export async function submitVendorApplication(input: {
  business_name: string; application_type: "vendor" | "repairer";
  phone?: string; location?: string; description?: string;
  ghana_card_url?: string; selfie_url?: string; business_document_url?: string;
}) {
  const user_id = await currentUserId();
  const { data, error } = await supabase.from("vendor_applications").insert({
    user_id, ...input,
  }).select().single();
  return fail(error, data);
}

export async function listMyVendorApplications() {
  const user_id = await currentUserId();
  const { data, error } = await supabase.from("vendor_applications").select("*")
    .eq("user_id", user_id).order("created_at", { ascending: false });
  if(!error && data){
    const approved=data.find(row=>row.status==="approved"&&["vendor","repairer"].includes(row.application_type));
    save("seller-summary",approved?{id:approved.id,status:approved.status,application_type:approved.application_type,business_name:approved.business_name,location:approved.location}:null,user_id);
  }
  return fail(error, data);
}

export async function uploadMedia(
  bucket: "avatars" | "post-media" | "product-media" | "chat-media" | "verification-documents" | "order-evidence" | "academy-media",
  path: string,
  file: Blob | ArrayBuffer | Uint8Array,
  contentType: string,
) {
  const userId = await currentUserId();
  requireSupabaseConfig();
  if (!path || path.startsWith("/") || path.split("/").includes("..")) {
    throw new Error("Storage path must be a relative path.");
  }
  let byteLength: number;
  if (file instanceof ArrayBuffer) byteLength = file.byteLength;
  else if (ArrayBuffer.isView(file)) byteLength = file.byteLength;
  else if (typeof Blob !== "undefined" && file instanceof Blob) byteLength = file.size;
  else throw new Error("The selected file is not binary data.");
  if (!byteLength) throw new Error("The selected file is empty.");
  const { data, error } = await supabase.storage.from(bucket).upload(`${userId}/${path}`, file, {
    contentType, upsert: false,
  });
  return fail(error, data);
}

export async function uploadMediaFromUri(
  bucket: "avatars" | "post-media" | "product-media" | "chat-media" | "verification-documents" | "order-evidence" | "academy-media",
  path: string,
  uri: string,
  contentType: string,
) {
  const response = await fetch(uri);
  if (!response.ok) throw new Error("Unable to read the selected file.");
  const bytes = await response.arrayBuffer();
  if (!bytes.byteLength) throw new Error("The selected file is empty.");
  return uploadMedia(bucket, path, bytes, contentType);
}

export function getPublicMediaUrl(
  bucket: "avatars" | "post-media" | "product-media",
  path: string,
) {
  requireSupabaseConfig();
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}

export async function getPrivateMediaUrl(path: string, expiresInSeconds = 60 * 60) {
  await currentUserId();
  const { data, error } = await supabase.storage.from("chat-media")
    .createSignedUrl(path, expiresInSeconds);
  if (error) throw error;
  return data.signedUrl;
}

export async function removeMedia(
  bucket: "avatars" | "post-media" | "product-media" | "chat-media",
  paths: string[],
) {
  await currentUserId();
  const { data, error } = await supabase.storage.from(bucket).remove(paths);
  return fail(error, data);
}

export function supabaseConfigured() {
  return isSupabaseConfigured;
}

export async function suggestedPros(){
 const repairs=await listRepairers();
 const candidates=[
 ...repairs.map(r=>({id:String(r.user_id),role:"Repairer",area:r.service_area||r.profile?.location,photo:r.profile?.avatar_url,name:r.profile?.full_name||r.business_name})),
]
 return visibleMembers([...new Map(candidates.filter(r=>r.name&&r.id&&r.role==="Repairer").map(r=>[r.id,r])).values()],"id")
}
