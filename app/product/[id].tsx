import {useFocusEffect} from "expo-router"
import {AppState} from "react-native"
import {useCallback} from "react"
import {supabase} from "../../supabase"
import {ContentSkeleton} from "../../components/ContentSkeleton";
import {ListingSummary} from "../../components/ListingDetails"
import {useAddress} from "../../data/buyerInfo";
import {PrivatePrice} from "../../components/PrivatePrice"
import {read,save} from "../../data/device"
import {BestOffer} from "../../components/BestOffer"
import {ProductGallery} from "../../components/ProductGallery"
import {WatchButton} from "../../components/Watching"
import { Modal as GalleryModal, FlatList as GalleryList } from "react-native";
import { Image } from "../../components/DeviceImage";
import A, { FadeInDown, LinearTransition } from "react-native-reanimated";
import { Composer } from "../../components/Composer";
import { BottomSheetTextInput } from "@gorhom/bottom-sheet";
import { AcceptBid } from "../../components/PurchaseSupport";
import { usePreference } from "../../data/paymentPreference";
import { KeyboardDock } from "../../components/Composer";
import { useAuth } from "../../data/AuthContext";
import { useEffect, useState } from "react";
import { FilledIcon as Ionicons } from "../../components/FilledIcon";
import { Pressable, ScrollView } from "../../components/TouchFeedback";
import {
  ActivityIndicator,
  Text,
  View,
  StyleSheet,
  TextInput,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { colors, radius } from "../../constants/theme";
import { IconButton } from "../../components/IconButton";
import { CarouselIndicator } from "../../components/CarouselIndicator";
import {
  productCache,
  addCartItem,
  getProduct,
  placeProductBid,
  subscribeProductBids,
} from "../../data/fixoraRepository";

type Product = {
  listing_details?:Record<string,string>;
  seller_id?: string;
  id: string;
  name: string;
  price: number | string;
  currency?: string;
  image_url?: string;
  image?: string;
  image_urls?: string[];
  seller_name?: string;
  seller?: string;
  seller_profile?: {
    id: string;
    full_name?: string;
    username?: string;
    avatar_url?: string;
    is_verified?: boolean;
  };
  shop_profile?: { shop_name?: string; logo_url?: string };
  category?: string;
  description?: string;
  current_bid?: number;
  bid_count?: number;
  auction_enabled?: boolean;
  listing_type?: string;
  auction_ends_at?: string;
  auction_end_at?: string;
  ends_at?: string;
  specs?: Array<[string, string]>;
  specifications?: Record<string, unknown>;
  stock_quantity?: number | null;
};

function savedProduct(id?:string){
 if(!id)return null;
 return productCache.find(p=>p.id===id) || read<Product[]>("recentListings")?.find(p=>p.id===id) ||
 read<any[]>("watch-list")?.find(w=>w.product===id)?.p || null;
}
export default function ProductDetails() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [product, setProduct] = useState<Product | null>(
    () => savedProduct(id),
  );
  const [loading, setLoading] = useState(true);
  const [actionError, setActionError] = useState("");
  const [adding, setAdding] = useState(false);
  const { session } = useAuth();
  const {value:preference,ready:walletReady}=usePreference();const address=useAddress(!!preference,walletReady);const setup=preference?"/profile/address":"/profile/payments";
  const [bidSheet, showBid] = useState(false);
  const [bidInput, setBidInput] = useState("");
  const [placingBid, setPlacingBid] = useState(false);
  const [countdownNow, setCountdownNow] = useState(Date.now());

  const [zoom, openZoom] = useState<number | null>(null);
  const [slide, turn] = useState(0);

  const { width } = useWindowDimensions();

  useEffect(() => {
    let active = true;
    if (!id) {
      setLoading(false);
      return () => {
        active = false;
      };
    }
    setLoading(true);
    setProduct(savedProduct(id));
    setActionError("");

    getProduct(String(id))
      .then((row) => {
        if (active) setProduct(row as Product | null);
      })
      .catch((reason) => {
        if (active)
          setActionError(
            reason instanceof Error
              ? reason.message
              : "Could not load this product.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  useEffect(()=>{
    if(!product||product.id!==id||!session?.user.id)return
    save("recentListings",[product,...(read<Product[]>("recentListings")||[]).filter(x=>x.id!==id)].slice(0,40),session.user.id)
  },[product,id,session?.user.id])
  useFocusEffect(useCallback(()=>{
    if(!session?.user.id || product?.id!==id || !id || loading)return
    let timer:ReturnType<typeof setTimeout>
    function start(){
      clearTimeout(timer)
      if(AppState.currentState==="active")timer=setTimeout(()=>void supabase.rpc("market_interest",{viewed:id,keyword:null,low_price:null,high_price:null}).then(()=>{}),30000)
    }
    start()
    const subscription=AppState.addEventListener("change",start)
    return ()=>{clearTimeout(timer);subscription.remove()}
  },[product?.id,id,session?.user.id,loading]))
  const related=productCache.filter(x=>x.id!==id&&x.category===product?.category&&x.stock_quantity!==0).slice(0,8)
  const isAuction = Boolean(
    product?.auction_enabled || product?.listing_type === "auction",
  );
  const auctionEndsAt =
    product?.auction_ends_at ||
    product?.auction_end_at ||
    product?.ends_at ||
    "";
  useEffect(() => {
    if (!isAuction || !id) {
      return;
    }
    let active = true;
    const refresh = () =>
      getProduct(String(id))
        .then((row) => {
          if (active) setProduct(row);
        })
        .catch((reason) => {
          if (active)
            setActionError(
              reason instanceof Error
                ? reason.message
                : "Could not load auction bids.",
            );
        });
    const unsubscribe = subscribeProductBids(String(id), () => {
      void refresh();
    });
    const timer = setInterval(() => setCountdownNow(Date.now()), 1000);
    const poll = setInterval(refresh, 15000);
    return () => {
      clearInterval(poll);
      active = false;
      unsubscribe();
      clearInterval(timer);
    };
  }, [id, isAuction]);

  const imageUrls = [
    ...new Set(
      [
        ...(product?.image_urls || []),
        product?.image_url || product?.image || "",
      ].filter(Boolean),
    ),
  ];
  const image = imageUrls[0] || "";
  const category = String(product?.category || "Marketplace");
  const seller =
    product?.seller_profile?.full_name ||
    product?.shop_profile?.shop_name ||
    product?.seller_name ||
    "Seller details unavailable";
  const description =
    product?.description || "The seller has not added a description.";
  const specs: Array<[string, string]> = Array.isArray(product?.specs)
    ? product.specs
    : Object.entries(product?.specifications || {}).map(([key, value]) => [
        key,
        String(value),
      ]);
  const formatPrice = (amount: number) => {
    if (!Number.isFinite(amount)) return "Price on request";
    const currency = String(product?.currency || "GHS");
    try {
      return new Intl.NumberFormat("en-GH", {
        style: "currency",
        currency,
      }).format(amount);
    } catch {
      return `${currency} ${amount.toLocaleString()}`;
    }
  };
  const startingPrice = Number(product?.price) || 0;
  const currentBid = Math.max(startingPrice, Number(product?.current_bid) || 0);
  const formattedPrice = formatPrice(isAuction ? currentBid : startingPrice);
  const auctionEndTime = auctionEndsAt
    ? new Date(auctionEndsAt).getTime()
    : Number.NaN;
  const hasAuctionEnd = Number.isFinite(auctionEndTime);
  const remainingMs = hasAuctionEnd ? auctionEndTime - countdownNow : 0;
  const auctionEnded = hasAuctionEnd && remainingMs <= 0;
  const formatCountdown = (remaining: number) => {
    if (remaining <= 0) return "Ended";
    const seconds = Math.floor(remaining / 1000);
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const rest = seconds % 60;
    return `${days ? `${days}d ` : ""}${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
  };
  const addToBasket = async (buy = false) => {
    if (adding || (session && product?.seller_id === session.user.id)) return;
    if (!session) return router.push("/sign-in" as never);
    if (!product?.id) {
      setActionError("This product is not available to order yet.");
      return;
    }
    if(buy&&(!preference||!address))return router.push(setup as never);setAdding(true);
    setActionError("");
    try {
      await addCartItem(product.id);
      router.push((buy ? "/checkout" : "/cart") as never);
    } catch (reason) {
      setActionError((reason as any)?.message || "Could not add this item.");
    } finally {
      setAdding(false);
    }
  };
  const placeBid = async () => {
    if (!session) return router.push("/sign-in" as never);
    if (!preference||!address) {
      showBid(false);
      return router.push(setup as never);
    }
    const amount = Number(bidInput);
    if (!Number.isFinite(amount) || amount <= currentBid) {
      setActionError(`Enter a bid higher than ${formatPrice(currentBid)}.`);
      return;
    }
    setPlacingBid(true);
    setActionError("");
    try {
      await placeProductBid(String(id), amount);
      showBid(false);
      setBidInput("");
      setProduct((prev) =>
        prev
          ? { ...prev, current_bid: Math.max(amount, prev.current_bid || 0) }
          : prev,
      );
      void getProduct(String(id))
        .then(setProduct)
        .catch(() => {});
    } catch (reason) {
      setActionError((reason as any)?.message || "Could not place your bid.");
    } finally {
      setPlacingBid(false);
    }
  };

  if (loading && !product)
    return (
      <SafeAreaView edges={["top", "bottom"]} style={styles.safe}>
        <IconButton name="chevron-back" onPress={() => router.back()} /><ContentSkeleton kind="detail" count={2}/>
      </SafeAreaView>
    );
  if (!product)
    return (
      <SafeAreaView edges={["top", "bottom"]} style={styles.safe}>
        <View style={styles.content}>
          <IconButton name="chevron-back" onPress={() => router.back()} />
          <Text style={styles.heading}>Product unavailable</Text>
          <Text style={styles.body}>
            {actionError || "This listing may have been removed."}
          </Text>
        </View>
      </SafeAreaView>
    );

  return (
    <SafeAreaView edges={["top", "bottom"]} style={styles.safe}>
      <KeyboardDock style={{ flex: 1 }}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          {zoom !== null && (
            <GalleryModal
              animationType="fade"
              onRequestClose={() => openZoom(null)}
            >
              <View
                style={{
                  flex: 1,
                  backgroundColor: "black",
                  justifyContent: "center",
                }}
              >
                <GalleryList
                  data={imageUrls}
                  initialScrollIndex={zoom}
                  horizontal
                  pagingEnabled
                  showsHorizontalScrollIndicator={false}
                  getItemLayout={(_, index) => ({
                    length: width,
                    offset: index * width,
                    index,
                  })}
                  onScroll={(e) =>
                    turn(Math.round(e.nativeEvent.contentOffset.x / width))
                  }
                  renderItem={({ item }) => (
                    <Image
                      source={{ uri: item }}
                      style={{ width, height: "100%" }}
                      resizeMode="contain"
                    />
                  )}
                />
                <CarouselIndicator
                  count={imageUrls.length}
                  index={slide}
                  style={{
                    position: "absolute",
                    bottom: 40,
                    alignSelf: "center",
                  }}
                />
                <Pressable
                  accessibilityLabel="Close image"
                  onPress={() => openZoom(null)}
                  style={{
                    position: "absolute",
                    top: 48,
                    right: 18,
                    padding: 12,
                    backgroundColor: "#222a",
                    borderRadius: 30,
                  }}
                >
                  <Text style={{ color: "white", fontSize: 20 }}> ✕ </Text>
                </Pressable>
              </View>
            </GalleryModal>
          )}
          <View>
{imageUrls.length ? <ProductGallery key={imageUrls.join('|')} corner={<WatchButton mode="heart" product={product.id} owner={product.seller_id}/>} photos={imageUrls} open={i=>{turn(i);openZoom(i)}}/> : <View style={[styles.imageWrap,styles.imagePlaceholder]}><Ionicons name="cube-outline" size={44}/><WatchButton mode="heart" product={product.id} owner={product.seller_id}/></View>}
<View style={styles.imageHeader}>
              <IconButton name="chevron-back" onPress={() => router.back()} />
              <Pressable
                accessibilityLabel="View cart"
                onPress={() => router.push("/cart" as never)}
                style={styles.iconButton}
              >
                <Ionicons name="bag" size={20} color={colors.ink} />
              </Pressable>
            </View>
          </View>
          <View style={styles.content}>
            <Text style={styles.category}>{category.toUpperCase()}</Text>
            <View style={styles.titleRow}>
              <View style={styles.titleCopy}>
                <View style={{flexDirection:"row",alignItems:"center"}}>
                  <Text style={[styles.name,{flex:1}]}>{product.name}</Text>
                  {session && session.user.id!==product.seller_id && <Pressable accessibilityRole="button" accessibilityLabel="Report product" style={{padding:10}} onPress={()=>router.push({pathname:"/profile/controls",params:{page:"Report a problem",targetType:"product",targetId:product.id}})}>
                    <Ionicons name="flag" size={19} color={colors.muted}/>
                  </Pressable>}
                </View>
                <ListingSummary details={product.listing_details}/>
                {session?.user.id&&session.user.id===product.seller_id&&<Pressable onPress={()=>router.push(("/boost?id="+product.id) as never)} style={{paddingVertical:10}}><Text style={{fontFamily:"JakartaSemi",color:colors.blue}}>Promote product</Text></Pressable>}
                <PrivatePrice key={product.id+session?.user.id} product={product} uid={session?.user.id} ready={!!preference&&!!address} setup={setup}><Text style={styles.price}>{formattedPrice}</Text></PrivatePrice><WatchButton mode="tags" product={product.id} owner={product.seller_id}/>
              </View>
            </View>
            {(isAuction||product.stock_quantity===0)&&<View style={styles.verified}>
              <Ionicons
                name={isAuction ? "hammer-outline" : "storefront-outline"}
                size={16}
                color={colors.blue}
              />
              <Text style={styles.verifiedText}>
                {isAuction
                  ? "Live auction"
                  : "Out of stock"}
              </Text>
            </View>}
            {isAuction && (
              <A.View
                entering={FadeInDown.duration(175)}
                layout={LinearTransition.duration(160)}
                style={styles.auctionCard}
              >
                {session &&
                (product.seller_id || product.seller_profile?.id) ===
                  session.user.id &&
                Number(product.bid_count) > 0 ? (
                  <AcceptBid
                    listing={product.id}
                    amount={currentBid}
                    label={formatPrice(currentBid)}
                    done={() => router.back()}
                  />
                ) : (
                  <Text style={{ marginBottom: 12 }}>
                    Bids are unpaid. Never send money directly to a seller.
                  </Text>
                )}
                <View style={styles.auctionTop}>
                  <View>
                    <Text style={styles.auctionEyebrow}>CURRENT BID</Text>
                    <Text style={styles.auctionPrice}>
                      {formatPrice(currentBid)}
                    </Text>
                  </View>
                  <View style={styles.bidCount}>
                    <Ionicons
                      name="people-outline"
                      size={16}
                      color={colors.blue}
                    />
                    <Text style={styles.bidCountText}>
                      {product.bid_count || 0}{" "}
                      {(product.bid_count || 0) === 1 ? "bid" : "bids"}
                    </Text>
                  </View>
                </View>
                <View style={styles.auctionFooter}>
                  <View style={styles.countdownIcon}>
                    <Ionicons
                      name="time-outline"
                      size={16}
                      color={auctionEnded ? colors.accent : colors.blue}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.countdownLabel}>
                      {auctionEnded
                        ? "Auction ended"
                        : hasAuctionEnd
                          ? "Time remaining"
                          : "Auction end unavailable"}
                    </Text>
                    <Text
                      style={[
                        styles.countdownValue,
                        auctionEnded && { color: colors.accent },
                      ]}
                    >
                      {hasAuctionEnd ? formatCountdown(remainingMs) : "—"}
                    </Text>
                  </View>
                  <Text style={styles.startingBid}>
                    Starts at {formatPrice(startingPrice)}
                  </Text>
                </View>
              </A.View>
            )}
            <View style={styles.sellerRow}>
              {product.seller_profile?.avatar_url ? (
                <Image
                  source={{ uri: product.seller_profile.avatar_url }}
                  style={styles.sellerAvatar}
                />
              ) : (
                <View
                  style={[styles.sellerAvatar, styles.sellerAvatarFallback]}
                >
                  <Text style={styles.sellerInitial}>
                    {String(seller).charAt(0)}
                  </Text>
                </View>
              )}
              <View style={styles.sellerCopy}>
                <Text style={styles.sellerLabel}>SELLER</Text>
                <Text style={styles.sellerName}>{String(seller)}</Text>
              </View>
              {(product.seller_id || product.seller_profile?.id) &&
              session?.user.id !==
                (product.seller_id || product.seller_profile?.id) ? (
                <View
                  style={{
                    flexDirection: "row",
                    width: "100%",
                    gap: 8,
                    marginTop: 14,
                  }}
                >
                  <Pressable
                    onPress={() =>
                      router.push({
                        pathname: "/profile/[id]",
                        params: {
                          id: product.seller_id || product.seller_profile?.id,
                        },
                      } as never)
                    }
                    style={styles.followButton}
                  >
                    <Text style={styles.followText}>View profile</Text>
                  </Pressable>
                  <Pressable
                    onPress={() =>
                      !session
                        ? router.push("/sign-in" as never)
                        : router.push({
                            pathname: "/chat",
                            params: {
                              messageTo:
                                product.seller_id || product.seller_profile?.id,
                            },
                          } as never)
                    }
                    style={styles.followButton}
                  >
                    <Text style={styles.followText}>Message</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
            {!isAuction&&product.stock_quantity!==0&&product.seller_id!==session?.user.id&&<BestOffer key={product.id} item={product} signed={!!session} ready={!!preference&&!!address} setup={setup}/> }<Text style={styles.heading}>About this item</Text>
            <Text style={styles.body}>{description}</Text>
            {!!related.length&&<><Text style={styles.heading}>More like this</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:12}}>
            {related.map(p=><Pressable key={p.id} style={{width:140,gap:6}} onPress={()=>router.push(('/product/'+p.id) as never)}>
            <Image source={{uri:p.image_urls?.[0]}} resizeMode="contain" style={{height:140,width:140,backgroundColor:'#f6f7f9',borderRadius:16}}/>
            <Text numberOfLines={2}>{p.name}</Text><Text style={{fontFamily:'JakartaBold'}}>{p.currency} {p.current_bid||p.price}</Text><WatchButton product={p.id} owner={p.seller_id}/></Pressable>)}
            </ScrollView></>}
            {specs.length ? (
              <>
                <Text style={styles.heading}>Specifications</Text>
                <View style={styles.specGrid}>
                  {specs.map(([label, value]) => (
                    <View key={label} style={styles.spec}>
                      <Text style={styles.specLabel}>{label}</Text>
                      <Text style={styles.specValue}>{value}</Text>
                    </View>
                  ))}
                </View>
              </>
            ) : null}
          </View>
        </ScrollView>
        {!!actionError && (
          <Text
            accessibilityRole="alert"
            style={{ color: "#bc1438", padding: 12, fontSize: 15 }}
          >
            {actionError}
          </Text>
        )}
        {(product.seller_id || product.seller_profile?.id) ===
          session?.user.id && session ? (
          <Pressable
            onPress={() =>
              router.push(("/product/create?edit=" + product.id) as never)
            }
            style={{
              padding: 18,
              backgroundColor: colors.blue,
              margin: 15,
              borderRadius: 26,
            }}
          >
            <Text
              style={{
                textAlign: "center",
                color: "white",
                fontSize: 17,
                fontWeight: "700",
              }}
            >
              Edit listing and stock
            </Text>
          </Pressable>
        ) : isAuction ? (
          <>
            <Pressable
              disabled={auctionEnded || !hasAuctionEnd}
              onPress={() => {
                setActionError("");
                if(!session)return router.push("/sign-in");if(!preference||!address)return router.push(setup as never);showBid(true);
              }}
              style={[
                styles.placeBidButton,
                { margin: 16, opacity: auctionEnded ? 0.55 : 1 },
              ]}
            >
              <Text style={styles.placeBidText}>
                {auctionEnded ? "Auction ended" : "Place a bid"}
              </Text>
            </Pressable>
            {bidSheet && (
              <Composer fit close={() => showBid(false)}>
                <Text
                  style={{
                    fontWeight: "700",
                    fontSize: 20,
                    marginVertical: 14,
                  }}
                >
                  Place a bid
                </Text>
                <Text style={{ fontSize: 15 }}>
                  Current bid · {formatPrice(currentBid)}
                </Text>
                <BottomSheetTextInput
                  style={[
                    styles.bidInput,
                    { flex: undefined, marginVertical: 15, fontSize: 17 },
                  ]}
                  placeholder="Enter a higher amount"
                  keyboardType="decimal-pad"
                  value={bidInput}
                  onChangeText={setBidInput}
                />
                {!!actionError && (
                  <Text style={styles.actionError}>{actionError}</Text>
                )}
                <Pressable
                  disabled={placingBid || auctionEnded}
                  onPress={() => void placeBid()}
                  style={[styles.placeBidButton, { marginVertical: 15 }]}
                >
                  <Text style={styles.placeBidText}>
                    {placingBid
                      ? "Submitting…"
                      : auctionEnded
                        ? "Auction ended"
                        : "Submit bid"}
                  </Text>
                </Pressable>
              </Composer>
            )}
          </>
        ) : (
          <View style={styles.footer}>
            <Pressable
              disabled={adding || product.stock_quantity === 0}
              testID="buy-now-button"
              onPress={() => addToBasket(true)}
              style={styles.buyButton}
            >
              <Text style={styles.buyText}>
                {product.stock_quantity === 0
                  ? "Out of stock"
                  : adding
                    ? "Adding…"
                    : "Checkout"}
              </Text>
              <Text style={styles.buyPrice}>{formattedPrice}</Text>
            </Pressable>
            <Pressable
              disabled={adding || product.stock_quantity === 0}
              testID="add-to-cart-button"
              onPress={() => addToBasket()}
              style={styles.cartButton}
            >
              <Ionicons name="bag-handle-outline" size={18} color="#fff" />
              <Text style={styles.cartText}>
                {product.stock_quantity === 0
                  ? "Sold out"
                  : adding
                    ? "Adding…"
                    : "Add to cart"}
              </Text>
            </Pressable>
          </View>
        )}
      </KeyboardDock>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.card },
  scrollContent: { paddingTop: 10, paddingBottom: 22 },
  imageWrap: { height: 345, backgroundColor: colors.soft },
  image: { width: "100%", height: "100%" },
  imageCarouselDots: { position: "absolute", bottom: 14, alignSelf: "center" },
  imagePlaceholder: { alignItems: "center", justifyContent: "center" },
  imageHeader: {
    position: "absolute",
    top: 16,
    left: 16,
    right: 16,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  iconButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "rgba(255,255,255,.92)",
    alignItems: "center",
    justifyContent: "center",
  },
  iconButtonActive: { backgroundColor: colors.blue },
  content: { padding: 18, paddingTop: 22 },
  category: {
    fontSize: 10,
    fontWeight: "800",
    color: colors.muted,
    letterSpacing: 1.2,
  },
  titleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginTop: 7,
  },
  titleCopy: { flex: 1 },
  name: {
    fontSize: 26,
    fontWeight: "600",
    color: colors.ink,
    letterSpacing: -0.7,
  },
  price: { fontSize: 19, fontWeight: "600", color: colors.ink, marginTop: 5 },
  verified: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 10,
  },
  verifiedText: { fontSize: 12, color: colors.blue, fontWeight: "700" },
  auctionCard: {
    marginTop: 17,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: "#fff",
    padding: 14,
  },
  auctionTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  auctionEyebrow: {
    color: colors.muted,
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 1.1,
  },
  auctionPrice: {
    color: colors.ink,
    fontSize: 23,
    fontWeight: "900",
    marginTop: 4,
  },
  bidCount: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 13,
    backgroundColor: colors.soft,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  bidCountText: { color: colors.ink, fontSize: 11, fontWeight: "800" },
  auctionFooter: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    marginTop: 12,
    paddingTop: 11,
  },
  countdownIcon: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: colors.soft,
    alignItems: "center",
    justifyContent: "center",
  },
  countdownLabel: { color: colors.muted, fontSize: 9 },
  countdownValue: {
    color: colors.ink,
    fontSize: 12,
    fontWeight: "900",
    marginTop: 2,
  },
  startingBid: {
    color: colors.muted,
    fontSize: 9,
    textAlign: "right",
    maxWidth: 100,
  },
  sellerRow: {
    flexWrap: "wrap",
    flexDirection: "row",
    alignItems: "center",
    marginTop: 22,
    paddingVertical: 13,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.line,
  },
  sellerAvatar: { width: 40, height: 40, borderRadius: 20 },
  sellerAvatarFallback: {
    backgroundColor: colors.soft,
    alignItems: "center",
    justifyContent: "center",
  },
  sellerInitial: { fontSize: 16, fontWeight: "800", color: colors.blue },
  sellerCopy: { flex: 1, marginLeft: 10 },
  sellerLabel: {
    fontSize: 12,
    fontWeight: "800",
    color: colors.muted,
    letterSpacing: 1,
  },
  sellerName: {
    fontSize: 14,
    fontWeight: "800",
    color: colors.ink,
    marginTop: 3,
  },
  followButton: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 44,
    borderWidth: 1,
    borderColor: colors.blue,
    borderRadius: 15,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  followText: { color: colors.ink, fontSize: 15, fontWeight: "800" },
  heading: {
    fontSize: 18,
    fontWeight: "800",
    color: colors.ink,
    marginTop: 24,
  },
  body: { fontSize: 14, lineHeight: 21, color: colors.muted, marginTop: 8 },
  specGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 11 },
  spec: {
    width: "48%",
    backgroundColor: colors.soft,
    borderRadius: 12,
    padding: 11,
  },
  specLabel: { color: colors.muted, fontSize: 11 },
  specValue: {
    color: colors.ink,
    fontSize: 13,
    fontWeight: "800",
    marginTop: 4,
  },
  actionError: { color: colors.accent, fontSize: 12, marginTop: 16 },
  footer: {
    marginHorizontal: 18,
    marginBottom: 10,
    padding: 7,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    backgroundColor: "#fff",
    borderRadius: 34,
    borderWidth: 1,
    borderColor: colors.line,
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  buyButton: {
    flex: 1,
    height: 54,
    borderRadius: 27,
    justifyContent: "center",
    paddingHorizontal: 14,
    backgroundColor: "#fff",
  },
  buyText: { color: colors.ink, fontSize: 12, fontWeight: "800" },
  buyPrice: { color: colors.muted, fontSize: 11, marginTop: 2 },
  cartButton: {
    flex: 1.1,
    height: 54,
    borderRadius: 27,
    backgroundColor: colors.blue,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  cartText: { color: "#fff", fontSize: 14, fontWeight: "800" },
  auctionBidFooter: {
    marginHorizontal: 18,
    marginBottom: 10,
    padding: 7,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    backgroundColor: "#fff",
    borderRadius: 34,
    borderWidth: 1,
    borderColor: colors.line,
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  bidInput: {
    flex: 1,
    minWidth: 0,
    height: 50,
    borderRadius: 25,
    paddingHorizontal: 14,
    backgroundColor: colors.soft,
    color: colors.ink,
    fontSize: 13,
  },
  placeBidButton: {
    minWidth: 122,
    height: 50,
    borderRadius: 25,
    backgroundColor: colors.blue,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  placeBidText: { color: "#fff", fontSize: 13, fontWeight: "800" },
  disabled: { opacity: 0.55 },
});
