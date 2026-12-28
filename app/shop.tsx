import { canManageShop, matchesBrand } from "../components/shopFilters";
import { useFocusEffect } from "expo-router";
import { useAuth } from "../data/AuthContext";
import { useCallback, useEffect, useRef, useState } from "react";
import { FilledIcon as Ionicons } from "../components/FilledIcon";
import {
  TextInput,
  ActivityIndicator,
  Animated,
  ScrollView,
  Text,
  View,
  StyleSheet,
  Image,
  Pressable,
  useWindowDimensions,
} from "react-native";
import Svg, { Circle, ClipPath, Defs, G, Path } from "react-native-svg";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, radius } from "../constants/theme";
import { IconButton } from "../components/IconButton";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  getMyShopProfile,
  listMyVendorApplications,
  listProducts,
} from "../data/fixoraRepository";

type Product = {
  id?: string;
  name: string;
  price: number | string;
  currency?: string;
  image_url?: string;
  image?: string;
  image_urls?: string[];
  brand?: string;
  category?: string;
  stock_quantity?: number | null;
  seller_name?: string;
  seller_profile?: {
    full_name?: string;
    username?: string;
    is_verified?: boolean;
  };
};
type Brand = { label: string; mark: string; tone: string };
type Category = {
  id: string;
  title: string;
  kicker: string;
  copy: string;
  tone: string;
  brands: Brand[];
};

const categories: Category[] = [
  {
    id: "phones",
    title: "Mobile Phones",
    kicker: "FIND YOUR NEXT DEVICE",
    copy: "Quality phones from trusted sellers.",
    tone: "#244B98",
    brands: [
      { label: "Apple", mark: "apple", tone: "#2D6BDA" },
      { label: "Samsung", mark: "SAMSUNG", tone: "#174B9B" },
      { label: "Google", mark: "G", tone: "#D5A32C" },
      { label: "Other Brands", mark: "A", tone: "#2B9A71" },
    ],
  },
  {
    id: "tablets",
    title: "Tablets",
    kicker: "WORK. CREATE. PLAY.",
    copy: "Big screens, easy to carry.",
    tone: "#D5A32C",
    brands: [
      { label: "iPad", mark: "apple", tone: "#2D6BDA" },
      { label: "Galaxy Tab", mark: "SAMSUNG", tone: "#174B9B" },
      { label: "Android", mark: "A", tone: "#2B9A71" },
    ],
  },
  {
    id: "computers",
    title: "Laptops & Computers",
    kicker: "POWER YOUR WORK",
    copy: "Ready for every big idea.",
    tone: "#315B58",
    brands: [
      { label: "MacBook", mark: "apple", tone: "#2D6BDA" },
      { label: "Windows", mark: "W", tone: "#2088D8" },
      { label: "Gaming", mark: "G", tone: "#7B4CC5" },
    ],
  },
  {
    id: "parts",
    title: "Repair Parts",
    kicker: "BUILT FOR REPAIRERS",
    copy: "Quality parts for every fix.",
    tone: "#4A477F",
    brands: [
      { label: "Displays", mark: "▣", tone: "#2D6BDA" },
      { label: "Batteries", mark: "▰", tone: "#2B9A71" },
      { label: "Boards", mark: "▦", tone: "#D5A32C" },
    ],
  },
  {
    id: "tools",
    title: "Tools & Equipment",
    kicker: "WORK WITH CONFIDENCE",
    copy: "The tools behind better repairs.",
    tone: "#B45639",
    brands: [
      { label: "Screwdrivers", mark: "✣", tone: "#2D6BDA" },
      { label: "Soldering", mark: "⌁", tone: "#B45639" },
      { label: "Testing", mark: "＋", tone: "#2B9A71" },
    ],
  },
  {
    id: "accessories",
    title: "Accessories",
    kicker: "COMPLETE YOUR SETUP",
    copy: "Smart add-ons for every device.",
    tone: "#416A91",
    brands: [
      { label: "Audio", mark: "♫", tone: "#2D6BDA" },
      { label: "Chargers", mark: "ϟ", tone: "#D5A32C" },
      { label: "Cases", mark: "▢", tone: "#4A477F" },
    ],
  },
];

const heroPath =
  "M28 0 C12 0 0 12 0 28 L0 174 C0 195 13 208 23 208 L91 208 C119 208 113 177 145 177 L255 177 C287 177 281 208 309 208 L365 208 C387 208 400 195 400 174 L400 28 C400 12 388 0 372 0 Z";
const heroAccent =
  "M0 190 C25 171 57 164 91 170 C122 176 150 191 181 193 C222 196 252 171 292 167 C339 162 374 174 400 190 L400 220 L0 220 Z";
const filterPath =
  "M22 1 C10 1 1 10 1 22 C1 34 10 43 22 43 C31 43 37 38 42 32 C45 28 48 28 55 28 C58 28 59 31 61 34 C63 37 67 39 73 39 H124 C135 39 143 32 143 22 C143 12 135 5 124 5 H73 C67 5 63 7 61 10 C59 13 58 16 55 16 C48 16 45 16 42 12 C37 6 31 1 22 1 Z";
const brandStep = 156;

function HeroShape({
  tone,
  id,
  width,
}: {
  tone: string;
  id: string;
  width: number;
}) {
  return (
    <Svg
      width={width}
      height={220}
      viewBox="0 0 400 220"
      preserveAspectRatio="none"
      style={s.heroSvg}
    >
      <Defs>
        <ClipPath id={id}>
          <Path d={heroPath} />
        </ClipPath>
      </Defs>
      <Path d={heroPath} fill={tone} />
      <G clipPath={"url(#" + id + ")"}>
        <Path d={heroAccent} fill="rgba(255,255,255,0.14)" />
      </G>
    </Svg>
  );
}

function BrandFilterShape({
  brand,
  active,
}: {
  brand: Brand;
  active: boolean;
}) {
  const fill = active ? "#2D6BDA" : "transparent";
  const stroke = active ? "#2D6BDA" : "#D8D8D8";
  return (
    <View style={s.brandShape}>
      <Svg width={146} height={44} viewBox="0 0 146 44">
        <Path d={filterPath} fill={fill} stroke={stroke} strokeWidth={1.2} />
        <Circle
          cx={22}
          cy={22}
          r={19.5}
          fill={fill}
          stroke={stroke}
          strokeWidth={1.2}
        />
      </Svg>
      <View style={s.brandMarkWrap}>
        <BrandMark brand={brand} light={active} />
      </View>
      <View style={s.brandTextWrap}>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          style={[s.brandText, active && s.brandTextActive]}
        >
          {brand.label}
        </Text>
      </View>
    </View>
  );
}
function BrandMark({
  brand,
  light = false,
}: {
  brand: Brand;
  light?: boolean;
}) {
  if (brand.mark === "apple")
    return (
      <Ionicons
        name="logo-apple"
        size={21}
        color={light ? "#fff" : "#161616"}
      />
    );
  if (brand.mark === "SAMSUNG")
    return (
      <Text style={[s.samsungMark, light && s.brandMarkLight]}>SAMSUNG</Text>
    );
  return (
    <Text style={[s.brandMark, light && s.brandMarkLight]}>{brand.mark}</Text>
  );
}

function productImage(product: Product) {
  return product.image_url || product.image || product.image_urls?.[0] || "";
}

function productPrice(product: Product) {
  const amount = Number(product.price);
  if (!Number.isFinite(amount)) return "Price on request";
  const currency = product.currency || "GHS";
  try {
    return new Intl.NumberFormat("en-GH", {
      style: "currency",
      currency,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString()}`;
  }
}

function matchesCategory(product: Product, categoryId: string) {
  const value = String(product.category || "").toLowerCase();
  const keywords: Record<string, string[]> = {
    phones: ["phone", "mobile"],
    tablets: ["tablet", "ipad"],
    computers: ["computer", "laptop"],
    parts: ["part", "component"],
    tools: ["tool", "equipment"],
    accessories: ["accessory", "accessories", "gadget"],
  };
  return (keywords[categoryId] || []).some((keyword) =>
    value.includes(keyword),
  );
}

export default function Shop() {
  const router = useRouter();
  const routeParams = useLocalSearchParams<{ category?: string }>();
  const requestedCategory = Array.isArray(routeParams.category)
    ? routeParams.category[0]
    : routeParams.category;
  const initialCategoryIndex = categories.findIndex(
    (item) => item.id === requestedCategory,
  );
  const { width } = useWindowDimensions();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [activeCategory, setActiveCategory] = useState(() =>
    Math.max(0, initialCategoryIndex),
  );
  const [selectedBrandIndex, setSelectedBrandIndex] = useState(0);
  const brandListRef = useRef<ScrollView>(null);
  const bannerRef = useRef<ScrollView>(null);
  const bannerScroll = useRef(new Animated.Value(0)).current;
  const category = categories[activeCategory];
  const filters = [
    { label: "All", mark: "All", tone: colors.blue },
    ...category.brands,
  ];
  const [query, search] = useState("");
  const main = useRef<ScrollView>(null),
    anchor = useRef(0);
  const [seller, setSeller] = useState(false);
  const { session } = useAuth();
  useFocusEffect(
    useCallback(() => {
      let live = true;
      setSeller(false);
      if (session)
        Promise.all([getMyShopProfile(), listMyVendorApplications()])
          .then(([shop, apps]) => {
            if (live) setSeller(canManageShop(shop, apps));
          })
          .catch(() => {});
      return () => {
        live = false;
      };
    }, [session?.user.id]),
  );
  const results = products.filter(
    (p) =>
      matchesCategory(p, category.id) &&
      matchesBrand(p, filters[selectedBrandIndex]?.label || "All") &&
      [p.name, p.brand, p.seller_name]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );

  useEffect(() => {
    let active = true;
    listProducts()
      .then((rows) => {
        if (active) setProducts(rows as Product[]);
      })
      .catch((error) => {
        if (active)
          setLoadError(
            error instanceof Error ? error.message : "Could not load products.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);
  const bannerWidth = Math.max(width - 36, 220);
  const pageSize = bannerWidth + 12;
  useEffect(() => {
    if (initialCategoryIndex < 0) return;
    const offset = initialCategoryIndex * pageSize;
    setActiveCategory(initialCategoryIndex);
    setSelectedBrandIndex(0);
    bannerRef.current?.scrollTo({ x: offset, animated: false });
    bannerScroll.setValue(offset);
  }, [initialCategoryIndex, pageSize, bannerScroll]);
  const brandViewportWidth = bannerWidth;
  const dotIndicatorX = bannerScroll.interpolate({
    inputRange: [0, pageSize * (categories.length - 1)],
    outputRange: [0, 10 * (categories.length - 1)],
    extrapolate: "clamp",
  });

  const onBannerEnd = (event: any) => {
    const next = Math.max(
      0,
      Math.min(
        categories.length - 1,
        Math.round(event.nativeEvent.contentOffset.x / pageSize),
      ),
    );
    if (next === activeCategory) return;
    setActiveCategory(next);
    setSelectedBrandIndex(0);
    brandListRef.current?.scrollTo({ x: 0, animated: false });
  };

  const selectBrand = (index: number) => {
    setSelectedBrandIndex(index);
    const maxOffset = Math.max(0, (filters.length - 1) * brandStep);
    brandListRef.current?.scrollTo({
      x: Math.min(index * brandStep, maxOffset),
      animated: true,
    });
  };

  const syncBrandIndex = (event: any) => {
    const index = Math.max(
      0,
      Math.min(
        filters.length - 1,
        Math.round(event.nativeEvent.contentOffset.x / brandStep),
      ),
    );
    setSelectedBrandIndex((current) => (current === index ? current : index));
  };

  return (
    <SafeAreaView edges={["top"]} style={s.safe}>
      <ScrollView
        ref={main}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={s.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={s.head}>
          <IconButton name="chevron-back" onPress={() => router.back()} />
          <Text style={s.title}>Shop</Text>
          <View style={{ flexDirection: "row", gap: 2 }}>
            {seller && (
              <IconButton
                name="storefront-outline"
                onPress={() => router.push("/vendor-shop" as never)}
              />
            )}
            <IconButton
              name="bag-handle-outline"
              onPress={() => router.push("/cart" as never)}
            />
          </View>
        </View>
        <View style={s.search}>
          <Ionicons name="search-outline" size={19} color={colors.muted} />
          <TextInput
            placeholder="Search products"
            placeholderTextColor={colors.muted}
            style={[s.searchText, { flex: 1, color: colors.ink }]}
            value={query}
            onChangeText={search}
          />
        </View>

        <Animated.ScrollView
          ref={bannerRef}
          horizontal
          decelerationRate="fast"
          snapToInterval={pageSize}
          snapToAlignment="start"
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={s.bannerList}
          onScroll={Animated.event(
            [{ nativeEvent: { contentOffset: { x: bannerScroll } } }],
            { useNativeDriver: true },
          )}
          scrollEventThrottle={16}
          onMomentumScrollEnd={onBannerEnd}
          onScrollEndDrag={onBannerEnd}
        >
          {categories.map((item, index) => {
            const range = [
              (index - 1) * pageSize,
              index * pageSize,
              (index + 1) * pageSize,
            ];
            const motion: any = {
              opacity: bannerScroll.interpolate({
                inputRange: range,
                outputRange: [0.72, 1, 0.72],
                extrapolate: "clamp",
              }),
              transform: [
                {
                  translateY: bannerScroll.interpolate({
                    inputRange: range,
                    outputRange: [8, 0, 8],
                    extrapolate: "clamp",
                  }),
                },
                {
                  scale: bannerScroll.interpolate({
                    inputRange: range,
                    outputRange: [0.84, 1, 0.84],
                    extrapolate: "clamp",
                  }),
                },
              ],
            };
            return (
              <Animated.View
                key={item.id}
                style={[s.banner, { width: bannerWidth }, motion]}
              >
                <HeroShape
                  tone={item.tone}
                  id={"hero-" + item.id}
                  width={bannerWidth}
                />
                <View style={s.bannerCopy}>
                  <Text style={s.bannerKicker}>{item.kicker}</Text>
                  <Text
                    numberOfLines={2}
                    adjustsFontSizeToFit
                    style={s.bannerTitle}
                  >
                    {item.title}
                  </Text>
                  <Text numberOfLines={2} style={s.bannerSubtitle}>
                    {item.copy}
                  </Text>
                </View>
                <Pressable
                  style={s.bannerButtonWrap}
                  onPress={() =>
                    main.current?.scrollTo({
                      y: anchor.current,
                      animated: true,
                    })
                  }
                >
                  <View style={s.bannerButton}>
                    <Text style={s.bannerButtonText}>Shop now</Text>
                  </View>
                </Pressable>
              </Animated.View>
            );
          })}
        </Animated.ScrollView>
        <View
          onLayout={(e) => {
            anchor.current = e.nativeEvent.layout.y;
          }}
          style={s.dots}
        >
          <View style={s.dotTrack}>
            {categories.map((item) => (
              <View key={item.id} style={s.dot} />
            ))}
            <Animated.View
              style={[
                s.dotActiveIndicator,
                { transform: [{ translateX: dotIndicatorX }] },
              ]}
            />
          </View>
        </View>

        <ScrollView
          key={category.id}
          ref={brandListRef}
          horizontal
          snapToInterval={brandStep}
          decelerationRate="fast"
          snapToAlignment="start"
          showsHorizontalScrollIndicator={false}
          style={s.brandViewport}
          contentContainerStyle={[
            s.brandRow,
            { paddingRight: Math.max(0, brandViewportWidth - brandStep) },
          ]}
          onScroll={syncBrandIndex}
          onScrollEndDrag={syncBrandIndex}
          scrollEventThrottle={16}
          onMomentumScrollEnd={syncBrandIndex}
        >
          {filters.map((brand, index) => (
            <Pressable
              key={brand.label}
              onPress={() => selectBrand(index)}
              style={({ pressed }) => [s.brandSlot, pressed && s.pressed]}
            >
              <BrandFilterShape
                brand={brand}
                active={selectedBrandIndex === index}
              />
            </Pressable>
          ))}
        </ScrollView>

        <View style={s.productViewport}>
          {loading ? (
            <ActivityIndicator color={colors.blue} style={{ padding: 28 }} />
          ) : loadError ? (
            <Text style={s.emptyText}>{loadError}</Text>
          ) : (
            <View style={s.grid}>
              {results.map((product) => (
                <Pressable
                  key={product.id || product.name}
                  onPress={() =>
                    product.id &&
                    router.push(("/product/" + product.id) as never)
                  }
                  style={({ pressed }) => [
                    s.product,
                    pressed && s.pressedProduct,
                  ]}
                >
                  {productImage(product) ? (
                    <Image
                      source={{ uri: productImage(product) }}
                      style={s.image}
                      resizeMode="cover"
                    />
                  ) : (
                    <View style={[s.image, s.imagePlaceholder]}>
                      <Ionicons
                        name="cube-outline"
                        size={30}
                        color={colors.muted}
                      />
                    </View>
                  )}
                  <Text numberOfLines={2} style={s.name}>
                    {product.name}
                  </Text>
                  <Text numberOfLines={1} adjustsFontSizeToFit style={s.price}>
                    {productPrice(product)}
                  </Text>
                  <Text style={s.seller}>
                    {product.stock_quantity === 0
                      ? "Out of stock"
                      : product.seller_name ||
                        product.seller_profile?.full_name ||
                        product.seller_profile?.username ||
                        "Seller details unavailable"}
                  </Text>
                </Pressable>
              ))}
              {!results.length ? (
                <Text style={s.emptyText}>
                  No products match this selection.
                </Text>
              ) : null}
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#fff" },
  content: { padding: 18, paddingBottom: 40 },
  head: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: { fontSize: 20, fontWeight: "800", color: colors.ink },
  search: {
    height: 48,
    borderRadius: 16,
    backgroundColor: colors.soft,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    paddingHorizontal: 14,
    marginTop: 16,
  },
  searchText: { color: colors.muted, fontSize: 13 },
  bannerList: { gap: 12, paddingTop: 18, paddingBottom: 8 },
  banner: { height: 220, position: "relative", overflow: "visible" },
  heroSvg: { position: "absolute", left: 0, top: 0 },
  bannerCopy: {
    position: "absolute",
    left: 20,
    right: 20,
    bottom: 72,
    zIndex: 2,
  },
  bannerKicker: {
    color: "rgba(255,255,255,.78)",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.1,
  },
  bannerTitle: {
    color: "#fff",
    fontSize: 24,
    fontWeight: "800",
    marginTop: 5,
    maxWidth: 190,
  },
  bannerSubtitle: {
    color: "rgba(255,255,255,.86)",
    fontSize: 13,
    marginTop: 3,
  },
  bannerButtonWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    alignItems: "center",
    bottom: 1,
    zIndex: 3,
  },
  bannerButton: {
    width: 100,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 7,
    backgroundColor: "rgba(0,0,0,.92)",
    borderRadius: 17,
  },
  bannerButtonText: { color: "#fff", fontSize: 12, fontWeight: "700" },
  dots: { alignItems: "center", justifyContent: "center", height: 22 },
  dotTrack: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    position: "relative",
  },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.line },
  dotActiveIndicator: {
    position: "absolute",
    left: -6,
    top: 0,
    width: 17,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.ink,
  },
  brandViewport: { height: 78, overflow: "hidden", position: "relative" },
  productViewport: { overflow: "hidden" },
  brandRow: { flexDirection: "row", alignItems: "center", paddingVertical: 17 },
  brandSlot: { width: 146, height: 44, marginRight: 10 },
  brandShape: { width: 146, height: 44, position: "relative" },
  brandMarkWrap: {
    position: "absolute",
    left: 0,
    top: 0,
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 2,
  },
  brandTextWrap: {
    position: "absolute",
    left: 59,
    right: 5,
    top: 0,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 2,
  },
  brandMark: { color: "#161616", fontSize: 17, fontWeight: "800" },
  brandMarkLight: { color: "#fff" },
  samsungMark: {
    color: "#161616",
    fontSize: 6,
    fontWeight: "900",
    letterSpacing: 0.2,
  },
  brandText: { fontSize: 13, fontWeight: "700", color: colors.ink },
  brandTextActive: { color: "#fff" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 14 },
  product: { width: "47%", marginBottom: 10 },
  pressedProduct: { opacity: 0.88, transform: [{ scale: 0.985 }] },
  image: { width: "100%", height: 170, borderRadius: radius.lg },
  imagePlaceholder: {
    backgroundColor: colors.soft,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyText: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 20,
    padding: 20,
    textAlign: "center",
    width: "100%",
  },
  name: { fontSize: 14, fontWeight: "700", marginTop: 9 },
  price: { fontSize: 14, fontWeight: "800", marginTop: 3 },
  seller: {
    fontSize: 11,
    color: colors.green,
    marginTop: 4,
    fontWeight: "600",
  },
  pressed: { opacity: 0.8 },
});
