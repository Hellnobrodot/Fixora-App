import { supabase } from "../supabase";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { useAuth } from "./AuthContext";

export const methods = [
  "MTN MoMo",
  "Telecel Cash",
  "AT Money",
  "Card",
] as const;
export const nations: Record<
  string,
  [string, number, number]
> = require("../assets/nations.json");
export const markets: Record<
  string,
  {
    currency: string;
    dial: string;
    digits: number;
    banks: string[];
    momo: string[];
  }
> = {
  GH: {
    currency: "GHS",
    dial: "233",
    digits: 9,
    banks: [
      "Absa Bank Ghana",
      "Access Bank",
      "ADB",
      "Bank of Africa",
      "CalBank",
      "Consolidated Bank Ghana",
      "Ecobank",
      "FBNBank",
      "Fidelity Bank",
      "First Atlantic Bank",
      "First National Bank",
      "GCB Bank",
      "Guaranty Trust Bank",
      "National Investment Bank",
      "OmniBSIC",
      "Prudential Bank",
      "Republic Bank",
      "Société Générale Ghana",
      "Stanbic Bank",
      "Standard Chartered",
      "UBA",
      "Universal Merchant Bank",
      "Zenith Bank",
    ],
    momo: methods.slice(0, 3),
  },
  NG: {
    currency: "NGN",
    dial: "234",
    digits: 10,
    banks: [
      "Access Bank",
      "Ecobank",
      "First Bank",
      "GTBank",
      "Kuda",
      "UBA",
      "Zenith Bank",
    ],
    momo: ["MoMo PSB", "OPay", "PalmPay"],
  },
  KE: {
    currency: "KES",
    dial: "254",
    digits: 9,
    banks: [
      "Absa Bank Kenya",
      "Co-operative Bank",
      "Equity Bank",
      "KCB Bank",
      "NCBA",
    ],
    momo: ["M-PESA", "Airtel Money"],
  },
  UG: {
    currency: "UGX",
    dial: "256",
    digits: 9,
    banks: ["Centenary Bank", "Equity Bank", "Stanbic Bank"],
    momo: ["MTN MoMo", "Airtel Money"],
  },
  ZA: {
    currency: "ZAR",
    dial: "27",
    digits: 9,
    banks: ["Absa", "Capitec", "FNB", "Nedbank", "Standard Bank"],
    momo: [],
  },
};
export type PaymentMethod = {
  kind: "bank" | "momo";
  country: string;
  provider: string;
  last4?: string;
};
type Wallet = { country: string; seen: boolean; items: PaymentMethod[] };
export function registrationCountry(location: string) {
  const name = location.split(",").pop()?.trim().toLowerCase();
  return (
    Object.keys(nations).find(
      (k) => k.toLowerCase() === name || nations[k][0].toLowerCase() === name,
    ) || ""
  );
}
export function momoSuffix(country: string, input: string) {
  const market = markets[country];
  if (!market) return;
  const clean = input.replace(/[ ()-]/g, "");
  const local = clean.startsWith("+" + market.dial)
    ? clean.slice(market.dial.length + 1)
    : clean.replace(/^0/, "");
  if (local.length === market.digits && /^[1-9]\d+$/.test(local))
    return local.slice(-4);
}
function legacy(country: string, value: string): PaymentMethod {
  if (value === "Card") return { country, kind: "bank", provider: "Card" };
  if (!markets[country]?.momo.includes(value))
    throw Error("Unknown payment method");
  return { country, kind: "momo", provider: value };
}
function decode(raw: string | null, country: string): Wallet {
  if (raw && raw.startsWith("{")) return JSON.parse(raw);
  if (raw && (!country || raw !== "Card")) country = "GH";
  return {
    country,
    seen: false,
    items: raw ? [legacy(country || "GH", raw)] : [],
  };
}
export function usePreference() {
  const { session } = useAuth();
  const meta = session?.user.user_metadata;
  const initial =
    [meta?.country, meta?.country_code, meta?.location]
      .map((value) => registrationCountry(String(value || "")))
      .find(Boolean) || "GH";
  const key = session ? "payment-preference:" + session.user.id : "";
  const [state, set] = useState<{
    key: string;
    wallet?: Wallet;
    error?: boolean;
  }>();
  useFocusEffect(
    useCallback(() => {
      let live = true;
      if (key)
        AsyncStorage.getItem(key)
          .then((raw) => {
            if (live) set({ key, wallet: decode(raw, initial) });
          })
          .catch(() => {
            if (live) set({ key, error: true });
          });
      return () => {
        live = false;
      };
    }, [key, initial]),
  );
  const wallet = state?.key === key ? state.wallet : undefined;
  const country = initial;
  const items = wallet?.items || [];
  const saved = items.filter((i) => i.country === country);
  const selected = saved[0];
  const write = async (next: Wallet) => {
    if (!key || !wallet) throw Error("Wallet unavailable");
    await AsyncStorage.setItem(key, JSON.stringify(next));
    set({ key, wallet: next });
  };
  const update = async (list: PaymentMethod[]) => {
    const { error } = await supabase.rpc("buyer_info", {
      method_selected: list.length > 0,
    });
    if (error) throw error;
    await write({
      country,
      seen: true,
      items: [...list, ...items.filter((i) => i.country !== country)],
    });
  };
  return {
    ready: !!wallet,
    error: !key || (state?.key === key && state.error),
    seen: wallet?.seen,
    country,
    saved,
    selected,
    value: selected?.kind === "bank" ? "Card" : selected?.provider || "",
    save: async (v: string) => {
      if (!v) return update([]);
      const existing = saved.find((x) =>
        v === "Card" ? x.kind === "bank" : x.provider === v,
      );
      return update([
        existing || legacy(country, v),
        ...saved.filter((x) => x !== existing),
      ]);
    },
    update,
    finishIntro: () => write({ country, seen: true, items }),
  };
}
