<script lang="ts">
  import { t } from '../../lib/i18n';
  import type { Companion, CompanionSpells } from '../../lib/tools/companions';
  import type { Spell } from '../../lib/tools/grimoire';
  import SheetHeader from './SheetHeader.svelte';
  import SpellEntry from './SpellEntry.svelte';

  let {
    companion,
    spells,
    color,
    onBack,
  }: {
    companion: Companion;
    spells: CompanionSpells;
    color: string;
    onBack: () => void;
  } = $props();

  let openSpell = $state<number | null>(null);

  const detailsId = (spell: Spell) => `companion-${companion.id}-spell-${spell.id}`;
  const toggle = (spell: Spell) => (openSpell = openSpell === spell.id ? null : spell.id);
</script>

{#snippet entry(spell: Spell, subtitle?: string)}
  <li class="rounded-lg bg-white/[0.05] p-1">
    <SpellEntry
      {spell}
      {subtitle}
      expanded={openSpell === spell.id}
      detailsId={detailsId(spell)}
      ontoggle={() => toggle(spell)}
    />
  </li>
{/snippet}

<article class="flex flex-col gap-2">
  <SheetHeader item={companion} {color} backLabel={t('companions.back')} {onBack} />

  {#if companion.description}
    <p class="px-0.5 text-[12px] leading-snug text-text/80">{companion.description}</p>
  {/if}

  <section class="flex flex-col gap-1.5" aria-label={t('companions.spells')}>
    <h3 class="px-0.5 text-[10px] tracking-wider text-text/55 uppercase">
      {t('companions.spells')}
    </h3>
    {#if spells.initial || spells.spells.length > 0}
      <ul class="flex flex-col gap-1">
        {#if spells.initial}
          {@render entry(spells.initial, t('companions.initial'))}
        {/if}
        {#each spells.spells as spell (spell.id)}
          {@render entry(spell)}
        {/each}
      </ul>
    {/if}
    {#if spells.spells.length === 0}
      <p class="px-0.5 text-[12px] text-text/60">{t('companions.noSpells')}</p>
    {/if}
  </section>
</article>
