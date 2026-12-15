// The Nuxt UI overrides for the terminal look come from the base layer's app.config.ts. Set here:
// which of the suite's accents this app wears, and the page gutter.
export default defineAppConfig({
  suite: {
    accent: 'ice'
  },
  ui: {
    // The gutter the portal uses, tighter than Nuxt UI's; the width is the layer's --ui-container.
    container: {
      base: 'px-3.5 sm:px-5 lg:px-5'
    }
  }
})
