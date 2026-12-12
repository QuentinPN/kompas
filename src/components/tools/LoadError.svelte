<script lang="ts">
  // Échec de chargement : message et bouton « Réessayer ».
  import RetryButton from './RetryButton.svelte';

  let { message, onretry }: { message: string; onretry: () => void } = $props();
</script>

<div class="flex flex-col items-start gap-2">
  <p class="text-[12px] text-text/70" role="alert">{message}</p>
  <RetryButton onclick={onretry} />
</div>
