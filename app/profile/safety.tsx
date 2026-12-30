import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { Page, ui } from "../../components/OrderKit";
import { supabase } from "../../supabase";
const rules = [
  [
    "Protect your account",
    "Never share passwords, one-time codes or card PINs. Check payment status in Brelap before handing over a device. Report suspicious messages and keep your order ID.",
  ],
  [
    "Fair use",
    "Use your own identity and accurate listings. No spam, fake bids, fake reviews, automated traffic, counterfeit products, impersonation, harassment, payment scams or attempts to evade limits. Shared connections may receive temporary sign-in limits.",
  ],
  [
    "Restrictions",
    "Spam or misleading listings can limit new messages, posts, listings and orders. You can still review existing orders and resolve open repairs.",
  ],
  [
    "Suspension",
    "Repeated violations, suspected account theft or serious safety reports can lead to a temporary sign-in suspension while the case is reviewed.",
  ],
  [
    "Ban",
    "Confirmed fraud, theft, threats or repeated evasion can lead to an indefinite ban. Do not create another account to bypass a decision.",
  ],
  [
    "Request a review",
    "Tap Request review below. Include your username, the date, the decision and any relevant order IDs. Never include passwords or security codes.",
  ],
  [
    "Privacy",
    "We use network identifiers to limit repeated authentication attempts. Hashed rate-limit counters expire within 26 hours. Post analytics record your account, time and viewing surface. Repeat views and distinct viewers are measured separately.",
  ],
];
export default function Safety() {
  const router = useRouter();
  const [status, set] = useState("Checking account…");
  useEffect(() => {
    let live = true;
    supabase.rpc("account_standing").then(({ data, error }) => {
      if (live)
        set(
          error
            ? "Status unavailable"
            : data
              ? [
                  data.kind,
                  data.reason,
                  data.until &&
                    "Until " + new Date(data.until).toLocaleString(),
                ]
                  .filter(Boolean)
                  .join(" · ")
              : "No active restrictions",
        );
    });
    return () => {
      live = false;
    };
  }, []);
  return (
    <Page title="Account safety">
      <Text style={ui.accent}>{status}</Text>
      {rules.map(([title, body]) => (
        <View key={title} style={ui.card}>
          <Text style={ui.title}>{title}</Text>
          <Text style={ui.meta}>{body}</Text>
        </View>
      ))}
      <Text
        style={ui.accent}
        onPress={() =>
          router.push({
            pathname: "/profile/controls",
            params: { page: "Report a problem" },
          })
        }
      >
        Request review →
      </Text>
    </Page>
  );
}
