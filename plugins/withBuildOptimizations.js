/**
 * Android release size & resource optimizations (`withGradleProperties`):
 * - Enables R8 code & resource shrinking (`enableShrinkResourcesInReleaseBuilds=true`)
 * - Disables unused Fresco GIF/WebP native decoders (`libgifimage.so`, `libstatic-webp.so`)
 * - Compresses JNI native `.so` libraries inside downloadable APKs (`useLegacyPackaging=true`)
 */
const { withGradleProperties } = require('expo/config-plugins');

const OPTIMIZED_PROPS = [
  ['android.enableMinifyInReleaseBuilds', 'true'],
  ['android.enableShrinkResourcesInReleaseBuilds', 'true'],
  ['android.enablePngCrunchInReleaseBuilds', 'true'],
  ['expo.gif.enabled', 'false'],
  ['expo.webp.enabled', 'false'],
  ['expo.useLegacyPackaging', 'true'],
];

module.exports = function withBuildOptimizations(config) {
  return withGradleProperties(config, (cfg) => {
    for (const [key, value] of OPTIMIZED_PROPS) {
      const existing = cfg.modResults.find((item) => item.type === 'property' && item.key === key);
      if (existing && existing.type === 'property') {
        existing.value = value;
      } else {
        cfg.modResults.push({ type: 'property', key, value });
      }
    }
    return cfg;
  });
};
