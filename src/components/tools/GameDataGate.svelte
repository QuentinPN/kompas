<script lang="ts">
  // Outil qui lit le jeu de données : affiché quand les données sont sur le disque, sinon
  // progression du premier téléchargement ou échec avec « Réessayer ».
  import type { Snippet } from 'svelte';
  import { gameData, refreshGameData } from '../../lib/game_data/state.svelte';
  import { t } from '../../lib/i18n';
  import LoadError from './LoadError.svelte';

  let { children }: { children: Snippet } = $props();
</script>

{#if gameData.status === 'ready'}
  {@render children()}
{:else if gameData.status === 'error'}
  <LoadError message={t('data.error')} onretry={() => void refreshGameData()} />
{:else}
  <div class="flex flex-col gap-1.5 px-0.5" role="status">
    <p class="text-[12px] text-text/70">
      {gameData.progress === null
        ? t('data.downloading')
        : t('data.downloadingPercent', { percent: gameData.progress })}
    </p>
    <div class="h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
      <div
        class="h-full rounded-full bg-accent transition-[width]"
        style:width="{gameData.progress ?? 0}%"
      ></div>
    </div>
  </div>
{/if}
