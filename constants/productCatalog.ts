export type ProductModelOption = { name: string; detail: string; image?: string; sourceUrl?: string; sourceLabel?: string };
type ModelOption = ProductModelOption;
type PhoneGroup = { family: string; models: string[]; image?: string; sourceUrl?: string; sourceLabel?: string };

const brandsByCategory: Record<string, string[]> = {
  Phone: ["Apple","Samsung","Google","Tecno","Infinix","itel","Xiaomi","Huawei","OPPO","Nokia","OnePlus","Motorola","Other"],
  Laptop: ["HP", "Lenovo", "Dell", "ASUS", "Other"],
  MacBook: ["Apple"],
  Tablet: ["Apple", "Samsung", "Other"],
  Parts: ["Apple", "Samsung", "Google", "Tecno", "Universal", "Other"],
  Tools: ["iFixit", "Jakemy", "QianLi", "Mechanic", "Other"],
  Accessories: ["Apple", "Samsung", "Google", "Tecno", "Universal", "Other"],
};

export const productCatalogCategories = [
  { value: "phones", label: "Phones", catalogCategory: "Phone" },
  { value: "tablets", label: "Tablets", catalogCategory: "Tablet" },
  { value: "computers", label: "Computers", catalogCategory: "Laptop" },
  { value: "parts", label: "Parts", catalogCategory: "Parts" },
  { value: "tools", label: "Tools", catalogCategory: "Tools" },
  { value: "accessories", label: "Accessories", catalogCategory: "Accessories" },
] as const;

const productModelsByCategory: Record<string, ProductModelOption[]> = {
  Parts: [
    { name: "Display assembly", detail: "Screens and display components" },
    { name: "Battery", detail: "Replacement batteries" },
    { name: "Charging port", detail: "Charging and data connectors" },
    { name: "Camera module", detail: "Front and rear camera parts" },
    { name: "Speaker or microphone", detail: "Audio components" },
    { name: "Buttons and flex cable", detail: "Power, volume, and connector flexes" },
    { name: "Back glass or housing", detail: "Frames, covers, and enclosures" },
    { name: "Motherboard component", detail: "Board-level repair components" },
    { name: "Screen protector", detail: "Protective glass and films" },
    { name: "Phone case", detail: "Protective cases and covers" },
  ],
  Tools: [
    { name: "Precision screwdriver kit", detail: "Repair and electronics drivers" },
    { name: "Opening tool set", detail: "Picks, spudgers, and pry tools" },
    { name: "Heat gun", detail: "Screen and adhesive repair" },
    { name: "Soldering station", detail: "Board repair and soldering" },
    { name: "Multimeter", detail: "Electrical testing and diagnostics" },
    { name: "Microscope", detail: "Board-level inspection" },
    { name: "ESD protection kit", detail: "Static-safe work equipment" },
    { name: "Repair mat", detail: "Workspace and parts organization" },
  ],
  Accessories: [
    { name: "USB-C cable", detail: "Charging and data cables" },
    { name: "Power adapter", detail: "Wall chargers and adapters" },
    { name: "Wireless charger", detail: "Qi and MagSafe-compatible chargers" },
    { name: "Power bank", detail: "Portable charging" },
    { name: "Earphones or headphones", detail: "Wired and wireless audio" },
    { name: "Phone case", detail: "Protective cases and covers" },
    { name: "Screen protector", detail: "Protective glass and films" },
    { name: "Memory card", detail: "Storage and memory accessories" },
    { name: "Laptop sleeve", detail: "Laptop protection and carrying" },
  ],
};

export function getProductCatalogBrands(category: string) {
  if (category === "computers") return ["Apple", "HP", "Lenovo", "Dell", "ASUS", "Other"];
  const config = productCatalogCategories.find(item => item.value === category);
  return brandsByCategory[config?.catalogCategory || category] || [];
}

export function getProductCatalogModels(category: string, brand: string): ProductModelOption[] {
  if (category === "phones") return phoneModelsByBrand[brand] || [];
  if (category === "tablets") return otherSeriesByKey[`Tablet-${brand}`] || [];
  if (category === "computers") {
    return brand === "Apple"
      ? otherSeriesByKey["MacBook-Apple"] || []
      : otherSeriesByKey[`Laptop-${brand}`] || [];
  }
  return productModelsByCategory[productCatalogCategories.find(item => item.value === category)?.catalogCategory || category] || [];
}

const commonsSource = (file: string) => "https://commons.wikimedia.org/wiki/File:" + encodeURIComponent(file).replace(/%20/g, "_");
const commonsCredit = "Wikimedia Commons · CC BY-SA";
const appleSource = "https://www.apple.com/iphone-18-pro/";
const samsungSource = "https://www.samsung.com/us/smartphones/galaxy-s24-ultra/";

const appleGroups: PhoneGroup[] = [
  { family: "iPhone 18", models: ["18", "18 Pro", "18 Pro Max", "18 Pro Max (US)"], image: "https://www.apple.com/v/iphone-18-pro/e/images/site/localnav/iphone_18_pro__ezuydx8yjcia_large.png", sourceUrl: appleSource, sourceLabel: "Apple" },
  { family: "iPhone 18", models: ["18 Duo"], image: "https://www.apple.com/v/iphone-18-pro/e/images/site/localnav/iphone_duo__es1je56gg18i_large.png", sourceUrl: appleSource, sourceLabel: "Apple" },
  { family: "iPhone 17", models: ["17e", "17", "Air", "17 Pro", "17 Pro Max"], image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e6/IPhone_17_Vector.svg/500px-IPhone_17_Vector.svg.png", sourceUrl: commonsSource("IPhone 17 Vector.svg"), sourceLabel: commonsCredit },
  { family: "iPhone 16", models: ["16e", "16", "16 Plus", "16 Pro", "16 Pro Max"], image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7c/IPhone_16_Vector.svg/500px-IPhone_16_Vector.svg.png", sourceUrl: commonsSource("IPhone 16 Vector.svg"), sourceLabel: commonsCredit },
  { family: "iPhone 15", models: ["15", "15 Plus", "15 Pro", "15 Pro Max"], image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ee/IPhone_15_Vector.svg/500px-IPhone_15_Vector.svg.png", sourceUrl: commonsSource("IPhone 15 Vector.svg"), sourceLabel: commonsCredit },
  { family: "iPhone 14", models: ["14", "14 Plus", "14 Pro", "14 Pro Max"], image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/61/IPhone_14_vector.svg/500px-IPhone_14_vector.svg.png", sourceUrl: commonsSource("IPhone 14 vector.svg"), sourceLabel: commonsCredit },
  { family: "iPhone 13", models: ["13", "13 mini", "13 Pro", "13 Pro Max"], image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0c/IPhone_13_vector.svg/500px-IPhone_13_vector.svg.png", sourceUrl: commonsSource("IPhone 13 vector.svg"), sourceLabel: commonsCredit },
  { family: "iPhone 12", models: ["12", "12 mini", "12 Pro", "12 Pro Max"], image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/34/IPhone_12_Blue.svg/500px-IPhone_12_Blue.svg.png", sourceUrl: commonsSource("IPhone 12 Blue.svg"), sourceLabel: commonsCredit },
  { family: "iPhone 11", models: ["11", "11 Pro", "11 Pro Max"], image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/54/IPhone_11_White.svg/500px-IPhone_11_White.svg.png", sourceUrl: commonsSource("IPhone 11 White.svg"), sourceLabel: commonsCredit },
  { family: "iPhone X", models: ["X", "XR", "XS", "XS Max"], image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/32/IPhone_X_vector.svg/500px-IPhone_X_vector.svg.png", sourceUrl: commonsSource("IPhone X vector.svg"), sourceLabel: commonsCredit },
  { family: "iPhone 8", models: ["8", "8 Plus", "SE (2nd generation)", "SE (3rd generation)"], image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5d/IPhone_8_vector.svg/500px-IPhone_8_vector.svg.png", sourceUrl: commonsSource("IPhone 8 vector.svg"), sourceLabel: commonsCredit },
  { family: "iPhone 7", models: ["7", "7 Plus"], image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6c/IPhone_7_mockup_template_PSD.jpg/500px-IPhone_7_mockup_template_PSD.jpg", sourceUrl: commonsSource("IPhone 7 mockup template PSD.jpg"), sourceLabel: commonsCredit },
  { family: "iPhone 6", models: ["6", "6 Plus", "6s", "6s Plus", "SE (1st generation)"], image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0f/IPhone_6_Space_Gray.svg/500px-IPhone_6_Space_Gray.svg.png", sourceUrl: commonsSource("IPhone 6 Space Gray.svg"), sourceLabel: commonsCredit },
  { family: "iPhone 5", models: ["5", "5c", "5s"], image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fa/IPhone_5.png/500px-IPhone_5.png", sourceUrl: commonsSource("IPhone 5.png"), sourceLabel: commonsCredit },
  { family: "iPhone 4", models: ["4", "4s"], image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ad/IPhone_1st_Gen.svg/500px-IPhone_1st_Gen.svg.png", sourceUrl: commonsSource("IPhone 1st Gen.svg"), sourceLabel: commonsCredit },
  { family: "iPhone 3", models: ["3G", "3GS"], image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ad/IPhone_1st_Gen.svg/500px-IPhone_1st_Gen.svg.png", sourceUrl: commonsSource("IPhone 1st Gen.svg"), sourceLabel: commonsCredit },
  { family: "iPhone 2G", models: ["2G"], image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ad/IPhone_1st_Gen.svg/500px-IPhone_1st_Gen.svg.png", sourceUrl: commonsSource("IPhone 1st Gen.svg"), sourceLabel: commonsCredit },
];

const expandGroups = (prefix: string, groups: PhoneGroup[]): ModelOption[] => groups.flatMap(group => group.models.map(model => ({ name: prefix + model, detail: group.family + " family", image: group.image, sourceUrl: group.sourceUrl, sourceLabel: group.sourceLabel })));
const applePhones = expandGroups("iPhone ", appleGroups);
const samsungRows: ModelOption[] = [
  { name: "Galaxy S26 Ultra", detail: "Galaxy S26 family" }, { name: "Galaxy S26+", detail: "Galaxy S26 family" }, { name: "Galaxy S26", detail: "Galaxy S26 family" },
  { name: "Galaxy S25 Ultra", detail: "Galaxy S25 family" }, { name: "Galaxy S25+", detail: "Galaxy S25 family" }, { name: "Galaxy S25", detail: "Galaxy S25 family" },
  { name: "Galaxy S24 Ultra", detail: "Galaxy S24 family", image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ed/Samsung_S24_Ultra_Phone.png/500px-Samsung_S24_Ultra_Phone.png", sourceUrl: commonsSource("Samsung S24 Ultra Phone.png"), sourceLabel: commonsCredit },
  { name: "Galaxy S24+", detail: "Galaxy S24 family", image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ed/Samsung_S24_Ultra_Phone.png/500px-Samsung_S24_Ultra_Phone.png", sourceUrl: commonsSource("Samsung S24 Ultra Phone.png"), sourceLabel: commonsCredit },
  { name: "Galaxy S24", detail: "Galaxy S24 family", image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ed/Samsung_S24_Ultra_Phone.png/500px-Samsung_S24_Ultra_Phone.png", sourceUrl: commonsSource("Samsung S24 Ultra Phone.png"), sourceLabel: commonsCredit },
  { name: "Galaxy S23 Ultra", detail: "Galaxy S23 family" }, { name: "Galaxy S23+", detail: "Galaxy S23 family" }, { name: "Galaxy S23", detail: "Galaxy S23 family" },
  { name: "Galaxy S22 Ultra", detail: "Galaxy S22 family" }, { name: "Galaxy S22+", detail: "Galaxy S22 family" }, { name: "Galaxy S22", detail: "Galaxy S22 family" },
  { name: "Galaxy S21 series", detail: "S21 · S21+ · S21 Ultra · S21 FE" }, { name: "Galaxy S20 series", detail: "S20 · S20+ · S20 Ultra · S20 FE" },
  { name: "Galaxy Z Fold7", detail: "Galaxy Z Fold family" }, { name: "Galaxy Z Fold6", detail: "Galaxy Z Fold family" }, { name: "Galaxy Z Fold5", detail: "Galaxy Z Fold family" }, { name: "Galaxy Z Fold4", detail: "Galaxy Z Fold family" },
  { name: "Galaxy Z Flip7", detail: "Galaxy Z Flip family" }, { name: "Galaxy Z Flip6", detail: "Galaxy Z Flip family" }, { name: "Galaxy Z Flip5", detail: "Galaxy Z Flip family" }, { name: "Galaxy Z Flip4", detail: "Galaxy Z Flip family" },
  { name: "Galaxy A56", detail: "Galaxy A family" }, { name: "Galaxy A55", detail: "Galaxy A family" }, { name: "Galaxy A54", detail: "Galaxy A family" }, { name: "Galaxy A35", detail: "Galaxy A family" }, { name: "Galaxy A34", detail: "Galaxy A family" }, { name: "Galaxy A25", detail: "Galaxy A family" }, { name: "Galaxy A15", detail: "Galaxy A family" }, { name: "Galaxy A14", detail: "Galaxy A family" },
  { name: "Galaxy Note20 Ultra", detail: "Galaxy Note20 family" }, { name: "Galaxy Note20", detail: "Galaxy Note20 family" }, { name: "Galaxy Note10", detail: "Galaxy Note family" }, { name: "Galaxy Note9", detail: "Galaxy Note family" }, { name: "Galaxy Note8", detail: "Galaxy Note family" },
  { name: "Galaxy M55", detail: "Galaxy M family" }, { name: "Galaxy M35", detail: "Galaxy M family" }, { name: "Galaxy M15", detail: "Galaxy M family" },
];
const googleRows: ModelOption[] = [
  { name: "Pixel 10 Pro XL", detail: "Pixel 10 family" }, { name: "Pixel 10 Pro", detail: "Pixel 10 family" }, { name: "Pixel 10", detail: "Pixel 10 family" },
  { name: "Pixel 9 Pro XL", detail: "Pixel 9 family" }, { name: "Pixel 9 Pro", detail: "Pixel 9 family" }, { name: "Pixel 9", detail: "Pixel 9 family" },
  { name: "Pixel 8 Pro", detail: "Pixel 8 family", image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/57/Google_Pixel_8_Pro_front.svg/500px-Google_Pixel_8_Pro_front.svg.png", sourceUrl: commonsSource("Google Pixel 8 Pro front.svg"), sourceLabel: commonsCredit },
  { name: "Pixel 8", detail: "Pixel 8 family", image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/93/Google_Pixel_8_front.svg/500px-Google_Pixel_8_front.svg.png", sourceUrl: commonsSource("Google Pixel 8 front.svg"), sourceLabel: commonsCredit },
  { name: "Pixel 7 series", detail: "Pixel 7 · 7 Pro · 7a" }, { name: "Pixel 6 series", detail: "Pixel 6 · 6 Pro · 6a" }, { name: "Pixel 5", detail: "Pixel 5 family" }, { name: "Pixel 4 series", detail: "Pixel 4 · 4 XL · 4a" }, { name: "Pixel 3 series", detail: "Pixel 3 · 3 XL · 3a" },
];
const tecnoRows: ModelOption[] = [
  { name: "Camon 40 Premier", detail: "Tecno Camon family" }, { name: "Camon 40", detail: "Tecno Camon family" }, { name: "Camon 30 Premier", detail: "Tecno Camon family" }, { name: "Camon 30", detail: "Tecno Camon family" }, { name: "Camon 20", detail: "Tecno Camon family" },
  { name: "Spark 40", detail: "Tecno Spark family" }, { name: "Spark 30", detail: "Tecno Spark family" }, { name: "Spark 20", detail: "Tecno Spark family" }, { name: "Spark 10", detail: "Tecno Spark family" }, { name: "Phantom V Fold2", detail: "Tecno Phantom family" }, { name: "Phantom V Flip2", detail: "Tecno Phantom family" },
];
const phoneModelsByBrand: Record<string, ModelOption[]> = {
  Apple: applePhones,
  Samsung: samsungRows,
  Google: googleRows,
  Tecno: tecnoRows,
  Motorola:"Moto G54,Moto G84,Edge 50,Razr 50".split(",").map(name=>({name,detail:"Motorola"})),
  OnePlus:"13,12,11,Nord 4,Nord CE 3".split(",").map(name=>({name,detail:"OnePlus"})),
  Nokia:"G22,G42,C32,XR21".split(",").map(name=>({name,detail:"Nokia"})),
  OPPO:"A58,A78,Reno 11,Reno 12,Find X7".split(",").map(name=>({name,detail:"OPPO"})),
  Huawei:"P30 Pro,P40,P50 Pro,Mate 50,Mate 60 Pro".split(",").map(name=>({name,detail:"Huawei"})),
  Xiaomi:"Redmi Note 14,Redmi Note 13,Redmi 13C,Xiaomi 14,Xiaomi 15,POCO X6".split(",").map(name=>({name,detail:"Xiaomi"})),
  itel:"A70,A80,P55,S23,S24".split(",").map(name=>({name,detail:"itel"})),
  Infinix:"Hot 50,Hot 40,Note 40,Note 50,Zero 30,Smart 9".split(",").map(name=>({name,detail:"Infinix"})),
  Other: [{ name: "Other phone", detail: "Tell us the exact model next" }],
};

const otherSeriesByKey: Record<string, ModelOption[]> = {
  "Laptop-HP": [{ name: "HP Pavilion series", detail: "Pavilion · Envy · EliteBook", image: "https://images.unsplash.com/photo-1496181133206-80ce9b88a853?auto=format&fit=crop&w=700&q=85" }, { name: "HP ProBook series", detail: "ProBook · ZBook", image: "https://images.unsplash.com/photo-1484788984921-03950022c9ef?auto=format&fit=crop&w=700&q=85" }],
  "Laptop-Lenovo": [{ name: "ThinkPad series", detail: "ThinkPad · Yoga", image: "https://images.unsplash.com/photo-1541807084-5c52b6b3adef?auto=format&fit=crop&w=700&q=85" }, { name: "IdeaPad series", detail: "IdeaPad 3 · 5 · Slim", image: "https://images.unsplash.com/photo-1496181133206-80ce9b88a853?auto=format&fit=crop&w=700&q=85" }],
  "Laptop-Dell": [{ name: "Inspiron series", detail: "Inspiron · Vostro", image: "https://images.unsplash.com/photo-1593642632823-8f785ba67e45?auto=format&fit=crop&w=700&q=85" }, { name: "XPS series", detail: "XPS 13 · XPS 15", image: "https://images.unsplash.com/photo-1593642532400-2682810df593?auto=format&fit=crop&w=700&q=85" }],
  "Laptop-ASUS": [{ name: "VivoBook series", detail: "VivoBook · ZenBook", image: "https://images.unsplash.com/photo-1588872657578-7efd1f1555ed?auto=format&fit=crop&w=700&q=85" }, { name: "ROG series", detail: "ROG Strix · Zephyrus", image: "https://images.unsplash.com/photo-1593642702821-c8da6771f0c6?auto=format&fit=crop&w=700&q=85" }],
  "Laptop-Other": [{ name: "Other laptop", detail: "Tell us the exact model next", image: "https://images.unsplash.com/photo-1496181133206-80ce9b88a853?auto=format&fit=crop&w=700&q=85" }],
  "MacBook-Apple": [{ name: "MacBook Air", detail: "M1 · M2 · M3 · M4", image: "https://images.unsplash.com/photo-1517336714739-489689fd1ca8?auto=format&fit=crop&w=700&q=85" }, { name: "MacBook Pro", detail: "13-inch · 14-inch · 16-inch", image: "https://images.unsplash.com/photo-1541807084-5c52b6b3adef?auto=format&fit=crop&w=700&q=85" }],
  "Tablet-Apple": [{ name: "iPad mini 2021", detail: "6th generation" }, { name: "iPad series", detail: "iPad · Air · mini · Pro", image: "https://images.unsplash.com/photo-1544244015-0df4b3ffc6b0?auto=format&fit=crop&w=700&q=85" }],
  "Tablet-Samsung": [{ name: "Galaxy Tab series", detail: "Tab S · Tab A", image: "https://images.unsplash.com/photo-1561154464-82e9adf32764?auto=format&fit=crop&w=700&q=85" }],
  "Tablet-Other": [{ name: "Other tablet", detail: "Tell us the exact model next", image: "https://images.unsplash.com/photo-1544244015-0df4b3ffc6b0?auto=format&fit=crop&w=700&q=85" }],
};

// Listing-only variants do not change the illustrated repair directory.
export function getListingModels(category:string,brand:string):ProductModelOption[]{
 const base=getProductCatalogModels(category,brand);
 if(category!=="phones"||brand!=="Google")return base;
 return [...base,
  ...["Pixel 11 Pro Fold", "Pixel 10a", "Pixel 10 Pro Fold", "Pixel 9a", "Pixel 9 Pro Fold", "Pixel 8a", "Pixel 7a", "Pixel 7 Pro", "Pixel 7", "Pixel 6a", "Pixel 6 Pro", "Pixel 6"].map(name => ({name,detail:"Google Pixel"})),
 ];
}
