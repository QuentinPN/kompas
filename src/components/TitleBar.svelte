<script lang="ts">
  import Minus from '@lucide/svelte/icons/minus';
  import Pin from '@lucide/svelte/icons/pin';
  import PinOff from '@lucide/svelte/icons/pin-off';
  import X from '@lucide/svelte/icons/x';
  import { t } from '../lib/i18n';
  import { close, minimize } from '../lib/platform/window';

  let { pinned, onTogglePin }: { pinned: boolean; onTogglePin: () => void } = $props();

  const button =
    'grid size-7 place-items-center rounded-md transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-accent';
</script>

<!-- data-tauri-drag-region n'est pas hérité : on le pose sur la barre et sur le titre, jamais sur les boutons. -->
<header data-tauri-drag-region class="flex h-9 shrink-0 items-center gap-0.5 pr-1.5 pl-3">
  <span
    data-tauri-drag-region
    class="flex-1 text-xs font-semibold tracking-wider text-text/80 uppercase"
  >
    {t('app.title')}
  </span>
  <button
    type="button"
    class="{button} {pinned ? 'text-accent' : 'text-text/70 hover:text-text'}"
    aria-pressed={pinned}
    aria-label={pinned ? t('titlebar.unpin') : t('titlebar.pin')}
    title={pinned ? t('titlebar.unpin') : t('titlebar.pin')}
    onclick={onTogglePin}
  >
    {#if pinned}<Pin size={15} />{:else}<PinOff size={15} />{/if}
  </button>
  <button
    type="button"
    class="{button} text-text/70 hover:text-text"
    aria-label={t('titlebar.minimize')}
    title={t('titlebar.minimize')}
    onclick={() => void minimize()}
  >
    <Minus size={15} />
  </button>
  <button
    type="button"
    class="{button} text-text/70 hover:bg-red-500/80! hover:text-text"
    aria-label={t('titlebar.close')}
    title={t('titlebar.close')}
    onclick={() => void close()}
  >
    <X size={15} />
  </button>
</header>
