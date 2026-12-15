<template>
  <div class="flex min-h-dvh flex-col">
    <a
      href="#main"
      class="sr-only border border-line-accent bg-raised text-label font-medium tracking-[0.1em] text-accent uppercase focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:px-3 focus:py-2"
    >
      Skip to content
    </a>
    <AppHeader />
    <main
      id="main"
      class="flex-1"
    >
      <slot />
    </main>
    <AppFooter />
  </div>
</template>
