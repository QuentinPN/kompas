<script lang="ts">
  import { onMount } from 'svelte';
  import { getVersion } from '@tauri-apps/api/app';
  import { isTauri } from '@tauri-apps/api/core';
  import Check from '@lucide/svelte/icons/check';
  import Pencil from '@lucide/svelte/icons/pencil';
  import Plus from '@lucide/svelte/icons/plus';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import X from '@lucide/svelte/icons/x';
  import assistantForgeLicense from '../../LICENSES/assistant-forge.txt?raw';
  import GanymedeImport from '../components/GanymedeImport.svelte';
  import ShortcutInput from '../components/ShortcutInput.svelte';
  import { gameData } from '../lib/game_data/state.svelte';
  import { t } from '../lib/i18n';
  import { conflictingAction } from '../lib/shortcut_format';
  import { LANGS, MIN_OPACITY } from '../lib/storage/settings';
  import { installAvailableUpdate, runUpdateCheck, updater } from '../lib/state/updater.svelte';
  import {
    addProfile,
    app,
    deleteProfile,
    renameProfile,
    switchProfile,
    updateSettings,
  } from '../lib/state';
  import type { FontSize, Settings } from '../lib/types';

  const s = $derived(app.state.settings);
  const profiles = $derived(app.state.profiles);
  const failures = $derived(app.shortcutFailures);

  const FONT_SIZES: FontSize[] = ['s', 'm', 'l'];
  const SHORTCUTS: (keyof Settings['shortcuts'])[] = [
    'previous',
    'next',
    'copyPosition',
    'openLexicon',
  ];

  let shortcutConflict = $state<string | null>(null);

  function changeShortcut(action: keyof Settings['shortcuts'], next: string | null) {
    const other = next === null ? null : conflictingAction(s.shortcuts, action, next);
    shortcutConflict = other && t(`settings.shortcut.${other}`);
    if (other === null) updateSettings({ shortcuts: { ...s.shortcuts, [action]: next } });
  }

  // --- Profils ---
  let renamingId = $state<string | null>(null);
  let renameDraft = $state('');
  let deletingId = $state<string | null>(null);
  let newName = $state('');

  function startRename(id: string, name: string) {
    deletingId = null;
    renamingId = id;
    renameDraft = name;
  }

  function commitRename() {
    if (renamingId !== null && renameDraft.trim()) renameProfile(renamingId, renameDraft);
    renamingId = null;
  }

  function submitNew(e: SubmitEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    addProfile(newName);
    newName = '';
  }

  const focusOnMount = (node: HTMLInputElement) => {
    node.focus();
    node.select();
  };

  // --- À propos ---
  let version = $state<string | null>(null);
  onMount(() => {
    if (!isTauri()) return;
    getVersion().then(
      (v) => (version = v),
      () => {},
    );
  });

  const iconButton =
    'grid size-7 shrink-0 place-items-center rounded-md text-text/60 transition-colors hover:bg-white/10 hover:text-text focus-visible:outline-2 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-30';
  const field =
    'h-7 min-w-0 rounded-md border border-white/10 bg-white/5 px-2 text-xs focus-visible:outline-2 focus-visible:outline-accent';
  const card = 'flex flex-col gap-2 rounded-xl border border-white/10 bg-white/5 p-2.5';
  const heading = 'px-0.5 text-[11px] font-semibold tracking-wider text-text/60 uppercase';
  const row = 'flex items-center justify-between gap-2 text-xs';
</script>

{#snippet toggle(label: string, checked: boolean, onchange: (v: boolean) => void, hint?: string)}
  <label class={row}>
    <span class="min-w-0">
      {label}
      {#if hint}<span class="mt-0.5 block text-[11px] text-text/50">{hint}</span>{/if}
    </span>
    <input
      type="checkbox"
      role="switch"
      class="size-4 shrink-0 accent-accent"
      {checked}
      onchange={(e) => onchange(e.currentTarget.checked)}
    />
  </label>
{/snippet}

<section
  class="flex h-full flex-col gap-3 overflow-y-auto p-3 select-none"
  aria-label={t('settings.title')}
>
  <!-- Profils -->
  <div class="flex flex-col gap-1.5">
    <h2 class={heading}>{t('settings.profiles')}</h2>
    <div class={card}>
      <p class="text-[11px] text-text/50">{t('settings.profiles.hint')}</p>
      <ul class="flex flex-col gap-1">
        {#each profiles as profile (profile.id)}
          {@const active = profile.id === s.activeProfileId}
          <li class="flex items-center gap-1">
            {#if renamingId === profile.id}
              <input
                class="{field} flex-1"
                aria-label={t('settings.profile.nameLabel')}
                maxlength="40"
                bind:value={renameDraft}
                use:focusOnMount
                onkeydown={(e) => {
                  if (e.key === 'Enter') commitRename();
                  else if (e.key === 'Escape') renamingId = null;
                }}
                onblur={commitRename}
              />
            {:else if deletingId === profile.id}
              <span class="min-w-0 flex-1 text-xs">
                {t('settings.profile.confirmDelete', { name: profile.name })}
              </span>
              <button
                type="button"
                class="{iconButton} text-red-300 hover:text-red-200"
                aria-label={t('settings.profile.confirm')}
                title={t('settings.profile.confirm')}
                onclick={() => {
                  deleteProfile(profile.id);
                  deletingId = null;
                }}
              >
                <Check size={14} />
              </button>
              <button
                type="button"
                class={iconButton}
                aria-label={t('settings.profile.cancel')}
                title={t('settings.profile.cancel')}
                onclick={() => (deletingId = null)}
              >
                <X size={14} />
              </button>
            {:else}
              <button
                type="button"
                class="flex h-7 min-w-0 flex-1 items-center gap-2 rounded-md px-2 text-left text-xs transition-colors focus-visible:outline-2 focus-visible:outline-accent {active
                  ? 'bg-accent/15 text-accent'
                  : 'hover:bg-white/10'}"
                aria-pressed={active}
                aria-label={t('settings.profile.switch', { name: profile.name })}
                onclick={() => switchProfile(profile.id)}
              >
                <span
                  class="size-1.5 shrink-0 rounded-full {active ? 'bg-accent' : 'bg-transparent'}"
                ></span>
                <span class="truncate">{profile.name}</span>
              </button>
              <button
                type="button"
                class={iconButton}
                aria-label={t('settings.profile.rename', { name: profile.name })}
                title={t('settings.profile.rename', { name: profile.name })}
                onclick={() => startRename(profile.id, profile.name)}
              >
                <Pencil size={13} />
              </button>
              <button
                type="button"
                class={iconButton}
                disabled={profiles.length <= 1}
                aria-label={t('settings.profile.delete', { name: profile.name })}
                title={profiles.length <= 1
                  ? t('settings.profile.deleteLast')
                  : t('settings.profile.delete', { name: profile.name })}
                onclick={() => {
                  renamingId = null;
                  deletingId = profile.id;
                }}
              >
                <Trash2 size={13} />
              </button>
            {/if}
          </li>
        {/each}
      </ul>
      <form class="flex items-center gap-1" onsubmit={submitNew}>
        <input
          class="{field} flex-1"
          placeholder={t('settings.profile.newName')}
          aria-label={t('settings.profile.newName')}
          maxlength="40"
          bind:value={newName}
        />
        <button
          type="submit"
          class={iconButton}
          disabled={!newName.trim()}
          aria-label={t('settings.profile.add')}
          title={t('settings.profile.add')}
        >
          <Plus size={15} />
        </button>
      </form>
      <div class="h-px bg-white/10"></div>
      <GanymedeImport />
    </div>
  </div>

  <!-- Fenêtre -->
  <div class="flex flex-col gap-1.5">
    <h2 class={heading}>{t('settings.window')}</h2>
    <div class={card}>
      {@render toggle(t('settings.alwaysOnTop'), s.alwaysOnTop, (v) =>
        updateSettings({ alwaysOnTop: v }),
      )}
      <label class={row}>
        <span>{t('settings.opacity')}</span>
        <span class="flex items-center gap-2">
          <input
            type="range"
            min={Math.round(MIN_OPACITY * 100)}
            max="100"
            step="1"
            class="w-28 accent-accent"
            value={Math.round(s.opacity * 100)}
            oninput={(e) => updateSettings({ opacity: e.currentTarget.valueAsNumber / 100 })}
          />
          <span class="w-9 text-right text-text/70 tabular-nums">
            {Math.round(s.opacity * 100)}%
          </span>
        </span>
      </label>
      <div class={row} role="group" aria-label={t('settings.fontSize')}>
        <span>{t('settings.fontSize')}</span>
        <span class="flex gap-1">
          {#each FONT_SIZES as size (size)}
            <button
              type="button"
              class="h-7 w-8 rounded-md text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-accent {s.fontSize ===
              size
                ? 'bg-accent text-accent-ink'
                : 'bg-white/5 hover:bg-white/10'}"
              aria-pressed={s.fontSize === size}
              onclick={() => updateSettings({ fontSize: size })}
            >
              {t(`settings.fontSize.${size}`)}
            </button>
          {/each}
        </span>
      </div>
    </div>
  </div>

  <!-- Navigation -->
  <div class="flex flex-col gap-1.5">
    <h2 class={heading}>{t('settings.navigation')}</h2>
    <div class={card}>
      {@render toggle(
        t('settings.sideButtons'),
        s.sideButtons,
        (v) => updateSettings({ sideButtons: v }),
        t('settings.sideButtons.hint'),
      )}
      <div class="h-px bg-white/10"></div>
      <h3 class="text-[11px] text-text/60">{t('settings.shortcuts')}</h3>
      {#each SHORTCUTS as action (action)}
        {@const label = t(`settings.shortcut.${action}`)}
        {@const combo = s.shortcuts[action]}
        <div class="flex flex-col gap-1">
          <span class="text-xs">{label}</span>
          <ShortcutInput
            {label}
            value={combo}
            failed={combo !== null && failures.includes(combo)}
            onChange={(next) => changeShortcut(action, next)}
          />
        </div>
      {/each}
      <p class="text-[11px] text-text/50">{t('settings.shortcut.hint')}</p>
      {#if shortcutConflict}
        <p role="alert" class="text-[11px] text-red-300">
          {t('settings.shortcut.conflict', { action: shortcutConflict })}
        </p>
      {/if}
      {#if failures.length > 0}
        <p role="alert" class="text-[11px] text-red-300">
          {t('settings.shortcut.failed', { combos: failures.join(', ') })}
        </p>
      {/if}
    </div>
  </div>

  <!-- Guides -->
  <div class="flex flex-col gap-1.5">
    <h2 class={heading}>{t('settings.guides')}</h2>
    <div class={card}>
      {@render toggle(
        t('settings.copyAsTravel'),
        s.copyAsTravel,
        (v) => updateSettings({ copyAsTravel: v }),
        t('settings.copyAsTravel.hint'),
      )}
      {@render toggle(t('settings.autoUpdateGuides'), s.autoUpdateGuides, (v) =>
        updateSettings({ autoUpdateGuides: v }),
      )}
      <label class={row}>
        <span>{t('settings.guideLang')}</span>
        <select
          class="{field} w-32"
          value={s.guideLang}
          onchange={(e) => updateSettings({ guideLang: e.currentTarget.value })}
        >
          {#each LANGS as lang (lang)}
            <option value={lang}>{t(`settings.lang.${lang}`)}</option>
          {/each}
        </select>
      </label>
    </div>
  </div>

  <!-- À propos -->
  <div class="flex flex-col gap-1.5 pb-1">
    <h2 class={heading}>{t('settings.about')}</h2>
    <div class={card}>
      <div class={row}>
        <span>{t('app.title')}</span>
        {#if version}<span class="text-text/60">{t('settings.version', { version })}</span>{/if}
      </div>
      <div class="flex items-center gap-2">
        {#if updater.status === 'available'}
          <span class="min-w-0 flex-1 text-xs">
            {t('settings.checkUpdates.available', { version: updater.version ?? '' })}
          </span>
          <button
            type="button"
            class="h-8 shrink-0 rounded-md bg-accent px-3 text-xs font-semibold text-accent-ink hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            onclick={installAvailableUpdate}
          >
            {t('update.install')}
          </button>
        {:else}
          <button
            type="button"
            class="h-8 flex-1 rounded-md bg-white/5 text-xs transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50"
            disabled={updater.status === 'checking' || updater.status === 'installing'}
            onclick={() => runUpdateCheck()}
          >
            {#if updater.status === 'checking'}
              {t('settings.checkUpdates.checking')}
            {:else if updater.status === 'installing'}
              {updater.percent === null
                ? t('update.installing')
                : t('update.downloading', { percent: updater.percent })}
            {:else}
              {t('settings.checkUpdates')}
            {/if}
          </button>
        {/if}
      </div>
      {#if updater.status === 'upToDate'}
        <p class="text-[11px] text-text/60" role="status">{t('settings.checkUpdates.upToDate')}</p>
      {:else if updater.status === 'error'}
        <p class="text-[11px] text-red-300" role="alert">{t('settings.checkUpdates.error')}</p>
      {/if}
      {#if gameData.gameVersion}
        <p class="text-[11px] text-text/60">
          {t('data.version', { version: gameData.gameVersion })}
        </p>
      {/if}
      <p class="text-[11px] leading-snug text-text/60">{t('data.credits')}</p>
      <details class="text-[11px] text-text/60">
        <summary
          class="cursor-pointer rounded hover:text-text focus-visible:outline-2 focus-visible:outline-accent"
        >
          {t('settings.thirdPartyLicenses')}
        </summary>
        <pre
          class="mt-1.5 max-h-60 overflow-auto rounded-md bg-black/20 p-2 font-sans text-[10.5px] leading-snug whitespace-pre-wrap select-text">{assistantForgeLicense}</pre>
      </details>
    </div>
  </div>
</section>
