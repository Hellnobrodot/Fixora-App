const { withSettingsGradle } = require("expo/config-plugins");

// Keep the launcher punctuation in app_name, separate from Gradle's project ID.
module.exports = config => withSettingsGradle(config, mod => {
  mod.modResults.contents = mod.modResults.contents.replace(
    /^\s*rootProject\.name\s*=\s*(['"])Brelap\.\1/m,
    "\nrootProject.name = 'Brelap'"
  );
  return mod;
});
