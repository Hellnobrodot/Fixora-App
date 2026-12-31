import {ContentSkeleton} from "../components/ContentSkeleton";
import {useAuth} from "../data/AuthContext"
import {read,save as snapshot,currentAccount} from "../data/device"
import {useCachedRows} from "../data/screenCache"
import {Image} from "../components/DeviceImage"

import {SellerBalance} from "../components/SellerBalance"
import { FilledIcon as Ionicons } from "../components/FilledIcon";
import * as ImagePicker from "expo-image-picker";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable } from "../components/TouchFeedback";
import { ActivityIndicator,   ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { IconButton } from "../components/IconButton";
import { colors } from "../constants/theme";
import { getMyShopProfile, listMyProducts, listVendorOrders, getPublicMediaUrl, listMyVendorApplications, saveMyShopProfile, setMyProductActive, uploadMediaFromUri } from "../data/fixoraRepository";

export default function VendorShop(){
 const uid=useAuth().session?.user.id;
 return <ShopWorkspace key={uid||"guest"}/>;
}
function ShopWorkspace() {
  const router = useRouter();
  const { section } = useLocalSearchParams<{ section?: string | string[] }>();
  const requestedSection = Array.isArray(section) ? section[0] : section;
  const activeSection: "shop" | "balance" | "products" | "orders" = requestedSection === "balance" || requestedSection === "products" || requestedSection === "orders" ? requestedSection : "shop";
  const screenTitle = activeSection === "shop" ? "Shop" : activeSection === "balance" ? "Balance" : activeSection === "products" ? "Products" : "Orders";
  const uid=currentAccount();
  const [vendor]=useState(()=>{
    const previous=read<any>("vendor");
    const approved=read<any>("seller-summary");
    return previous|| (approved?{application:approved}:undefined);
  });
  const [application, setApplication] = useState<any>(vendor?.application??null);
  const [shopChecked,checked]=useState(!!vendor?.shop);
  const [shop, setShop] = useState<any>(vendor?.shop??null);
  const [products, setProducts, productsReady] = useCachedRows<any>("products");
  const [orders, setOrders, ordersReady] = useCachedRows<any>("vendor-orders");

  const [orderCount, setOrderCount] = useState(vendor?.orderCount??0);
  const [name, setName] = useState(vendor?.name??vendor?.application?.business_name??"");
  const [area, setArea] = useState(vendor?.shop?.operating_area??vendor?.area??vendor?.application?.location??"");
  const [description, setDescription] = useState(vendor?.description??"");
  const [logoUrl, setLogoUrl] = useState(vendor?.shop?.shop_avatar_url??vendor?.logoUrl??"");
  const [bannerUrl, setBannerUrl] = useState(vendor?.bannerUrl??"");
  const [loading, setLoading] = useState(!vendor?.application);
  useEffect(()=>{if(shop||application)snapshot("vendor",{application:application && {id:application.id,business_name:application.business_name,status:application.status,application_type:application.application_type,location:application.location},shop,orderCount,name:shop?.shop_name,area:shop?.operating_area,description:shop?.description,logoUrl:shop?.shop_avatar_url,bannerUrl:shop?.banner_url},uid)},[shop,application,orderCount,uid])
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const dirty=useRef(false);
  const revision=useRef(0);
  const [continueListing,requestListing]=useState(false);
  useFocusEffect(useCallback(() => {
    let active = true;
    const start=revision.current;
    if(activeSection==="products"){
      void listMyProducts().then(rows=>{if(active)setProducts(rows as any[])}).catch(()=>{
        if(active&&!productsReady)setError("Could not refresh products.");
      });
    }
    if(activeSection==="orders"||activeSection==="products"){
      void listVendorOrders().then(rows=>{
        if(active){setOrders(rows);setOrderCount(rows.length)}
      }).catch(()=>{if(active&&!ordersReady&&activeSection==="orders")setError("Could not refresh orders.")});
    }
    void listMyVendorApplications().then((rows:any[])=>{
      if(!active)return;
      const approved=rows.find(row=>["vendor","repairer"].includes(row.application_type)&&row.status==="approved");
      setApplication(approved||rows[0]||null);
      if(approved&&!dirty.current&&start===revision.current){
        setName(current=>current||approved.business_name||"");
        setArea(current=>current||approved.location||"");
      }
    }).catch(()=>{if(active&&!vendor?.application)setError("Could not check vendor approval.")})
      .finally(()=>{if(active)setLoading(false)});
    void getMyShopProfile().then(current=>{
      if(!active||start!==revision.current)return;
      checked(true);
      setShop(current);
      if(current&&!dirty.current){
        setName(current.shop_name);
        setArea(current.operating_area);
        setDescription(current.description||"");
        setLogoUrl(current.shop_avatar_url||"");
        setBannerUrl(current.banner_url||"");
      }
    }).catch(()=>{if(active&&!vendor?.shop)setError("Could not refresh shop details.")});
    return () => { active = false; };
  }, [uid,activeSection]));


  const now = new Date();
  const weekStart = new Date(now); weekStart.setHours(0, 0, 0, 0); weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const yearStart = new Date(now.getFullYear(), 0, 1);
  const countOrdersSince = (from: Date) => orders.filter(order => { const timestamp = new Date(order.created_at || "").getTime(); return Number.isFinite(timestamp) && timestamp >= from.getTime(); }).length;

  const approved = String(application?.status || application?.application_status || application?.review_status || "").toLowerCase() === "approved";
  const pickShopImage = async (kind: "logo" | "banner") => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) { setError("Allow photo access to update your shop images."); return; }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: kind === "logo" ? [1, 1] : [16, 7], quality: 0.85 });
    if (result.canceled || !result.assets[0]) return;
    setSaving(true); setError("");
    try {
      const asset = result.assets[0];
      const ext = asset.fileName?.split(".").pop()?.toLowerCase() || "jpg";
      const uploaded = await uploadMediaFromUri("product-media", `shops/${kind}-${Date.now()}.${ext}`, asset.uri, asset.mimeType || "image/jpeg");
      const url = getPublicMediaUrl("product-media", uploaded.path);
      dirty.current=true;
      if (kind === "logo") setLogoUrl(url); else setBannerUrl(url);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not upload the image.");
    } finally { setSaving(false); }
  };

  const saveShop = async () => {
    if (!name.trim()) { setError("Enter a shop name."); return; }
    setSaving(true); setError("");
    try {
      const saved = await saveMyShopProfile({ shop_name: name.trim(), operating_area: area.trim(), description: description.trim(), shop_avatar_url: logoUrl, banner_url: bannerUrl });
      revision.current++;
      dirty.current=false;
      checked(true);
      setShop(saved);
      if(continueListing){
        requestListing(false);
        router.setParams({section:"products"});
        router.push("/product/create" as never);
      } else setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save your shop.");
    } finally { setSaving(false); }
  };

  const toggleProductListing = async (product: any) => {
    try {
      const updated = await setMyProductActive(product.id, !product.is_active);
      setProducts(current => current.map(row => row.id === updated.id ? updated : row));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update this listing.");
    }
  };

  const addProduct = () => {
    if (shopChecked && !shop?.id) {
      requestListing(true);
      router.setParams({section:"shop"});
      return;
    }
    router.push("/product/create" as never);
  };

  if (loading) return <SafeAreaView style={styles.safe}><IconButton name="chevron-back" onPress={() => router.back()} /><ContentSkeleton kind="profile" count={2}/></SafeAreaView>;
  if (!approved) return <SafeAreaView style={styles.safe}><View style={styles.content}><View style={styles.header}><IconButton name="chevron-back" onPress={() => router.back()} /><Text style={styles.title}>Shop</Text><View style={{width:44}}/></View><View style={styles.notice}><Ionicons name="time-outline" size={30} color={colors.blue} /><Text style={styles.heading}>{error ? "Shop details unavailable" : "Vendor approval required"}</Text><Text style={styles.copy}>{error || (application?.status || application?.application_status ? "Your application is still being reviewed." : "You can set up your shop after Brelap approves your vendor application.")}</Text><Pressable onPress={() => router.push("/profile/join" as never)} style={styles.primary}><Text style={styles.primaryText}>View application</Text></Pressable></View></View></SafeAreaView>;

  const orderRows = orders.map(order => <Pressable onPress={()=>router.push(("/parcel?id="+order.id) as never)} key={order.id} style={styles.orderRow}>
    <View style={styles.orderIcon}><Ionicons name="bag-check-outline" size={17} color={colors.ink} /></View>
    <View style={{ flex: 1 }}><Text style={styles.productName}>{order.order_number || "Order"}</Text><Text style={styles.copy} numberOfLines={1}>{order.items?.map((item: any) => item.product_name).join(", ") || "Product order"}</Text></View>
    <Text style={styles.orderStatus}>{String(order.status || "new").replace(/_/g, " ")}</Text>
  </Pressable>);
  const addProductButton = <Pressable onPress={addProduct} style={({ pressed }) => [styles.addProductHero, pressed && styles.pressed]}>
    <View style={styles.addProductIcon}><Ionicons name="add" size={22} color="#fff" /></View><View style={{ flex: 1 }}><Text style={styles.addProductTitle}>Add product</Text><Text style={styles.addProductCopy}>{shop?.id ? "Create a fixed-price or auction listing" : shopChecked ? "Save your shop profile to start listing" : "Shop and listing details"}</Text></View>
  </Pressable>;

  return <SafeAreaView style={styles.safe}>
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.header}><IconButton name="chevron-back" onPress={() => router.back()} /><Text style={styles.title}>{screenTitle}</Text><View style={{width:44}}/></View>
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      {activeSection === "balance" ? <SellerBalance shop={name || application?.business_name || "Seller"}/> : activeSection === "orders" ? !ordersReady && !error ? <ContentSkeleton kind="cards"/> : <View style={styles.activitySection}>
        <View style={styles.activityHeading}><Text style={styles.heading}>Order activity</Text><Text style={styles.copy}>{orderCount} orders</Text></View>
        <View style={styles.periodGrid}>{[["This week", countOrdersSince(weekStart)], ["This month", countOrdersSince(monthStart)], ["This year", countOrdersSince(yearStart)]].map(([label, value]) => <View key={String(label)} style={styles.periodCard}><Text style={styles.periodValue}>{value}</Text><Text style={styles.periodLabel}>{label}</Text></View>)}</View>
        <Text style={styles.sourceNote}>Order source is not stored in the current order data.</Text>
        {orderRows.length ? orderRows : <Text style={styles.empty}>No order activity yet.</Text>}
      </View> : activeSection === "products" ? <>
        {addProductButton}
        {!productsReady && !error ? <ContentSkeleton/> : <>
        <View style={styles.dashboardGrid}><View style={styles.metricTile}><View style={styles.metricIcon}><Ionicons name="cube-outline" size={17} color={colors.ink} /></View><Text style={styles.metricLabel}>Products</Text><Text style={styles.metricValue}>{products.length}</Text><Text style={styles.metricHint}>{products.filter(item => item.is_active).length} published</Text></View><View style={styles.metricTile}><View style={styles.metricIcon}><Ionicons name="receipt-outline" size={17} color={colors.ink} /></View><Text style={styles.metricLabel}>Orders</Text><Text style={styles.metricValue}>{orderCount}</Text><Text style={styles.metricHint}>From your listings</Text></View></View>
        <View style={styles.sectionHead}><View><Text style={styles.heading}>Your products</Text><Text style={styles.copy}>Listings go dormant after 30 days. Renew within the next 30 days to keep them in your shop.</Text></View><Text style={styles.productCount}>{products.length} total</Text></View>
        {products.map(product => <Pressable key={product.id} onPress={() => router.push(`/product/${product.id}` as never)} style={styles.productRow}>
          {product.image_urls?.[0] ? <Image source={{ uri: product.image_urls[0] }} style={styles.productImage} /> : <View style={[styles.productImage, styles.bannerPlaceholder]}><Ionicons name="cube-outline" size={20} color={colors.muted} /></View>}
          <View style={{ flex: 1 }}><Text style={styles.productName}>{product.name}</Text><Text style={styles.copy}>GHS {product.price} · {product.auction_enabled ? "Auction" : "Fixed price"}{product.dormant_at ? "\nDormant · Renew by "+new Date(Date.parse(product.dormant_at)+2592000000).toLocaleDateString() : ""}</Text></View>
          <View style={styles.productActions}><Pressable onPress={event => { event.stopPropagation(); router.push({ pathname: "/product/create", params: { edit: String(product.id) } } as never); }} hitSlop={8} style={styles.editButton}><Text style={styles.editButtonText}>Edit</Text></Pressable><Pressable onPress={event => { event.stopPropagation(); void toggleProductListing(product); }} hitSlop={8} style={[styles.listingButton, product.is_active && styles.listingButtonLive]}><Text style={[styles.listingText, product.is_active && styles.listingTextLive]}>{product.is_active ? "Live" : product.dormant_at ? "Renew" : "Paused"}</Text></Pressable></View>
        </Pressable>)}
        {!products.length && <Text style={styles.empty}>No products yet. Add your first listing.</Text>}
        </>}
      </> : <>
        <Pressable onPress={() => void pickShopImage("banner")} style={styles.banner}>{bannerUrl ? <Image source={{ uri: bannerUrl }} style={StyleSheet.absoluteFill} /> : <View style={styles.bannerPlaceholder}><Ionicons name="image-outline" size={28} color={colors.muted} /><Text style={styles.small}>Add a shop banner</Text></View>}<View style={styles.editBadge}><Ionicons name="camera-outline" size={16} color="#fff" /></View></Pressable>
        <View style={styles.logoRow}><Pressable onPress={() => void pickShopImage("logo")} style={styles.logo}>{logoUrl ? <Image source={{ uri: logoUrl }} style={styles.logoImage} /> : <Ionicons name="storefront-outline" size={27} color={colors.muted} />}</Pressable><View style={{ flex: 1 }}><Text style={styles.heading}>{name || "New shop"}</Text><Text style={styles.copy}>{area || "Add your operating area"}</Text></View></View>
        <Text style={styles.label}>Shop name</Text><TextInput value={name} onChangeText={text=>{dirty.current=true;setName(text)}} placeholder="Your shop name" style={styles.input} />
        <Text style={styles.label}>Operating area</Text><TextInput value={area} onChangeText={text=>{dirty.current=true;setArea(text)}} placeholder="e.g. Osu, Accra" style={styles.input} />
        <Text style={styles.label}>Description</Text><TextInput value={description} onChangeText={text=>{dirty.current=true;setDescription(text)}} placeholder="What customers can find at your shop" style={[styles.input, styles.multiline]} multiline textAlignVertical="top" />
        <Pressable disabled={saving} onPress={() => void saveShop()} style={[styles.primary, saving && styles.disabled]}><Text style={styles.primaryText}>{saving ? "Saving…" : continueListing ? "Save and add product" : shop ? "Save shop profile" : "Create shop profile"}</Text></Pressable>
      </>}
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.card },
  content: { padding: 18, paddingBottom: 38 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 16 },
  title: { color: colors.ink, fontSize: 19, fontWeight: "800" },
  spacer: { width: 42 },
  addProductHero: { minHeight: 62, borderRadius: 16, backgroundColor: colors.blue, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 13 },
  addProductIcon: { width: 40, height: 40, borderRadius: 14, backgroundColor: "rgba(255,255,255,.2)", alignItems: "center", justifyContent: "center" },
  addProductTitle: { color: "#fff", fontSize: 15, fontWeight: "800" },
  addProductCopy: { color: "rgba(255,255,255,.82)", fontSize: 11, marginTop: 3 },
  pressed: { opacity: 0.82 },
  dashboardGrid: { flexDirection: "row", gap: 10, marginBottom: 14 },
  metricTile: { flex: 1, minHeight: 98, padding: 10, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: "#fff" },
  metricIcon: { width: 30, height: 30, borderRadius: 10, backgroundColor: colors.soft, alignItems: "center", justifyContent: "center", marginBottom: 7 },
  metricLabel: { color: colors.muted, fontSize: 10, fontWeight: "700" },
  metricValue: { color: colors.ink, fontSize: 20, fontWeight: "900", marginTop: 3 },
  metricValueUnavailable: { color: colors.muted, fontSize: 13, fontWeight: "800", marginTop: 7 },
  balanceCard: { borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: "#fff", padding: 16, marginBottom: 12 },
  balanceHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  balanceEyebrow: { color: colors.muted, fontSize: 10, fontWeight: "800", letterSpacing: 1 },
  balanceAmount: { color: colors.ink, fontSize: 22, fontWeight: "800", marginTop: 6 },
  balanceOwner: { color: colors.ink, fontSize: 13, fontWeight: "700", marginTop: 12 },
  balanceNote: { color: colors.muted, fontSize: 11, lineHeight: 16, marginTop: 4 },
  withdrawButton: { height: 40, borderRadius: 12, backgroundColor: colors.soft, alignItems: "center", justifyContent: "center", marginTop: 12 },
  withdrawText: { color: colors.muted, fontSize: 12, fontWeight: "800" },
  periodGrid: { flexDirection: "row", gap: 8, marginTop: 12 },
  periodCard: { flex: 1, backgroundColor: colors.soft, borderRadius: 12, paddingVertical: 9, paddingHorizontal: 8 },
  periodValue: { color: colors.ink, fontSize: 16, fontWeight: "800" },
  periodLabel: { color: colors.muted, fontSize: 10, marginTop: 3 },
  sourceNote: { color: colors.muted, fontSize: 10, marginTop: 9 },
  metricHint: { color: colors.muted, fontSize: 9, marginTop: 3 },
  activitySection: { borderRadius: 17, borderWidth: 1, borderColor: colors.line, padding: 13, marginBottom: 15, backgroundColor: "#fff" },
  activityHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 4 },
  orderRow: { minHeight: 55, flexDirection: "row", alignItems: "center", gap: 9, borderTopWidth: 1, borderTopColor: colors.line, paddingVertical: 7 },
  orderIcon: { width: 32, height: 32, borderRadius: 11, backgroundColor: colors.soft, alignItems: "center", justifyContent: "center" },
  orderStatus: { maxWidth: 85, color: colors.ink, fontSize: 10, fontWeight: "800", textTransform: "capitalize" },
  banner: { height: 145, borderRadius: 18, overflow: "hidden", backgroundColor: colors.soft, alignItems: "center", justifyContent: "center" },
  bannerPlaceholder: { alignItems: "center", justifyContent: "center", gap: 6 },
  editBadge: { position: "absolute", right: 10, bottom: 10, width: 32, height: 32, borderRadius: 16, backgroundColor: colors.blue, alignItems: "center", justifyContent: "center" },
  logoRow: { flexDirection: "row", alignItems: "center", gap: 13, marginVertical: 18 },
  logo: { width: 64, height: 64, borderRadius: 18, backgroundColor: colors.soft, borderWidth: 3, borderColor: colors.card, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  logoImage: { width: "100%", height: "100%" },
  heading: { color: colors.ink, fontSize: 17, fontWeight: "800" },
  copy: { color: colors.muted, fontSize: 12, marginTop: 4 },
  label: { color: colors.ink, fontSize: 12, fontWeight: "700", marginTop: 14, marginBottom: 6 },
  input: { minHeight: 48, borderRadius: 12, backgroundColor: "#f4f6f8", paddingHorizontal: 13, color: colors.ink, borderWidth: 1, borderColor: colors.line },
  multiline: { minHeight: 90, paddingTop: 12 },
  primary: { paddingHorizontal:22,paddingVertical:14,maxWidth:"100%",minHeight: 50, borderRadius: 14, backgroundColor: colors.blue, alignItems: "center", justifyContent: "center", marginTop: 18 },
  primaryText: {textAlign:"center",flexShrink:1, color: "#fff", fontSize: 14, fontWeight: "800" },
  disabled: { opacity: 0.6 },
  sectionHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 28, marginBottom: 12 },
  productRow: { minHeight: 72, flexDirection: "row", alignItems: "center", gap: 12, borderBottomWidth: 1, borderBottomColor: colors.line, paddingVertical: 10 },
  productImage: { width: 54, height: 54, borderRadius: 11, backgroundColor: colors.soft },
  productName: { color: colors.ink, fontSize: 13, fontWeight: "700" },
  productCount: { color: colors.ink, fontSize: 11, fontWeight: "800" },
  productActions: { alignItems: "flex-end", gap: 6 },
  editButton: { borderRadius: 11, backgroundColor: colors.soft, paddingHorizontal: 11, paddingVertical: 6 },
  editButtonText: { color: colors.ink, fontSize: 10, fontWeight: "800" },
  listingButton: { borderRadius: 12, backgroundColor: colors.soft, paddingHorizontal: 10, paddingVertical: 7 },
  listingButtonLive: { backgroundColor: "#e9f7ef" },
  listingText: { color: colors.muted, fontSize: 10, fontWeight: "800" },
  listingTextLive: { color: colors.green },
  empty: { color: colors.muted, fontSize: 13, paddingVertical: 16 },
  inboxNote: { color: colors.muted, fontSize: 11, textAlign: "center", marginTop: 24 },
  notice: { alignItems: "center", padding: 22, marginTop: 52, borderRadius: 18, backgroundColor: colors.soft },
  error: { color: "#c93636", fontSize: 12, marginTop: 12 },
  small: { color: colors.muted, fontSize: 11 },
});
