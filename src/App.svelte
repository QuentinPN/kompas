<script lang="ts">
  import BottomTabs from './components/BottomTabs.svelte';
  import TitleBar from './components/TitleBar.svelte';
  import { setAlwaysOnTop } from './lib/platform/window';
  import { router } from './lib/router.svelte';
  import Almanax from './views/Almanax.svelte';
  import Guides from './views/Guides.svelte';
  import Hunt from './views/Hunt.svelte';
  import Reader from './views/Reader.svelte';
  import Settings from './views/Settings.svelte';

  // La fenêtre démarre au premier plan (tauri.conf.json) ; le réglage persistant arrive avec les réglages.
  let pinned = $state(true);

  function togglePin() {
    pinned = !pinned;
    setAlwaysOnTop(pinned).catch((error: unknown) => console.error(error));
  }
</script>

<div
  class="flex h-full flex-col overflow-hidden rounded-app border border-white/10 bg-surface text-text"
>
  <TitleBar {pinned} onTogglePin={togglePin} />
  <main class="min-h-0 flex-1 overflow-y-auto">
    {#if router.view === 'guides'}
      <Guides />
    {:else if router.view === 'almanax'}
      <Almanax />
    {:else if router.view === 'hunt'}
      <Hunt />
    {:else if router.view === 'settings'}
      <Settings />
    {:else}
      <Reader />
    {/if}
  </main>
  {#if router.view !== 'reader'}
    <BottomTabs />
  {/if}
</div>
