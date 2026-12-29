const {
  withAppBuildGradle,withMainApplication,
  withDangerousMod,
} = require("@expo/config-plugins");
const fs = require("node:fs");
const path = require("node:path");

module.exports = function withLiveEffects(config) {
  config = withAppBuildGradle(config, mod=>{
    if(!mod.modResults.contents.includes('mlkit:face-detection'))mod.modResults.contents+='\ndependencies { implementation "com.google.mlkit:face-detection:16.1.7" }\n';
    return mod;
  });
  config = withMainApplication(config, (mod) => {
    const source = mod.modResults;
    const anchor = /PackageList\(this\)\.packages\.apply\s*\{/;
    const registration = "add(com.fixora.effects.LiveEffectsPackage())";
    if (source.language !== "kt" || !anchor.test(source.contents)) {
      throw new Error(
        "Live effects require the Expo Kotlin PackageList template",
      );
    }
    if (!source.contents.includes(registration)) {
      source.contents = source.contents.replace(
        anchor,
        "$&\n              " + registration,
      );
    }
    return mod;
  });
  return withDangerousMod(config, [
    "android",
    async (mod) => {
      const { platformProjectRoot, projectRoot } = mod.modRequest;
      const main = path.join(platformProjectRoot, "app/src/main");
      const java = path.join(main, "java/com/fixora/effects");
      const art = path.join(main, "assets/fixora");
      fs.mkdirSync(java, { recursive: true });
      fs.mkdirSync(art, { recursive: true });
      for (const name of ["LiveEffectsPackage.java", "LiveProcessor.java", "FilmCurves.java", "Capture.java","FaceLens.java"]) {
        fs.copyFileSync(
          path.join(__dirname, "liveEffects", name),
          path.join(java, name),
        );
      }
      for (const [name, file] of Object.entries({
        portrait:"lenses/portrait.jpg",repair: "home/fixora-home-banner.png",
        store: "scenes/shop.webp",
        cover1: "identities/cover1.jpg",
        cover2: "identities/cover2.jpg",
      })) {
        fs.copyFileSync(
          path.join(projectRoot, "assets", file),
          path.join(art, name + path.extname(file)),
        );
      }
      return mod;
    },
  ]);
};
