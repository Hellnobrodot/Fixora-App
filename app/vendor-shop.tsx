import { CardBackdrop } from "../components/CardBackdrop";
import {ShopMenu} from "../components/ShopMenu"
import {read,save as snapshot,currentAccount} from "../data/device"
import {useCachedRows} from "../data/screenCache"
import {Image} from "../components/DeviceImage"
import {Dialog as Alert} from "../components/Dialogs"
import {SellerBalance} from "../components/SellerBalance"
import { FilledIcon as Ionicons } from "../components/FilledIcon";
import * as ImagePicker from "expo-image-picker";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable } from "../components/TouchFeedback";
import { ActivityIndicator,   ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { IconButton } from "../components/IconButton";
import { colors } from "../constants/theme";
import { getMyShopProfile, getMyVendorDashboardData, getPublicMediaUrl, listMyVendorApplications, saveMyShopProfile, setMyProductActive, uploadMediaFromUri } from "../data/fixoraRepository";

export default function VendorShop() {
  const router = useRouter();
  const { section } = useLocalSearchParams<{ section?: string | string[] }>();
  const requestedSection = Array.isArray(section) ? section[0] : section;
  const activeSection: "shop" | "balance" | "products" | "orders" = requestedSection === "balance" || requestedSection === "products" || requestedSection === "orders" ? requestedSection : "shop";
  const screenTitle = activeSection === "shop" ? "Shop" : activeSection === "balance" ? "Balance" : activeSection === "products" ? "Products" : "Orders";
  const uid=currentAccount(), vendor=read<any>("vendor");
  const [application, setApplication] = useState<any>(vendor?.application??null);
  const [shop, setShop] = useState<any>(vendor?.shop??null);
  const [products, setProducts,cached] = useCachedRows<any>("products");
  const [orders, setOrders] = useCachedRows<any>("vendor-orders");

  const [orderCount, setOrderCount] = useState(vendor?.orderCount??0);
  const [name, setName] = useState(vendor?.name??"");
  const [area, setArea] = useState(vendor?.area??"");
  const [description, setDescription] = useState(vendor?.description??"");
  const [logoUrl, setLogoUrl] = useState(vendor?.logoUrl??"");
  const [bannerUrl, setBannerUrl] = useState(vendor?.bannerUrl??"");
  const [loading, setLoading] = useState(!cached);
  useEffect(()=>{if(shop||application)snapshot("vendor",{application,shop,orderCount,name:shop?.shop_name,area:shop?.location,description:shop?.description,logoUrl:shop?.logo_url,bannerUrl:shop?.banner_url},uid)},[shop,application,orderCount,uid])
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.allSettled([listMyVendorApplications(), getMyShopProfile(), getMyVendorDashboardData()])
      .then(([applicationsResult, shopResult, dashboardResult]) => {
        if (!active) return;
        if (applicationsResult.status === "fulfilled") {
          const rows = applicationsResult.value as any[];
          const approvedApplication = rows.find(row => row.application_type === "vendor" && String(row.status || row.application_status || row.review_status || "").toLowerCase() === "approved");
          setApplication(approvedApplication || rows[0] || null);
          if (approvedApplication) {
            setName(current => current || approvedApplication.business_name || "");
            setArea(current => current || approvedApplication.location || "");
          }
        } else setError("Could not check vendor approval. Please try again.");
        if (shopResult.status === "fulfilled") {
          const currentShop = shopResult.value; setShop(currentShop);
          setName(currentShop?.shop_name || ""); setArea(currentShop?.location || "");
          setDescription(currentShop?.description || ""); setLogoUrl(currentShop?.logo_url || ""); setBannerUrl(currentShop?.banner_url || "");
        } else setError("Could not load shop details.");
        if (dashboardResult.status === "fulfilled") {
          const dashboard = dashboardResult.value; setProducts(dashboard.products as any[]); setOrders(dashboard.orders as any[]); setOrderCount(dashboard.orderCount);
        } else setError("Could not load your product and order data.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);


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
      if (kind === "logo") setLogoUrl(url); else setBannerUrl(url);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not upload the image.");
    } finally { setSaving(false); }
  };

  const saveShop = async () => {
    if (!name.trim()) { setError("Enter a shop name."); return; }
    setSaving(true); setError("");
    try {
      const saved = await saveMyShopProfile({ shop_name: name.trim(), location: area.trim(), description: description.trim(), logo_url: logoUrl, banner_url: bannerUrl });
      setShop(saved);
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
    if (!shop?.id) {
      Alert.alert("Set up your shop first", "Save your shop profile before creating a product listing.");
      return;
    }
    router.push("/product/create" as never);
  };

  if (loading) return <SafeAreaView style={styles.safe}><ActivityIndicator color={colors.blue} style={{ marginTop: 50 }} /></SafeAreaView>;
  if (!approved) return <SafeAreaView style={styles.safe}><View style={styles.content}><View style={styles.header}><IconButton name="chevron-back" onPress={() => router.back()} /><Text style={styles.title}>Shop</Text><ShopMenu/></View><View style={styles.notice}><Ionicons name="time-outline" size={30} color={colors.blue} /><Text style={styles.heading}>{error ? "Shop details unavailable" : "Vendor approval required"}</Text><Text style={styles.copy}>{error || (application?.status || application?.application_status ? "Your application is still being reviewed." : "You can set up your shop after Fixora approves your vendor application.")}</Text><Pressable onPress={() => router.push("/profile/join" as never)} style={styles.primary}><Text style={styles.primaryText}>View application</Text></Pressable></View></View></SafeAreaView>;

  const orderRows = orders.map(order => <Pressable onPress={()=>router.push(("/parcel?id="+order.id) as never)} key={order.id} style={styles.orderRow}>
    <View style={styles.orderIcon}><Ionicons name="bag-check-outline" size={17} color={colors.ink} /></View>
    <View style={{ flex: 1 }}><Text style={styles.productName}>{order.order_number || "Order"}</Text><Text style={styles.copy} numberOfLines={1}>{order.items?.map((item: any) => item.product_name).join(", ") || "Product order"}</Text></View>
    <Text style={styles.orderStatus}>{String(order.status || "new").replace(/_/g, " ")}</Text>
  </Pressable>);
  const addProductButton = <Pressable onPress={addProduct} style={({ pressed }) => [styles.addProductHero, pressed && styles.pressed]}><CardBackdrop radius={16} pattern="glass" strength={0.14} />
    <View style={styles.addProductIcon}><Ionicons name="add" size={22} color="#fff" /></View><View style={{ flex: 1 }}><Text style={styles.addProductTitle}>Add product</Text><Text style={styles.addProductCopy}>{shop?.id ? "Create a fixed-price or auction listing" : "Save your shop profile to start listing"}</Text></View>
  </Pressable>;

  return <SafeAreaView style={styles.safe}>
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.header}><IconButton name="chevron-back" onPress={() => router.back()} /><Text style={styles.title}>{screenTitle}</Text><ShopMenu/></View>
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      {activeSection === "balance" ? <SellerBalance shop={name || application?.business_name || "Seller"}/> : activeSection === "orders" ? <View style={styles.activitySection}><CardBackdrop radius={17} pattern="silk" strength={0.29} />
        <View style={styles.activityHeading}><Text style={styles.heading}>Order activity</Text><Text style={styles.copy}>{orderCount} orders</Text></View>
        <View style={styles.periodGrid}>{[["This week", countOrdersSince(weekStart)], ["This month", countOrdersSince(monthStart)], ["This year", countOrdersSince(yearStart)]].map(([label, value]) => <View key={String(label)} style={styles.periodCard}><CardBackdrop radius={12} pattern="orbit" strength={0.29} /><Text style={styles.periodValue}>{value}</Text><Text style={styles.periodLabel}>{label}</Text></View>)}</View>
        <Text style={styles.sourceNote}>Order source is not stored in the current order data.</Text>
        {orderRows.length ? orderRows : <Text style={styles.empty}>No order activity yet.</Text>}
      </View> : activeSection === "products" ? <>
        {addProductButton}
        <View style={styles.dashboardGrid}><View style={styles.metricTile}><CardBackdrop radius={16} pattern="ribbon" strength={0.18} /><View style={styles.metricIcon}><Ionicons name="cube-outline" size={17} color={colors.ink} /></View><Text style={styles.metricLabel}>Products</Text><Text style={styles.metricValue}>{products.length}</Text><Text style={styles.metricHint}>{products.filter(item => item.is_active).length} published</Text></View><View style={styles.metricTile}><CardBackdrop radius={16} pattern="glass" strength={0.29} /><View style={styles.metricIcon}><Ionicons name="receipt-outline" size={17} color={colors.ink} /></View><Text style={styles.metricLabel}>Orders</Text><Text style={styles.metricValue}>{orderCount}</Text><Text style={styles.metricHint}>From your listings</Text></View></View>
        <View style={styles.sectionHead}><View><Text style={styles.heading}>Your products</Text><Text style={styles.copy}>Manage your marketplace listings.</Text></View><Text style={styles.productCount}>{products.length} total</Text></View>
        {products.map(product => <Pressable key={product.id} onPress={() => router.push(`/product/${product.id}` as never)} style={styles.productRow}>
          {product.image_urls?.[0] ? <Image source={{ uri: product.image_urls[0] }} style={styles.productImage} /> : <View style={[styles.productImage, styles.bannerPlaceholder]}><Ionicons name="cube-outline" size={20} color={colors.muted} /></View>}
          <View style={{ flex: 1 }}><Text style={styles.productName}>{product.name}</Text><Text style={styles.copy}>GHS {product.price} · {product.auction_enabled ? "Auction" : "Fixed price"}</Text></View>
          <View style={styles.productActions}><Pressable onPress={event => { event.stopPropagation(); router.push({ pathname: "/product/create", params: { edit: String(product.id) } } as never); }} hitSlop={8} style={styles.editButton}><Text style={styles.editButtonText}>Edit</Text></Pressable><Pressable onPress={event => { event.stopPropagation(); void toggleProductListing(product); }} hitSlop={8} style={[styles.listingButton, product.is_active && styles.listingButtonLive]}><Text style={[styles.listingText, product.is_active && styles.listingTextLive]}>{product.is_active ? "Live" : "Paused"}</Text></Pressable></View>
        </Pressable>)}
        {!products.length && <Text style={styles.empty}>No products yet. Add your first listing.</Text>}
      </> : <>
        <Pressable onPress={() => void pickShopImage("banner")} style={styles.banner}>{bannerUrl ? <Image source={{ uri: bannerUrl }} style={StyleSheet.absoluteFill} /> : <View style={styles.bannerPlaceholder}><Ionicons name="image-outline" size={28} color={colors.muted} /><Text style={styles.small}>Add a shop banner</Text></View>}<View style={styles.editBadge}><Ionicons name="camera-outline" size={16} color="#fff" /></View></Pressable>
        <View style={styles.logoRow}><Pressable onPress={() => void pickShopImage("logo")} style={styles.logo}>{logoUrl ? <Image source={{ uri: logoUrl }} style={styles.logoImage} /> : <Ionicons name="storefront-outline" size={27} color={colors.muted} />}</Pressable><View style={{ flex: 1 }}><Text style={styles.heading}>{name || "New shop"}</Text><Text style={styles.copy}>{area || "Add your operating area"}</Text></View></View>
        <Text style={styles.label}>Shop name</Text><TextInput value={name} onChangeText={setName} placeholder="Your shop name" style={styles.input} />
        <Text style={styles.label}>Operating area</Text><TextInput value={area} onChangeText={setArea} placeholder="e.g. Osu, Accra" style={styles.input} />
        <Text style={styles.label}>Description</Text><TextInput value={description} onChangeText={setDescription} placeholder="What customers can find at your shop" style={[styles.input, styles.multiline]} multiline textAlignVertical="top" />
        <Pressable disabled={saving} onPress={() => void saveShop()} style={[styles.primary, saving && styles.disabled]}><Text style={styles.primaryText}>{saving ? "Saving…" : shop ? "Save shop profile" : "Create shop profile"}</Text></Pressable>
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
