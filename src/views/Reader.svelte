<script lang="ts">
  import GuideView from '../components/GuideView.svelte';
  import TabStrip from '../components/TabStrip.svelte';
  import { navigate } from '../lib/router.svelte';
  import { app } from '../lib/state';

  const activeId = $derived(app.state.tabs.activeId);

  // Plus aucun onglet ouvert : retour direct à la bibliothèque.
  $effect(() => {
    if (!activeId) navigate('guides');
  });
</script>

<section class="flex h-full flex-col">
  <TabStrip />
  {#if activeId}
    {#key activeId}
      <GuideView tabId={activeId} />
    {/key}
  {/if}
</section>
