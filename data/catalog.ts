import { listProducts, productCache } from "./fixoraRepository";
import { listing } from "./marketSearch";
import { supabase } from "../supabase";
import { save, currentAccount, read, onAccount } from "./device";
let hot: any[] | undefined;
let loading: Promise<any[]> | undefined;
onAccount(() => {
  hot = undefined;
  loading = undefined;
});
export function cachedCatalog() {
  return (hot ??= read<any[]>("catalog-v1") || []);
}
export function catalog(warm = false) {
  if (loading) return loading;
  const task = loadCatalog(warm).finally(() => {
    if (loading === task) loading = undefined;
  });
  loading = task;
  return task;
}
async function loadCatalog(warm: boolean) {
  const uid = currentAccount();
  const [products, offers, blocks] = await Promise.all([
    warm && productCache.length ? productCache : listProducts(),
    supabase
      .from("service_offers")
      .select("*")
      .order("created_at", { ascending: false }),
    supabase.rpc("fixora_boundaries"),
  ]);
  if (offers.error || blocks.error) throw Error();
  const hidden = new Set(blocks.data.map((x: any) => x.blocked_id));
  const items = [...products, ...offers.data].filter(
    (x) => !hidden.has(x.owner_id || x.seller_id),
  );
  const ids = [...new Set(items.map((x) => x.owner_id || x.seller_id))];
  const owners = await supabase
    .from("profiles")
    .select("id,full_name,location,is_verified")
    .in("id", ids);
  const byId = new Map(owners.data?.map((x) => [x.id, x]));

  if (owners.error) throw owners.error;
  const rows = items.map((x) =>
    listing(x, byId.get(x.owner_id || x.seller_id)),
  );
  if (uid === currentAccount()) {
    hot = rows;
    save("catalog-v1", rows, uid);
  }
  return rows;
}
