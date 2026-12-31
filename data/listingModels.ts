import {
  getProductCatalogModels,
  type ProductModelOption,
} from "../constants/productCatalog";
import { deviceCatalog } from "./listingDetails";
export function getListingModels(
  category: string,
  brand: string,
): ProductModelOption[] {
  const original = getProductCatalogModels(category, brand);
  const catalog = deviceCatalog[category + "|" + brand];
  if (!catalog) return original;
  const images = new Map(original.map((item) => [item.name, item]));
  return Object.keys(catalog).map(
    (name) => images.get(name) ?? { name, detail: brand },
  );
}
