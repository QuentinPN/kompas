<script lang="ts">
  import Ban from '@lucide/svelte/icons/ban';
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import Target from '@lucide/svelte/icons/target';
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
  import { t } from '../../lib/i18n';
  import {
    bossFlee,
    bossTackle,
    ELEMENTS,
    weakestElements,
    type Element,
  } from '../../lib/tools/boss_calc';
  import { bossMemo, type Boss } from '../../lib/tools/bosses';
  import BossAvatar from './BossAvatar.svelte';
  import PlayerOdds from './PlayerOdds.svelte';
  import { dash } from './format';

  let { boss, onBack }: { boss: Boss; onBack: () => void } = $props();

  let gradeIndex = $state(0);
  const grade = $derived(boss.grades[gradeIndex] ?? boss.grades[0]);
  const weakest = $derived(grade ? weakestElements(grade) : []);
  const memo = $derived(bossMemo(boss.id));

  const TILE: Record<Element, { bg: string; ring: string }> = {
    neutral: { bg: 'rgba(160,160,160,.2)', ring: '#c8c8c8' },
    earth: { bg: 'rgba(176,124,60,.25)', ring: '#d9a066' },
    fire: { bg: 'rgba(220,80,60,.25)', ring: '#ff7a5c' },
    water: { bg: 'rgba(60,140,230,.3)', ring: '#5ab0ff' },
    air: { bg: 'rgba(80,200,120,.25)', ring: '#6ee49a' },
  };

  const MEMO_BLOCKS = [
    {
      kind: 'tap',
      icon: Target,
      tint: 'border-emerald-400/25 bg-emerald-400/[0.08]',
      title: 'text-emerald-300',
    },
    {
      kind: 'warn',
      icon: TriangleAlert,
      tint: 'border-orange-400/25 bg-orange-400/[0.08]',
      title: 'text-orange-300',
    },
    {
      kind: 'forbid',
      icon: Ban,
      tint: 'border-red-400/25 bg-red-400/[0.08]',
      title: 'text-red-300',
    },
  ] as const;

  const pair = (a: number | null, b: number | null) => `${dash(a)} / ${dash(b)}`;
</script>

<article class="flex flex-col gap-2">
  <header class="flex items-center gap-2.5 rounded-xl bg-white/[0.05] p-2">
    <button
      type="button"
      class="grid size-7 shrink-0 place-items-center rounded-md text-text/70 hover:bg-white/10 hover:text-text focus-visible:outline-2 focus-visible:outline-accent"
      aria-label={t('boss.back')}
      title={t('boss.back')}
      onclick={onBack}
    >
      <ChevronLeft size={16} />
    </button>
    <BossAvatar {boss} size="lg" />
    <div class="min-w-0 flex-1">
      <h2 class="text-[13px] leading-tight font-semibold">{boss.name}</h2>
      <p class="text-[11px] text-text/55">
        {t('boss.level', { level: dash(grade?.level ?? null) })}
      </p>
    </div>
  </header>

  {#if boss.grades.length > 1}
    <div class="flex rounded-lg bg-white/[0.06] p-0.5" role="group" aria-label={t('boss.grades')}>
      {#each boss.grades as g, i (g.grade)}
        <button
          type="button"
          class="flex-1 rounded-md py-0.5 text-[11px] focus-visible:outline-2 focus-visible:outline-accent {i ===
          gradeIndex
            ? 'bg-white/[0.14] font-semibold text-text'
            : 'text-text/65 hover:text-text'}"
          aria-pressed={i === gradeIndex}
          onclick={() => (gradeIndex = i)}
        >
          {t('boss.grade', { n: g.grade })}
        </button>
      {/each}
    </div>
  {/if}

  {#if grade}
    <dl class="grid grid-cols-3 gap-1.5 text-center">
      <div class="rounded-lg bg-white/[0.05] p-1.5">
        <dd class="text-[13px] font-semibold">{dash(grade.lifePoints)}</dd>
        <dt class="text-[10px] text-text/55">{t('boss.lifePoints')}</dt>
      </div>
      <div class="rounded-lg bg-white/[0.05] p-1.5">
        <dd class="text-[13px] font-semibold">{pair(grade.actionPoints, grade.movementPoints)}</dd>
        <dt class="text-[10px] text-text/55">{t('boss.apMp')}</dt>
      </div>
      <div class="rounded-lg bg-white/[0.05] p-1.5">
        <dd class="text-[13px] font-semibold">{pair(bossTackle(grade), bossFlee(grade))}</dd>
        <dt class="text-[10px] text-text/55">{t('boss.tackleFlee')}</dt>
      </div>
    </dl>

    <ul class="grid grid-cols-5 gap-1 text-center" aria-label={t('boss.resistances')}>
      {#each ELEMENTS as element (element.id)}
        {@const value = grade[element.field]}
        {@const weak = weakest.includes(element.id)}
        <li
          class="rounded-md py-1 text-[11px] font-bold"
          style:background={TILE[element.id].bg}
          style:outline={weak ? `1px solid ${TILE[element.id].ring}` : undefined}
        >
          {value === null ? '—' : `${value}%`}
          <small class="block text-[9px] font-normal opacity-80">
            {t(`boss.element.${element.id}`)}
          </small>
          {#if weak}<span class="sr-only">({t('boss.weakest')})</span>{/if}
        </li>
      {/each}
    </ul>

    <PlayerOdds {grade} />
  {/if}

  {#if memo}
    <section class="flex flex-col gap-1.5 rounded-xl bg-white/[0.05] p-2.5">
      <h3 class="text-[10px] tracking-wider text-text/55 uppercase">{t('boss.mechanics')}</h3>
      {#each MEMO_BLOCKS as block (block.kind)}
        {#if memo[block.kind].length > 0}
          <div class="rounded-lg border px-2 py-1.5 {block.tint}">
            <h4 class="mb-0.5 flex items-center gap-1.5 text-[11px] font-semibold {block.title}">
              <block.icon size={13} aria-hidden="true" />
              {t(`boss.memo.${block.kind}`)}
            </h4>
            <ul class="list-disc pl-4 text-[12px] leading-snug text-text/90">
              {#each memo[block.kind] as line, i (i)}
                <li>{line}</li>
              {/each}
            </ul>
          </div>
        {/if}
      {/each}
      <p class="text-[10px] text-text/45">{t('boss.memoCredit')}</p>
    </section>
  {/if}
</article>
