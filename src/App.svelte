<script lang="ts">
  import BottomTabs from './components/BottomTabs.svelte';
  import TitleBar from './components/TitleBar.svelte';
  import Toast from './components/Toast.svelte';
  import UpdateBanner from './components/UpdateBanner.svelte';
  import { router } from './lib/router.svelte';
  import { settings, updateSettings } from './lib/state';
  import Almanax from './views/Almanax.svelte';
  import Guides from './views/Guides.svelte';
  import Hunt from './views/Hunt.svelte';
  import Reader from './views/Reader.svelte';
  import Settings from './views/Settings.svelte';
  import Tools from './views/Tools.svelte';

  const pinned = $derived(settings().alwaysOnTop);
</script>

<div
  class="flex h-full flex-col overflow-hidden rounded-app border border-white/10 bg-surface text-text"
>
  <TitleBar {pinned} onTogglePin={() => updateSettings({ alwaysOnTop: !pinned })} />
  <main class="min-h-0 flex-1 {router.view === 'reader' ? 'flex flex-col' : 'overflow-y-auto'}">
    {#if router.view === 'guides'}
      <Guides />
    {:else if router.view === 'tools'}
      <Tools />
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
  <UpdateBanner />
  {#if router.view !== 'reader'}
    <BottomTabs />
  {/if}
</div>
<Toast />
