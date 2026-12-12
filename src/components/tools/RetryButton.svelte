<script lang="ts">
  import RotateCw from '@lucide/svelte/icons/rotate-cw';
  import { t } from '../../lib/i18n';

  let { onclick }: { onclick: () => void } = $props();
</script>

<button
  type="button"
  class="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-[12px] font-semibold text-accent-ink hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
  {onclick}
>
  <RotateCw size={14} />
  {t('tools.retry')}
</button>
