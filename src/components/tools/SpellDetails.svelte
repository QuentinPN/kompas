<script lang="ts">
  import { t } from '../../lib/i18n';
  import type { EffectLine, Spell, SpellCast } from '../../lib/tools/grimoire';
  import { ELEMENT_COLORS } from './elements';

  let { spell, id }: { spell: Spell; id: string } = $props();

  const level = $derived(spell.level);

  function duration(turns: number): string {
    if (turns < 0) return t('grimoire.durationInfinite');
    return turns === 1 ? t('grimoire.durationOne') : t('grimoire.duration', { n: turns });
  }
</script>

{#snippet lines(effects: EffectLine[])}
  <ul class="flex flex-col gap-0.5 text-[11.5px] leading-snug">
    {#each effects as line, i (i)}
      <li class="flex gap-1.5">
        <span
          class="mt-[0.45em] size-1.5 shrink-0 rounded-full bg-text/35"
          style:background={line.element ? ELEMENT_COLORS[line.element].ring : undefined}
          aria-hidden="true"
        ></span>
        <span style:color={line.element ? ELEMENT_COLORS[line.element].ring : undefined}>
          {line.text}
          {#if line.duration !== 0}
            <span class="text-text/55">{duration(line.duration)}</span>
          {/if}
        </span>
      </li>
    {/each}
  </ul>
{/snippet}

{#snippet block(effects: EffectLine[], casts: SpellCast[])}
  {#if effects.length > 0}{@render lines(effects)}{/if}
  {#each casts as cast, i (i)}
    <div class="ml-0.5 flex flex-col gap-0.5 border-l border-white/15 pl-2">
      <h5 class="text-[10.5px] font-semibold text-text/70">
        {t('grimoire.cast', { name: cast.name })}
      </h5>
      {@render block(cast.effects, cast.casts)}
    </div>
  {/each}
{/snippet}

<section
  {id}
  class="mt-1.5 flex flex-col gap-1 rounded-md bg-accent/[0.07] px-2 py-1.5"
  aria-label={t('grimoire.effects', { name: spell.name })}
>
  <h3 class="flex items-baseline justify-between gap-2 text-[11px]">
    <span class="truncate font-semibold">{spell.name}</span>
    {#if level}
      <span class="shrink-0 text-[10px] text-text/55">
        {level.minPlayerLevel > 0
          ? t('grimoire.rank', { grade: level.grade, level: level.minPlayerLevel })
          : t('grimoire.rankOnly', { grade: level.grade })}
      </span>
    {/if}
  </h3>
  {#if level && level.effects.length + level.casts.length > 0}
    {@render block(level.effects, level.casts)}
  {:else}
    <p class="text-[11px] text-text/60">{t('grimoire.noEffects')}</p>
  {/if}
  {#if level && level.critical.length + level.criticalCasts.length > 0}
    <h4 class="mt-0.5 text-[10px] tracking-wider text-text/55 uppercase">
      {t('grimoire.critical')}
    </h4>
    {@render block(level.critical, level.criticalCasts)}
  {/if}
</section>
