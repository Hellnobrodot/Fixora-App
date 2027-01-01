// Native release inputs. V3 OTA exports must never assume these modules exist.
module.exports = ({ config }) => {
  const key = process.env.GOOGLE_MAPS_ANDROID_KEY,
    firebase = process.env.GOOGLE_SERVICES_JSON;
  if (key)
    config.android.config = {
      ...config.android.config,
      googleMaps: { apiKey: key },
    };
  if (firebase) {
    config.android.googleServicesFile = firebase;
    config.plugins = [...(config.plugins || []), "expo-notifications"];
  }
  if (process.env.EAS_BUILD_PLATFORM === "ios" && !firebase)
    config.plugins = [...(config.plugins || []), "expo-notifications"];
  config.plugins = [...(config.plugins || []), "./plugins/withLiveEffects", "./plugins/withPush"];
  config.extra = {
    ...config.extra,
    mapsEnabled: !!key,
    pushEnabled: !!firebase,
  };
  return config;
};
