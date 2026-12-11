<script lang="ts">
  import BookOpen from '@lucide/svelte/icons/book-open';
  import GuideView from '../components/GuideView.svelte';
  import TabStrip from '../components/TabStrip.svelte';
  import { t } from '../lib/i18n';
  import { navigate } from '../lib/router.svelte';
  import { app, downloadGuide, isCached, openGuide } from '../lib/state';

  const activeId = $derived(app.state.tabs.activeId);

  // Développement seulement : ouvrir un guide par son id tant que la bibliothèque n'existe pas.
  const dev = import.meta.env.DEV;
  let devId = $state('');
  let devError = $state(false);

  async function openDevGuide(e: SubmitEvent) {
    e.preventDefault();
    const id = Number(devId);
    if (!Number.isInteger(id) || id <= 0) return;
    devError = false;
    try {
      if (!isCached(id)) await downloadGuide(id);
      openGuide(id);
    } catch (error) {
      console.error(error);
      devError = true;
    }
  }
</script>

<section class="flex h-full flex-col">
  <TabStrip />
  {#if activeId}
    {#key activeId}
      <GuideView tabId={activeId} />
    {/key}
  {:else}
    <div class="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
      <span class="text-accent"><BookOpen size={28} /></span>
      <p class="text-text/70">{t('reader.empty')}</p>
      <button
        type="button"
        class="rounded-lg bg-accent px-3 py-1.5 font-semibold text-accent-ink hover:brightness-110"
        onclick={() => navigate('guides')}
      >
        {t('reader.openLibrary')}
      </button>
      {#if dev}
        <form class="flex gap-1.5" onsubmit={openDevGuide}>
          <input
            class="w-24 rounded-md border border-white/10 bg-white/5 px-2 py-1 text-xs"
            inputmode="numeric"
            placeholder={t('reader.devGuideId')}
            aria-label={t('reader.devGuideId')}
            bind:value={devId}
          />
          <button type="submit" class="rounded-md bg-white/10 px-2 py-1 text-xs hover:bg-white/15">
            {t('reader.devOpen')}
          </button>
        </form>
        {#if devError}<p class="text-xs text-red-300">{t('reader.downloadFailed')}</p>{/if}
      {/if}
    </div>
  {/if}
</section>
