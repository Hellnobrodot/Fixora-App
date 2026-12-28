import { isSupabaseConfigured, requireSupabaseConfig, supabase } from "../supabase";

function fail<T>(error: { message: string } | null, data: T | null): T {
  if (error) throw new Error(error.message);
  if (data === null) throw new Error("Supabase returned no data.");
  return data;
}

async function currentUserId(): Promise<string> {
  requireSupabaseConfig();
  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;
  if (!data.user) throw new Error("Sign in is required for this action.");
  return data.user.id;
}

export async function testSupabaseConnection() {
  requireSupabaseConfig();
  const { error } = await supabase.from("products").select("id").limit(1);
  if (error) throw error;
  return true;
}

// Public reads use only tables/view already present in the supplied schema.
export async function listProducts(category?: string) {
  requireSupabaseConfig();
  let query = supabase.from("products").select("*").eq("is_active", true).order("created_at", { ascending: false });
  if (category) query = query.eq("category", category);
  const { data, error } = await query;
  const products = fail(error, data) as any[];
  const sellerIds = [...new Set(products.map(product => product.seller_id).filter(Boolean))];
  if (!sellerIds.length) return products;
  const [{ data: sellers, error: sellerError }, { data: shops, error: shopError }] = await Promise.all([
    supabase.from("profiles").select("id,username,full_name,avatar_url,is_verified").in("id", sellerIds),
    supabase.from("shop_profiles").select("*").in("user_id", sellerIds),
  ]);
  if (sellerError || shopError) throw sellerError || shopError;
  const sellersById = new Map((sellers || []).map(seller => [seller.id, seller]));
  const shopsByOwner = new Map((shops || []).map(shop => [shop.user_id, shop]));
  return products.map(product => ({ ...product, seller_profile: sellersById.get(product.seller_id) || null, shop_profile: shopsByOwner.get(product.seller_id) || null }));
}

export async function getProduct(productId: string) {
  requireSupabaseConfig();
  const { data, error } = await supabase.from("products").select("*")
    .eq("id", productId).eq("is_active", true).maybeSingle();
  if (error) throw error;
  if (!data?.seller_id) return data;
  const { data: seller, error: sellerError } = await supabase.from("profiles")
    .select("id,username,full_name,avatar_url,is_verified").eq("id", data.seller_id).maybeSingle();
  if (sellerError) throw sellerError;
  const { data: shop, error: shopError } = await supabase.from("shop_profiles")
    .select("*").eq("user_id", data.seller_id).maybeSingle();
  if (shopError) throw shopError;
  return { ...data, seller_profile: seller || null, shop_profile: shop || null };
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
 const {data,error}=await supabase.from("member_blocks").select("blocked_id")
 if(error)throw error
 const ids=new Set(data.map(row=>row.blocked_id))
 return rows.filter((row:any)=>!ids.has(row[field]))
}
export async function listCommunityFeed(){return (await feedPage(0)).rows}
export async function feedPage(offset:number) {
  requireSupabaseConfig();
  const { data, error } = await supabase.from("posts_feed").select("*")
    .order("created_at", { ascending: false }).order("id",{ascending:false}).range(offset,offset+49);
  return {rows:await visibleMembers(fail(error,data) as any[],"author_id"),more:data?.length===50};
}

export async function listComments(postId: string) {
  requireSupabaseConfig();
  const { data, error } = await supabase.from("comments").select("*")
    .eq("post_id", postId).order("created_at", { ascending: true });
  const comments = fail(error, data) as any[];
  const authorIds = [...new Set(comments.map(comment => comment.author_id).filter(Boolean))];
  if (!authorIds.length) return comments;
  const { data: profiles, error: profileError } = await supabase.from("profiles")
    .select("id,username,full_name,avatar_url").in("id", authorIds);
  if (profileError) throw profileError;
  const byId = new Map((profiles || []).map(profile => [profile.id, profile]));
  return comments.map(comment => ({ ...comment, author: byId.get(comment.author_id) ?? null }));
}

export async function getPostInteractionState(postId: string) {
  const user_id = await currentUserId();
  const [likes, comments, reposts, liked, reposted, saved] = await Promise.all([
    supabase.from("post_likes").select("post_id", { count: "exact", head: true }).eq("post_id", postId),
    supabase.from("comments").select("id,body,author:profiles!comments_author_id_fkey(full_name,username,avatar_url)", { count: "exact" }).eq("post_id", postId).order("created_at",{ascending:false}).limit(1),
    supabase.from("post_reposts").select("post_id", { count: "exact", head: true }).eq("post_id", postId),
    supabase.from("post_likes").select("post_id").eq("post_id", postId).eq("user_id", user_id).maybeSingle(),
    supabase.from("post_reposts").select("post_id").eq("post_id", postId).eq("user_id", user_id).maybeSingle(),
    supabase.from("saved_posts").select("post_id").eq("post_id", postId).eq("user_id", user_id).maybeSingle(),
  ]);
  const error = likes.error || comments.error || reposts.error || liked.error || reposted.error || saved.error;
  if (error) throw error;
  return {
    likes: likes.count || 0,
    comments: comments.count || 0,preview:comments.data?.[0],
    reposts: reposts.count || 0,
    liked: Boolean(liked.data),
    reposted: Boolean(reposted.data),
    saved: Boolean(saved.data),
  };
}

export async function recordPostView(postId: string,origin:"feed"|"profile"|"reels"="feed") {
  const viewer_id = await currentUserId();
  const { error } = await supabase.from("post_views").upsert(
    { post_id: postId, viewer_id,origin },
    { onConflict: "post_id,viewer_id", ignoreDuplicates: true },
  );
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
  const profileQuery = supabase.from("profiles").select("*");
  const { data: profile, error } = await (isUuid
    ? profileQuery.eq("id", value).maybeSingle()
    : profileQuery.ilike("username", value.replace(/^@/, "")).maybeSingle());
  if (error) throw error;
  if (!profile) return null;
  const [postsResult, followersResult, followingResult, auth] = await Promise.all([
    supabase.from("posts_feed").select("*", { count: "exact" }).eq("author_id", profile.id)
      .order("created_at", { ascending: false }).limit(100),
    supabase.from("follows").select("follower_id", { count: "exact", head: true })
      .eq("following_id", profile.id),
    supabase.from("follows").select("following_id", { count: "exact", head: true })
      .eq("follower_id", profile.id),
    supabase.auth.getUser(),
  ]);
  const relatedError = postsResult.error || followersResult.error || followingResult.error;
  if (relatedError) throw relatedError;
  let isFollowing = false;
  const viewerId = auth.data.user?.id;
  if (viewerId && viewerId !== profile.id) {
    const { data: follow, error: followError } = await supabase.from("follows")
      .select("follower_id").eq("follower_id", viewerId).eq("following_id", profile.id).maybeSingle();
    if (followError) throw followError;
    isFollowing = Boolean(follow);
  }
  const repairerProfile = await getRepairerProfile(profile.id);
  return {
    profile,
    posts: postsResult.data || [],
    postCount: postsResult.count || 0,
    followers: followersResult.count || 0,
    following: followingResult.count || 0,
    isFollowing,
    isSelf: viewerId === profile.id,
    repairerProfile,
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
    supabase.auth.getUser(),
  ]);
  if (profilesResult.error) throw profilesResult.error;
  const viewerId = auth.data.user?.id;
  let followingIds = new Set<string>();
  if (viewerId) {
    const { data: viewerFollows, error: viewerFollowError } = await supabase.from("follows")
      .select("following_id").eq("follower_id", viewerId).in("following_id", personIds);
    if (viewerFollowError) throw viewerFollowError;
    followingIds = new Set((viewerFollows || []).map(row => row.following_id));
  }
  const profilesById = new Map((profilesResult.data || []).map(profile => [profile.id, profile]));
  return personIds.flatMap(id => {
    const profile = profilesById.get(id);
    return profile ? [{ ...profile, is_following: followingIds.has(id) }] : [];
  });
}

export async function getCurrentProfile() {
  const userId = await currentUserId();
  return getProfile(userId);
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
  const status = String(row.approval_status || row.application_status || row.status || "").toLowerCase();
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
  shop_name: string; location?: string; description?: string; logo_url?: string; banner_url?: string;
}) {
  const user_id = await currentUserId();
  const applications = await listMyVendorApplications() as any[];
  const approved = applications.find(row => row.application_type === "vendor" &&
    String(row.status || row.application_status || row.review_status || "").toLowerCase() === "approved");
  if (!approved) throw new Error("Your vendor application must be approved before setting up a shop.");
  const { data, error } = await supabase.from("shop_profiles").upsert({
    user_id, ...input, updated_at: new Date().toISOString(),
  }, { onConflict: "user_id" }).select().single();
  return fail(error, data);
}

export async function createVendorProduct(input: {
  name: string; price: number; description: string; category: string; image_urls: string[]; stock_quantity?: number;
  auction_enabled?: boolean; auction_duration_days?: number; auction_ends_at?: string;
}) {
  const user_id = await currentUserId();
  const [applications, shop] = await Promise.all([listMyVendorApplications(), getMyShopProfile()]);
  const approved = (applications as any[]).some(row => row.application_type === "vendor" &&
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
  const products = await listMyProducts() as any[];
  const productById = new Map(products.map(product => [product.id, product]));
  const productIds = products.map(product => product.id).filter(Boolean);
  if (!productIds.length) return { products, orders: [], orderCount: 0 };
  const { data: items, error: itemError } = await supabase.from("order_items")
    .select("id,order_id,product_id,quantity,unit_price").in("product_id", productIds);
  if (itemError) throw itemError;
  const orderIds = [...new Set((items || []).map(item => item.order_id).filter(Boolean))];
  if (!orderIds.length) return { products, orders: [], orderCount: 0 };
  const { data: orderRows, error: orderError } = await supabase.from("orders")
    .select("id,order_number,status,total,currency,created_at").in("id", orderIds)
    .order("created_at", { ascending: false });
  if (orderError) throw orderError;
  const itemsByOrder = new Map<string, any[]>();
  for (const item of items || []) {
    const rows = itemsByOrder.get(item.order_id) || [];
    rows.push({ ...item, product_name: productById.get(item.product_id)?.name || "Product" });
    itemsByOrder.set(item.order_id, rows);
  }
  const orders = (orderRows || []).map(order => ({ ...order, items: itemsByOrder.get(order.id) || [] }));
  return { products, orders, orderCount: new Set(orders.map(order => order.id)).size, seller_id };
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

export async function getMyProfileStats() {
  const user_id = await currentUserId();
  const [posts, saved, orders, followers, following] = await Promise.all([
    supabase.from("posts_feed").select("id", { count: "exact", head: true }).eq("author_id", user_id),
    supabase.from("saved_posts").select("post_id", { count: "exact", head: true }).eq("user_id", user_id),
    supabase.from("orders").select("id", { count: "exact", head: true }).eq("customer_id", user_id),
    supabase.from("follows").select("follower_id", { count: "exact", head: true }).eq("following_id", user_id),
    supabase.from("follows").select("following_id", { count: "exact", head: true }).eq("follower_id", user_id),
  ]);
  const error = posts.error || saved.error || orders.error || followers.error || following.error;
  if (error) throw error;
  return {
    posts: posts.count || 0,
    saved: saved.count || 0,
    orders: orders.count || 0,
    followers: followers.count || 0,
    following: following.count || 0,
  };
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
  const { data, error } = await supabase.from("notifications").select("*")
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
  return cart.map(item => ({ ...item, product: byId.get(item.product_id) ?? null }));
}

export async function addCartItem(productId: string, quantity = 1) {
  const user_id = await currentUserId();
  if (!Number.isInteger(quantity) || quantity < 1) throw new Error("Quantity must be a positive whole number.");
  const product = await getProduct(productId);
  if (!product) throw new Error("This product is unavailable.");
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

export async function checkoutCart(deliveryAddress: string, deliveryFee = 0) {
  const customer_id = await currentUserId();
  const cart = await listMyCart();
  if (!cart.length) throw new Error("Your cart is empty.");
  const unavailable = cart.find(item => !item.product?.is_active || item.product.auction_enabled ||
    (item.product.stock_quantity != null && item.quantity > item.product.stock_quantity));
  if (unavailable) throw new Error(`${unavailable.product?.name ?? "An item"} is unavailable or out of stock.`);
  const currency = cart[0].product.currency || "GHS";
  if (cart.some(item => (item.product.currency || "GHS") !== currency)) {
    throw new Error("Cart items must use the same currency.");
  }
  const subtotal = cart.reduce((total, item) => total + Number(item.product.price) * item.quantity, 0);
  const order_number = `FX-${Date.now().toString(36).toUpperCase()}`;
  const { data: order, error: orderError } = await supabase.from("orders").insert({
    customer_id, order_number, status: "pending", subtotal, delivery_fee: deliveryFee,
    total: subtotal + deliveryFee, currency, delivery_address: deliveryAddress,
  }).select().single();
  if (orderError) throw orderError;
  const items = cart.map(item => ({
    order_id: order.id, product_id: item.product_id, product_name: item.product.name,
    unit_price: item.product.price, quantity: item.quantity,
  }));
  const { error: itemError } = await supabase.from("order_items").insert(items);
  if (itemError) {
    // Best-effort compensation for the two-table write; RLS still applies.
    await supabase.from("orders").delete().eq("id", order.id).eq("customer_id", customer_id);
    throw itemError;
  }
  const { error: cartError } = await supabase.from("cart_items").delete().eq("user_id", customer_id);
  if (cartError) throw cartError;
  return order;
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

export async function listMyConversations() {
  const user_id = await currentUserId();
  const { data: memberships, error } = await supabase.from("conversation_members")
    .select("conversation_id,last_read_at").eq("user_id", user_id);
  if (error) throw error;
  if (!memberships?.length) return [];
  const ids = memberships.map(item => item.conversation_id);
  const [conversationResult, membersResult, messagesResult] = await Promise.all([
    supabase.from("conversations").select("*").in("id", ids).order("last_message_at", { ascending: false }),
    supabase.from("conversation_members").select("conversation_id,user_id,last_read_at").in("conversation_id", ids),
    supabase.from("messages").select("*").in("conversation_id", ids).is("deleted_at", null)
      .order("created_at", { ascending: false }).limit(1000),
  ]);
  const conversationError = conversationResult.error || membersResult.error || messagesResult.error;
  if (conversationError) throw conversationError;
  const conversations = conversationResult.data || [];
  const members = membersResult.data || [];
  const messages = messagesResult.data || [];
  const profileIds = [...new Set(members.map(member => member.user_id).filter(id => id && id !== user_id))];
  const { data: profiles, error: profilesError } = profileIds.length
    ? await supabase.from("profiles").select("id,username,full_name,avatar_url").in("id", profileIds)
    : { data: [], error: null };
  if (profilesError) throw profilesError;
  const profilesById = new Map((profiles || []).map(profile => [profile.id, profile]));
  const lastReadByConversation = new Map(memberships.map(item => [item.conversation_id, item.last_read_at]));
  const latestByConversation = new Map<string, any>();
  for (const message of messages) {
    if (!latestByConversation.has(message.conversation_id)) latestByConversation.set(message.conversation_id, message);
  }
  return Promise.all(conversations.map(async conversation => {
    const other = members.find(member => member.conversation_id === conversation.id && member.user_id !== user_id);
    const lastReadAt = lastReadByConversation.get(conversation.id);
    let unreadCount = 0;
    if (lastReadAt) {
      const { count, error: unreadError } = await supabase.from("messages")
        .select("id", { count: "exact", head: true })
        .eq("conversation_id", conversation.id).neq("sender_id", user_id)
        .is("deleted_at", null).gt("created_at", lastReadAt);
      if (unreadError) throw unreadError;
      unreadCount = count || 0;
    }
    const lastMessage = latestByConversation.get(conversation.id) || null;
    return {
      ...conversation,
      other_user: other ? profilesById.get(other.user_id) ?? { id: other.user_id } : null,
      last_message: lastMessage,
      unread_count: unreadCount,
    };
  }));
}

export async function listConversationMessages(conversationId: string) {
  const user_id = await currentUserId();
  const { data, error } = await supabase.from("messages").select("*")
    .eq("conversation_id", conversationId).is("deleted_at", null)
    .order("created_at", { ascending: true });
  const messages = fail(error, data) as any[];
  const senderIds = [...new Set(messages.map(message => message.sender_id).filter(Boolean))];
  if (!senderIds.length) return messages;
  const { data: profiles, error: profileError } = await supabase.from("profiles")
    .select("id,username,full_name,avatar_url").in("id", senderIds);
  if (profileError) throw profileError;
  const byId = new Map((profiles || []).map(profile => [profile.id, profile]));
  return messages.map(message => ({
    ...message,
    sender: byId.get(message.sender_id) ?? null,
    is_mine: message.sender_id === user_id,
  }));
}

export async function sendConversationMessage(conversationId: string, body: string) {
  const sender_id = await currentUserId();
  const { data, error } = await supabase.from("messages").insert({
    conversation_id: conversationId, sender_id, body: body.trim(), message_type: "text",
  }).select().single();
  return fail(error, data);
}

export async function markConversationRead(conversationId: string) {
  const user_id = await currentUserId();
  const { error } = await supabase.from("conversation_members").update({
    last_read_at: new Date().toISOString(),
  }).eq("conversation_id", conversationId).eq("user_id", user_id);
  if (error) throw error;
}

export async function getOrCreateConversation(otherUserId: string) {
  const user_id = await currentUserId();
  if (!otherUserId || otherUserId === user_id) throw new Error("Choose another Fixora member.");
  const [mine, theirs] = await Promise.all([
    supabase.from("conversation_members").select("conversation_id").eq("user_id", user_id),
    supabase.from("conversation_members").select("conversation_id").eq("user_id", otherUserId),
  ]);
  if (mine.error || theirs.error) throw mine.error || theirs.error;
  const otherIds = new Set((theirs.data || []).map(row => row.conversation_id));
  const existingId = (mine.data || []).find(row => otherIds.has(row.conversation_id))?.conversation_id;
  if (existingId) return existingId;

  const { data: conversation, error: conversationError } = await supabase.from("conversations")
    .insert({ created_by: user_id }).select().single();
  if (conversationError) throw conversationError;
  const { error: membersError } = await supabase.from("conversation_members").insert([
    { conversation_id: conversation.id, user_id },
    { conversation_id: conversation.id, user_id: otherUserId },
  ]);
  if (membersError) {
    await supabase.from("conversations").delete().eq("id", conversation.id);
    throw membersError;
  }
  return conversation.id as string;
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
    supabase.from("story_views").select("story_id").in("story_id", storyIds),
    supabase.auth.getUser(),
  ]);
  if (profileError || likesError || storyViewsError) throw profileError || likesError || storyViewsError;
  const profilesById = new Map((profiles || []).map(profile => [profile.id, profile]));
  const likesByStory = new Map<string, number>();
  const viewsByStory = new Map<string, number>();
  const likedByMe = new Set<string>();
  for (const like of likes || []) {
    likesByStory.set(like.story_id, (likesByStory.get(like.story_id) || 0) + 1);
    if (auth.data.user?.id === like.user_id) likedByMe.add(like.story_id);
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
      name: profile?.full_name || profile?.username || "Fixora member",
      profile_avatar_url: profile?.avatar_url || "",
      image: story.media_type === "text" ? "" : story.media_url || story.image_url || story.media_path || profile?.avatar_url || "",
      likes_count: likesByStory.get(story.id) || 0,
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
  return fail(error, data);
}

export async function uploadMedia(
  bucket: "avatars" | "post-media" | "product-media" | "chat-media" | "verification-documents",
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
  bucket: "avatars" | "post-media" | "product-media" | "chat-media" | "verification-documents",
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
 const [repairs,shops]=await Promise.all([listRepairers().catch(()=>[]),supabase.from("shop_profiles").select("user_id,shop_name,shop_avatar_url,banner_url,operating_area").limit(24)])
 const candidates=[
 ...repairs.map(r=>({id:String(r.user_id),role:"Repairer",area:r.service_area||r.profile?.location,photo:r.profile?.avatar_url,name:r.business_name||r.profile?.full_name||r.profile?.username})),
 ...(shops.data||[]).map(r=>({id:String(r.user_id),role:"Vendor",area:r.operating_area,photo:r.shop_avatar_url||r.banner_url,name:r.shop_name}))]
 return visibleMembers([...new Map(candidates.filter(r=>r.name&&r.id).map(r=>[r.id,r])).values()],"id")
}
