<script lang="ts">
  import { t } from '../lib/i18n';

  let { src, alt, onClose }: { src: string; alt: string; onClose: () => void } = $props();
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && onClose()} />

<button
  type="button"
  class="fixed inset-0 z-50 flex cursor-zoom-out items-center justify-center bg-black/85 p-2"
  aria-label={t('titlebar.close')}
  onclick={onClose}
>
  <img {src} {alt} class="max-h-full max-w-full rounded-lg object-contain" />
</button>
