<script lang="ts">
  import { t } from '../../lib/i18n';
  import type { Spell } from '../../lib/tools/grimoire';
  import Avatar from './Avatar.svelte';

  let {
    spell,
    expanded,
    detailsId,
    subtitle,
    onclick,
  }: {
    spell: Spell;
    expanded: boolean;
    /** `id` du panneau d'effets que le bouton déplie. */
    detailsId: string;
    /** Classe du sort, dans les résultats de recherche. */
    subtitle?: string;
    onclick: () => void;
  } = $props();

  const level = $derived(spell.level);

  type Tag = { text: string; hint?: string };
  const tags = $derived.by((): Tag[] => {
    if (!level) return [];
    const list: Tag[] = [{ text: t('grimoire.ap', { n: level.apCost }) }];
    list.push({
      text:
        level.minRange === level.range
          ? t('grimoire.rangeFixed', { n: level.range })
          : t('grimoire.range', { min: level.minRange, max: level.range }),
    });
    if (level.rangeBoostable) {
      list.push({ text: t('grimoire.rangeBoostable'), hint: t('grimoire.rangeBoostableHint') });
    }
    if (level.lineOfSight) {
      list.push({ text: t('grimoire.lineOfSight'), hint: t('grimoire.lineOfSightHint') });
    }
    // Les deux à la fois : en ligne ou en diagonale (étoile).
    if (level.castInLine && level.castInDiagonal) {
      list.push({ text: t('grimoire.lineOrDiagonal'), hint: t('grimoire.lineOrDiagonalHint') });
    } else if (level.castInLine) {
      list.push({ text: t('grimoire.inLine'), hint: t('grimoire.inLineHint') });
    } else if (level.castInDiagonal) {
      list.push({ text: t('grimoire.diagonal'), hint: t('grimoire.diagonalHint') });
    }
    if (level.cooldown > 0) {
      list.push({
        text: t('grimoire.cooldown', { n: level.cooldown }),
        hint: t('grimoire.cooldownHint'),
      });
    }
    if (level.perTurn > 0) {
      list.push({
        text: t('grimoire.perTurn', { n: level.perTurn }),
        hint: t('grimoire.perTurnHint'),
      });
    }
    if (level.perTarget > 0) {
      list.push({
        text: t('grimoire.perTarget', { n: level.perTarget }),
        hint: t('grimoire.perTargetHint'),
      });
    }
    return list;
  });
</script>

<button
  type="button"
  class="flex w-full min-w-0 items-start gap-1.5 rounded-md p-1 text-left hover:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-accent {expanded
    ? 'bg-accent/10'
    : ''}"
  aria-expanded={expanded}
  aria-controls={detailsId}
  {onclick}
>
  <Avatar item={spell} size="xs" color="#3b2f6b" />
  <span class="min-w-0 flex-1">
    <span class="block truncate text-[11.5px] leading-tight font-semibold">{spell.name}</span>
    {#if subtitle}
      <span class="block truncate text-[10px] text-text/55">{subtitle}</span>
    {/if}
    {#if tags.length > 0}
      <span class="mt-0.5 flex flex-wrap gap-0.5">
        {#each tags as tag (tag.text)}
          <span
            class="rounded bg-white/[0.08] px-1 text-[9.5px] leading-snug font-semibold text-text/85"
            title={tag.hint}
          >
            {tag.text}{#if tag.hint}<span class="sr-only"> ({tag.hint})</span>{/if}
          </span>
        {/each}
      </span>
    {/if}
  </span>
</button>
