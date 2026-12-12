<script lang="ts">
  import Pencil from '@lucide/svelte/icons/pencil';
  import { t } from '../../lib/i18n';
  import { activeProfile, updatePlayerStats } from '../../lib/state';
  import { playerStats } from '../../lib/storage/profiles';
  import { playerOdds } from '../../lib/tools/boss_calc';
  import type { BossGrade } from '../../lib/tools/bosses';
  import type { PlayerStats } from '../../lib/types';

  let { grade }: { grade: BossGrade } = $props();

  const KEYS = ['fuite', 'retraitPA', 'retraitPM'] as const satisfies (keyof PlayerStats)[];

  const stats = $derived(playerStats(activeProfile()));
  const odds = $derived(playerOdds(grade, stats));
  const rows = $derived([
    { label: 'boss.odds.flee', value: odds.flee },
    { label: 'boss.odds.removeAp', value: odds.removeAp },
    { label: 'boss.odds.removeMp', value: odds.removeMp },
  ]);

  let editing = $state(false);
  let draft = $state<PlayerStats>({ fuite: 0, retraitPA: 0, retraitPM: 0 });

  function edit(): void {
    draft = { ...stats };
    editing = true;
  }

  function save(event: SubmitEvent): void {
    event.preventDefault();
    updatePlayerStats(draft);
    editing = false;
  }

  const percent = (value: number) => Math.round(value * 100);
</script>

<section
  class="flex flex-col gap-1.5 rounded-xl border border-accent/25 bg-accent/[0.09] p-2.5"
  aria-labelledby="boss-you"
>
  <div class="flex items-center gap-2">
    <h3 id="boss-you" class="text-[12px] font-bold text-accent">{t('boss.you')}</h3>
    <span class="min-w-0 flex-1 truncate text-right text-[10.5px] text-text/60">
      {t('boss.stats', stats)}
    </span>
    {#if !editing}
      <button
        type="button"
        class="grid size-6 shrink-0 place-items-center rounded-md text-text/70 hover:bg-white/10 hover:text-text focus-visible:outline-2 focus-visible:outline-accent"
        aria-label={t('boss.editStats')}
        title={t('boss.editStats')}
        onclick={edit}
      >
        <Pencil size={13} />
      </button>
    {/if}
  </div>

  {#if editing}
    <form class="flex flex-col gap-1.5" onsubmit={save}>
      <div class="grid grid-cols-3 gap-1.5">
        {#each KEYS as key (key)}
          <label class="flex flex-col gap-0.5 text-[10px] text-text/65">
            {t(`boss.stat.${key}`)}
            <input
              type="number"
              min="0"
              step="1"
              inputmode="numeric"
              required
              bind:value={draft[key]}
              class="w-full rounded-md bg-white/[0.08] px-1.5 py-1 text-[12px] text-text outline-none select-text focus-visible:outline-2 focus-visible:outline-accent"
            />
          </label>
        {/each}
      </div>
      <p class="text-[10px] text-text/50">{t('boss.statsHint')}</p>
      <div class="flex justify-end gap-1.5">
        <button
          type="button"
          class="rounded-md px-2.5 py-1 text-[11px] text-text/70 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-accent"
          onclick={() => (editing = false)}
        >
          {t('boss.cancel')}
        </button>
        <button
          type="submit"
          class="rounded-md bg-accent px-2.5 py-1 text-[11px] font-semibold text-accent-ink hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          {t('boss.save')}
        </button>
      </div>
    </form>
  {/if}

  {#each rows as row (row.label)}
    <div>
      <div class="flex justify-between text-[12px]">
        <span>{t(row.label)}</span>
        <b>{row.value === null ? '—' : t('boss.percent', { n: percent(row.value) })}</b>
      </div>
      <div class="mt-0.5 h-1.5 rounded-full bg-white/10" aria-hidden="true">
        <div
          class="h-full rounded-full bg-accent"
          style:width="{row.value === null ? 0 : percent(row.value)}%"
        ></div>
      </div>
    </div>
  {/each}
</section>
