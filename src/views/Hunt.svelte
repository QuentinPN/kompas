<script lang="ts">
  import MapPinned from '@lucide/svelte/icons/map-pinned';
  import { t } from '../lib/i18n';
  import { openHuntWindow } from '../lib/platform/hunt_window';
  import { openStore, STORE_FILES } from '../lib/platform/store';
  import { loadSettings } from '../lib/storage/settings';

  let failed = $state(false);
  let busy = $state(false);

  async function open() {
    busy = true;
    failed = false;
    try {
      const settings = await loadSettings(await openStore(STORE_FILES.settings));
      await openHuntWindow(settings.alwaysOnTop);
    } catch (error) {
      console.error(error);
      failed = true;
    } finally {
      busy = false;
    }
  }
</script>

<section class="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
  <span class="text-accent"><MapPinned size={32} /></span>
  <h1 class="text-base font-semibold">{t('hunt.title')}</h1>
  <p class="text-[12.5px] leading-snug text-text/60">{t('hunt.explain')}</p>
  <button
    type="button"
    class="rounded-lg bg-accent px-4 py-2 text-[13px] font-semibold text-accent-ink transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60"
    disabled={busy}
    onclick={open}
  >
    {t('hunt.open')}
  </button>
  {#if failed}
    <p class="text-[12px] text-red-300" role="alert">{t('hunt.error')}</p>
  {/if}
</section>
