<script module lang="ts">
  export type GuideRowModel = {
    id: number;
    name: string;
    author: string | null;
    nodeImage: string | null;
  };
</script>

<script lang="ts">
  import CircleCheck from '@lucide/svelte/icons/circle-check';
  import CircleMinus from '@lucide/svelte/icons/circle-minus';
  import Download from '@lucide/svelte/icons/download';
  import EllipsisVertical from '@lucide/svelte/icons/ellipsis-vertical';
  import LoaderCircle from '@lucide/svelte/icons/loader-circle';
  import Play from '@lucide/svelte/icons/play';
  import RefreshCw from '@lucide/svelte/icons/refresh-cw';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import { t } from '../lib/i18n';
  import { avatarGradient, guideStatus, stepProgress } from '../lib/library';

  // Une ligne de la bibliothèque : avatar, nom, auteur, progression, puis télécharger / ouvrir,
  // badge de mise à jour et menu (mettre à jour, supprimer) pour un guide déjà téléchargé.
  let {
    guide,
    cached,
    stepCount,
    currentStep,
    hasUpdate,
    busy,
    onOpen,
    onDownload,
    onUpdate,
    onDelete,
    onForget,
  }: {
    guide: GuideRowModel;
    cached: boolean;
    /** Nombre d'étapes de la copie locale (inconnu si non téléchargé). */
    stepCount: number | null;
    /** Étape courante (0-based) ; `null` si le guide n'a pas été commencé. */
    currentStep: number | null;
    hasUpdate: boolean;
    /** Téléchargement ou mise à jour en cours. */
    busy: boolean;
    onOpen: () => void;
    onDownload: () => void;
    onUpdate: () => void;
    onDelete: () => void;
    /** Retire le guide du profil actif (absent : pas d'entrée de menu). */
    onForget?: () => void;
  } = $props();

  const progress = $derived(
    cached && currentStep !== null && stepCount !== null
      ? stepProgress(currentStep, stepCount)
      : null,
  );

  const done = $derived(
    progress !== null &&
      currentStep !== null &&
      guideStatus({ currentStep }, stepCount ?? 0) === 'done',
  );

  let imageFailed = $state(false);
  let menuOpen = $state(false);
  let confirming = $state<'delete' | 'forget' | null>(null);
  let menuButton: HTMLButtonElement | undefined = $state();
  let menuEl: HTMLElement | undefined = $state();

  function toggleMenu() {
    menuOpen = !menuOpen;
    confirming = null;
  }

  function closeMenu() {
    menuOpen = false;
    confirming = null;
  }

  // Le menu est en position fixe : il n'est pas rogné par le défilement de la liste, et remonte
  // au-dessus du bouton quand il manque de place en bas.
  $effect(() => {
    if (!menuOpen || !menuEl || !menuButton) return;
    // Relu quand le contenu change (confirmation de suppression).
    void confirming;
    const anchor = menuButton.getBoundingClientRect();
    const box = menuEl.getBoundingClientRect();
    const below = anchor.bottom + 4;
    const top = below + box.height > window.innerHeight - 4 ? anchor.top - box.height - 4 : below;
    menuEl.style.top = `${Math.max(4, top)}px`;
    menuEl.style.left = `${Math.max(4, Math.min(anchor.right - box.width, window.innerWidth - box.width - 4))}px`;
    menuEl.querySelector<HTMLElement>('[role="menuitem"], button')?.focus();
  });

  function onWindowPointerDown(e: PointerEvent) {
    if (!menuOpen) return;
    const target = e.target as Node;
    if (!menuEl?.contains(target) && !menuButton?.contains(target)) closeMenu();
  }

  function onMenuKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeMenu();
      menuButton?.focus();
    }
  }

  const iconButton =
    'grid size-7 shrink-0 place-items-center rounded-md text-text/70 transition-colors hover:bg-white/10 hover:text-text focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-50';
  const menuItem =
    'flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-accent/15 hover:text-accent focus-visible:bg-accent/15 focus-visible:text-accent focus-visible:outline-none';
</script>

{#snippet info()}
  <div class="truncate text-[12.5px] font-semibold">{guide.name}</div>
  <div class="truncate text-[10.5px] text-text/60">
    {#if progress}
      {t('library.step', { n: progress.step, m: stepCount ?? 0 })}
    {:else if cached}
      {t('library.notStarted')}
    {/if}
    {#if guide.author}
      <span class={cached ? 'text-text/40' : ''}>
        {cached ? '·' : ''}
        {t('library.by', { name: guide.author })}
      </span>
    {/if}
  </div>
  {#if progress}
    <div class="mt-1 h-[3px] rounded-sm bg-white/10">
      <div class="h-full rounded-sm bg-accent" style:width="{progress.percent}%"></div>
    </div>
  {/if}
{/snippet}

<svelte:window onpointerdown={onWindowPointerDown} />

<li class="flex items-center gap-2 rounded-[9px] bg-white/[0.035] p-2">
  <div
    class="size-[30px] shrink-0 overflow-hidden rounded-[7px]"
    style:background={guide.nodeImage && !imageFailed ? undefined : avatarGradient(guide.id)}
  >
    {#if guide.nodeImage && !imageFailed}
      <img
        src={guide.nodeImage}
        alt=""
        class="size-full object-cover"
        loading="lazy"
        onerror={() => (imageFailed = true)}
      />
    {/if}
  </div>

  {#if cached}
    <button
      type="button"
      class="min-w-0 flex-1 rounded-md text-left"
      tabindex="-1"
      onclick={onOpen}
    >
      {@render info()}
    </button>
  {:else}
    <div class="min-w-0 flex-1">{@render info()}</div>
  {/if}

  {#if done}
    <span
      class="inline-flex shrink-0 items-center gap-1 rounded-full bg-accent/15 px-1.5 py-0.5 text-[10px] font-semibold text-accent"
    >
      <CircleCheck size={11} />
      {t('library.status.badge')}
    </span>
  {/if}

  {#if hasUpdate}
    <button
      type="button"
      class="shrink-0 rounded-full bg-tag px-2 py-0.5 text-[10px] font-bold text-black hover:brightness-110 focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-60"
      title={t('library.update')}
      disabled={busy}
      onclick={onUpdate}
    >
      {t('library.updateAvailable')}
    </button>
  {/if}

  {#if cached}
    <button
      type="button"
      class={iconButton}
      aria-label={t('library.open', { name: guide.name })}
      onclick={onOpen}
    >
      <Play size={15} class="text-accent" />
    </button>
    <button
      bind:this={menuButton}
      type="button"
      class={iconButton}
      aria-label={t('library.menu', { name: guide.name })}
      aria-haspopup="menu"
      aria-expanded={menuOpen}
      onclick={toggleMenu}
    >
      <EllipsisVertical size={15} />
    </button>
  {:else}
    <button
      type="button"
      class={iconButton}
      aria-label={busy ? t('library.downloading') : t('library.download', { name: guide.name })}
      disabled={busy}
      onclick={onDownload}
    >
      {#if busy}
        <LoaderCircle size={15} class="animate-spin" />
      {:else}
        <Download size={15} class="text-accent" />
      {/if}
    </button>
  {/if}
  {#if menuOpen}
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
    <div
      bind:this={menuEl}
      role="menu"
      tabindex="-1"
      class="fixed z-50 w-44 rounded-[10px] border border-white/10 bg-[#1d2230] p-1.5 text-[12px] shadow-xl"
      onkeydown={onMenuKeydown}
    >
      {#if confirming === 'delete'}
        <p class="px-2.5 py-1.5 text-text/80">{t('library.deleteConfirm')}</p>
        <button
          type="button"
          role="menuitem"
          class="{menuItem} text-red-300 hover:bg-red-400/15 hover:text-red-300"
          onclick={() => {
            closeMenu();
            onDelete();
          }}
        >
          <Trash2 size={14} />
          {t('library.deleteYes')}
        </button>
        <button type="button" role="menuitem" class={menuItem} onclick={closeMenu}>
          {t('library.deleteNo')}
        </button>
      {:else if confirming === 'forget'}
        <p class="px-2.5 py-1.5 text-text/80">{t('library.forgetConfirm')}</p>
        <button
          type="button"
          role="menuitem"
          class="{menuItem} text-red-300 hover:bg-red-400/15 hover:text-red-300"
          onclick={() => {
            closeMenu();
            onForget?.();
          }}
        >
          <CircleMinus size={14} />
          {t('library.forgetYes')}
        </button>
        <button type="button" role="menuitem" class={menuItem} onclick={closeMenu}>
          {t('library.deleteNo')}
        </button>
      {:else}
        {#if hasUpdate}
          <button
            type="button"
            role="menuitem"
            class={menuItem}
            disabled={busy}
            onclick={() => {
              closeMenu();
              onUpdate();
            }}
          >
            <RefreshCw size={14} />
            {t('library.update')}
          </button>
        {/if}
        {#if onForget}
          <button
            type="button"
            role="menuitem"
            class={menuItem}
            onclick={() => (confirming = 'forget')}
          >
            <CircleMinus size={14} />
            {t('library.forget')}
          </button>
        {/if}
        <button
          type="button"
          role="menuitem"
          class={menuItem}
          onclick={() => (confirming = 'delete')}
        >
          <Trash2 size={14} />
          {t('library.delete')}
        </button>
      {/if}
    </div>
  {/if}
</li>
