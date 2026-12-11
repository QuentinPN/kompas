<script lang="ts">
  import MapPin from '@lucide/svelte/icons/map-pin';
  import { t } from '../lib/i18n';
  import type { Pos } from '../lib/types';

  // En-tête du lecteur : « Étape N / M », pourcentage, barre de progression (clic ou glisser pour
  // sauter), puce de position de l'étape, badge du guide contrôlé et pastille de mise à jour.
  let {
    index,
    count,
    pos,
    controlled,
    onSeek,
    onCopy,
    onUpdate,
    updating = false,
  }: {
    /** Étape courante, 0-based. */
    index: number;
    count: number;
    pos: Pos | null;
    /** Afficher « ● contrôlé » (plus d'un guide ouvert et celui-ci reçoit les entrées globales). */
    controlled: boolean;
    onSeek: (index: number) => void;
    onCopy: (pos: Pos) => void;
    /** Présent si une version plus récente du guide peut être téléchargée : pastille « MàJ ». */
    onUpdate?: () => void;
    updating?: boolean;
  } = $props();

  const current = $derived(count === 0 ? 0 : index + 1);
  const percent = $derived(count === 0 ? 0 : Math.round((current / count) * 100));

  let bar: HTMLElement | undefined = $state();
  let seeking = false;

  function indexAt(clientX: number): number {
    if (!bar || count <= 1) return 0;
    const rect = bar.getBoundingClientRect();
    const ratio = Math.min(Math.max((clientX - rect.left) / rect.width, 0), 1);
    return Math.round(ratio * (count - 1));
  }

  function seek(clientX: number) {
    const target = indexAt(clientX);
    if (target !== index) onSeek(target);
  }

  function onPointerDown(e: PointerEvent) {
    if (e.button !== 0 || count === 0) return;
    seeking = true;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    seek(e.clientX);
  }

  function onKeydown(e: KeyboardEvent) {
    const last = count - 1;
    const keys: Record<string, number> = {
      ArrowLeft: index - 1,
      ArrowRight: index + 1,
      Home: 0,
      End: last,
      PageUp: index - 10,
      PageDown: index + 10,
    };
    const target = keys[e.key];
    if (target === undefined || count === 0) return;
    e.preventDefault();
    const clamped = Math.min(Math.max(target, 0), last);
    if (clamped !== index) onSeek(clamped);
  }
</script>

<header class="shrink-0 px-3 pt-1.5 pb-1">
  <div class="flex items-center gap-1.5 text-[11px]">
    <span class="font-medium text-text/70 tabular-nums">
      {t('reader.step', { n: current, m: count })}
    </span>
    {#if controlled}
      <span
        class="rounded-full bg-accent/20 px-1.5 text-[10px] text-accent"
        title={t('reader.controlledHint')}
      >
        {t('reader.controlled')}
      </span>
    {/if}
    <span class="flex-1"></span>
    {#if onUpdate}
      <button
        type="button"
        class="rounded-full bg-tag px-1.5 text-[10px] font-bold text-black hover:brightness-110 focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-60"
        title={t('guideUpdate.pillHint')}
        aria-label={t('guideUpdate.pillHint')}
        disabled={updating}
        onclick={onUpdate}
      >
        {t('guideUpdate.pill')}
      </button>
    {/if}
    {#if pos}
      {@const text = `[${pos.x},${pos.y}]`}
      <button
        type="button"
        class="flex items-center gap-0.5 rounded-md bg-accent/15 px-1.5 font-semibold text-accent tabular-nums transition-colors hover:bg-accent/30 focus-visible:outline-2 focus-visible:outline-accent"
        title={t('reader.copyPosition', { text })}
        aria-label={t('reader.copyPosition', { text })}
        onclick={() => onCopy(pos)}
      >
        <MapPin size={11} />{text}
      </button>
    {/if}
    <span class="w-8 text-right text-text/60 tabular-nums">{percent}%</span>
  </div>
  <div
    bind:this={bar}
    role="slider"
    tabindex="0"
    aria-label={t('reader.progress')}
    aria-valuemin={count === 0 ? 0 : 1}
    aria-valuemax={count}
    aria-valuenow={current}
    aria-valuetext={t('reader.step', { n: current, m: count })}
    class="group mt-1 cursor-pointer touch-none py-1 focus-visible:outline-2 focus-visible:outline-accent"
    onpointerdown={onPointerDown}
    onpointermove={(e) => seeking && seek(e.clientX)}
    onpointerup={() => (seeking = false)}
    onpointercancel={() => (seeking = false)}
    onkeydown={onKeydown}
  >
    <div class="h-1.5 overflow-hidden rounded-full bg-white/10 group-hover:bg-white/15">
      <div class="h-full rounded-full bg-accent" style:width="{percent}%"></div>
    </div>
  </div>
</header>
