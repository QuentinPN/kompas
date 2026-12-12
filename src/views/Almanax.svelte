<script module lang="ts">
  import { fetchAlmanax } from '../lib/api';
  import type { AlmanaxDay } from '../lib/types';

  // Cache en mémoire par date (survit au changement d'onglet) ; une plage en cours est partagée.
  const days = new Map<string, AlmanaxDay>();
  const inFlight = new Map<string, Promise<void>>();

  /** Jours `from` à `to` en une requête ; ceux déjà en cache ne sont pas redemandés. */
  function loadRange(from: string, to: string, isos: readonly string[]): Promise<void> {
    if (isos.every((iso) => days.has(iso))) return Promise.resolve();
    const key = `${from}|${to}`;
    let pending = inFlight.get(key);
    if (!pending) {
      pending = fetchAlmanax(from, to, 'fr')
        .then((list) => {
          for (const day of list) days.set(day.date, day);
        })
        .finally(() => inFlight.delete(key));
      inFlight.set(key, pending);
    }
    return pending;
  }
</script>

<script lang="ts">
  import { onMount } from 'svelte';
  import RotateCw from '@lucide/svelte/icons/rotate-cw';
  import DataCredits from '../components/tools/DataCredits.svelte';
  import { nextParisDates, parisDateToInstant } from '../lib/almanax_days';
  import { toParisDate } from '../lib/api';
  import { t } from '../lib/i18n';

  type Entry = { status: 'loading' } | { status: 'error' } | { status: 'ok'; day: AlmanaxDay };

  const UPCOMING_COUNT = 7;
  const now = new Date();
  const todayIso = toParisDate(now);
  const upcomingIsos = nextParisDates(now, UPCOMING_COUNT);
  const allIsos = [todayIso, ...upcomingIsos];

  let entries = $state<Record<string, Entry>>({});

  function show(): void {
    for (const iso of allIsos) {
      const day = days.get(iso);
      entries[iso] = day ? { status: 'ok', day } : { status: 'error' };
    }
  }

  function load(): void {
    for (const iso of allIsos) if (!days.has(iso)) entries[iso] = { status: 'loading' };
    loadRange(todayIso, allIsos.at(-1) ?? todayIso, allIsos).then(show, (error: unknown) => {
      console.error(error);
      show();
    });
  }

  const dayFormat = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  const label = (iso: string) => dayFormat.format(parisDateToInstant(iso));

  const todayEntry = $derived(entries[todayIso]);

  onMount(load);
</script>

{#snippet details(day: AlmanaxDay)}
  <div class="flex flex-col gap-2">
    <h3 class="text-[13px] font-semibold text-accent">{day.bonusName}</h3>
    {#if day.bonusText}
      <p class="text-[12.5px] leading-snug text-text/85">{day.bonusText}</p>
    {/if}
    {#if day.offering.length > 0}
      <div class="text-[10px] tracking-wider text-text/50 uppercase">{t('almanax.offering')}</div>
      <ul class="flex flex-col gap-1.5">
        {#each day.offering as item}
          <li class="flex items-center gap-2 rounded-lg bg-white/5 p-1.5">
            {#if item.imageUrl}
              <img src={item.imageUrl} alt="" class="size-8 shrink-0 object-contain" />
            {:else}
              <span class="size-8 shrink-0 rounded-md bg-white/5"></span>
            {/if}
            <span class="min-w-0 flex-1 text-[12.5px] font-medium">{item.name}</span>
            <span class="text-[12px] font-semibold text-accent">
              {t('almanax.quantity', { count: item.quantity })}
            </span>
          </li>
        {/each}
      </ul>
    {/if}
  </div>
{/snippet}

{#snippet retry()}
  <div class="flex flex-col items-start gap-2">
    <p class="text-[12px] text-text/70" role="alert">{t('almanax.error')}</p>
    <button
      type="button"
      class="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-[12px] font-semibold text-accent-ink hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      onclick={load}
    >
      <RotateCw size={14} />
      {t('almanax.retry')}
    </button>
  </div>
{/snippet}

{#snippet skeleton()}
  <div class="flex animate-pulse flex-col gap-2" role="status" aria-label={t('almanax.loading')}>
    <div class="h-4 w-2/3 rounded bg-white/10"></div>
    <div class="h-3 w-full rounded bg-white/10"></div>
    <div class="h-3 w-5/6 rounded bg-white/10"></div>
    <div class="h-10 w-full rounded-lg bg-white/10"></div>
  </div>
{/snippet}

<section class="flex flex-col gap-3 p-3">
  <article class="rounded-xl border border-white/10 bg-white/[0.04] p-3">
    <header class="mb-2 text-[10px] tracking-wider text-text/50 uppercase">
      {t('almanax.today')} · {label(todayIso)}
    </header>
    {#if todayEntry?.status === 'ok'}
      {@render details(todayEntry.day)}
    {:else if todayEntry?.status === 'error'}
      {@render retry()}
    {:else}
      {@render skeleton()}
    {/if}
  </article>

  <h2 class="mt-1 px-0.5 text-[10px] tracking-wider text-text/50 uppercase">
    {t('almanax.upcoming')}
  </h2>
  <ul class="flex flex-col gap-1.5">
    {#each upcomingIsos as iso (iso)}
      {@const entry = entries[iso]}
      <li class="rounded-lg border border-white/5 bg-white/[0.035] px-2.5 py-2">
        {#if entry?.status === 'ok'}
          <details>
            <summary
              class="flex cursor-pointer items-baseline gap-2 text-[12.5px] focus-visible:outline-2 focus-visible:outline-accent"
            >
              <span class="shrink-0 text-[11px] text-text/60 capitalize">{label(iso)}</span>
              <span class="min-w-0 flex-1 truncate font-medium">{entry.day.bonusName}</span>
            </summary>
            <div class="mt-2">{@render details(entry.day)}</div>
          </details>
        {:else if entry?.status === 'error'}
          <div class="mb-1.5 text-[11px] text-text/60 capitalize">{label(iso)}</div>
          {@render retry()}
        {:else}
          <div class="mb-1.5 text-[11px] text-text/60 capitalize">{label(iso)}</div>
          <div class="h-3.5 w-3/4 animate-pulse rounded bg-white/10"></div>
        {/if}
      </li>
    {/each}
  </ul>
  <DataCredits />
</section>
