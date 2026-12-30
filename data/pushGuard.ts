import { router } from "expo-router";
// All non-preview Expo Router hooks share this instance.
const push = router.push;
let last = "",
  at = -Infinity;
router.push = (href, options) => {
  const key = JSON.stringify(href),
    now = performance.now();
  if (key === last && now - at < 550) return;
  last = key;
  at = now;
  try {
    return push(href, options);
  } catch (e) {
    last = "";
    throw e;
  }
};
