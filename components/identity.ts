export const defaultsUrl =
  "https://raw.githubusercontent.com/Hellnobrodot/Fixora-App/main/assets/identities/";
const assets: Record<string, number> = {
  "avatar0.jpg": require("../assets/identities/avatar0.jpg"),
  "avatar1.jpg": require("../assets/identities/avatar1.jpg"),
  "avatar10.jpg": require("../assets/identities/avatar10.jpg"),
  "avatar11.jpg": require("../assets/identities/avatar11.jpg"),
  "avatar12.jpg": require("../assets/identities/avatar12.jpg"),
  "avatar13.jpg": require("../assets/identities/avatar13.jpg"),
  "avatar14.jpg": require("../assets/identities/avatar14.jpg"),
  "avatar15.jpg": require("../assets/identities/avatar15.jpg"),
  "avatar2.jpg": require("../assets/identities/avatar2.jpg"),
  "avatar3.jpg": require("../assets/identities/avatar3.jpg"),
  "avatar4.jpg": require("../assets/identities/avatar4.jpg"),
  "avatar5.jpg": require("../assets/identities/avatar5.jpg"),
  "avatar6.jpg": require("../assets/identities/avatar6.jpg"),
  "avatar7.jpg": require("../assets/identities/avatar7.jpg"),
  "avatar8.jpg": require("../assets/identities/avatar8.jpg"),
  "avatar9.jpg": require("../assets/identities/avatar9.jpg"),
  "cover0.jpg": require("../assets/identities/cover0.jpg"),
  "cover1.jpg": require("../assets/identities/cover1.jpg"),
  "cover2.jpg": require("../assets/identities/cover2.jpg"),
  "cover3.jpg": require("../assets/identities/cover3.jpg"),
  "cover4.jpg": require("../assets/identities/cover4.jpg"),
  "cover5.jpg": require("../assets/identities/cover5.jpg"),
  "cover6.jpg": require("../assets/identities/cover6.jpg"),
  "cover7.jpg": require("../assets/identities/cover7.jpg"),
  "cover8.jpg": require("../assets/identities/cover8.jpg"),
  "cover9.jpg": require("../assets/identities/cover9.jpg"),
};
export function identitySource(uri: string) {
  const asset =
    uri.startsWith(defaultsUrl) && assets[uri.slice(defaultsUrl.length)];
  return asset || { uri };
}
