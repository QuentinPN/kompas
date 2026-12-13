<script lang="ts">
  import House from '@lucide/svelte/icons/house';
  import Plus from '@lucide/svelte/icons/plus';
  import X from '@lucide/svelte/icons/x';
  import { onDestroy } from 'svelte';
  import { t } from '../lib/i18n';
  import {
    canCreateWindows,
    destroyDragGhost,
    hideDragGhost,
    showDragGhost,
  } from '../lib/platform/window';
  import { report } from '../lib/report';
  import { navigate } from '../lib/router.svelte';
  import {
    activateTab,
    app,
    closeOtherTabs,
    closeTab,
    detachTab,
    duplicateTab,
    guideName,
    isControlled,
    moveTab,
    openGuideCount,
  } from '../lib/state';
  import { detachOrigin, MAIN_WINDOW } from '../lib/tabs';

  // Barre d'onglets de la fenêtre principale : clic = activer, glisser = réordonner, glisser hors
  // de la fenêtre = détacher (un fantôme suit le curseur), clic milieu = fermer, clic droit = menu.

  const DRAG_THRESHOLD = 5;
  const reportGhost = report('Fantôme d’onglet');

  const tabs = $derived(app.state.tabs.tabs);
  const activeId = $derived(app.state.tabs.activeId);
  const showControlled = $derived(openGuideCount() > 1);

  let list: HTMLElement | undefined = $state();
  let drag = $state<{
    id: string;
    from: number;
    startX: number;
    startY: number;
    dx: number;
    moving: boolean;
    to: number;
  } | null>(null);
  let suppressClick = false;
  let menu = $state<{ id: string; x: number; y: number } | null>(null);
  let menuEl: HTMLElement | undefined = $state();

  const title = (guideId: number) =>
    guideName(guideId) ?? t('reader.guideFallback', { id: guideId });

  /** Position d'insertion (parmi les autres onglets) pour un pointeur en `clientX`. */
  function dropIndex(clientX: number, draggedId: string): number {
    if (!list) return 0;
    const others = [...list.querySelectorAll<HTMLElement>('[data-tab-id]')].filter(
      (el) => el.dataset.tabId !== draggedId,
    );
    return others.filter((el) => {
      const r = el.getBoundingClientRect();
      return r.left + r.width / 2 < clientX;
    }).length;
  }

  const outsideWindow = (e: PointerEvent) =>
    e.clientX < 0 ||
    e.clientY < 0 ||
    e.clientX > window.innerWidth ||
    e.clientY > window.innerHeight;

  // Fantôme hors de la fenêtre : les positions sont regroupées par image, sans jamais attendre.
  let ghostShown = false;
  let ghostFrame = 0;

  function trackGhost(e: PointerEvent, tabId: string) {
    if (!canCreateWindows()) return;
    if (!outsideWindow(e)) {
      cancelAnimationFrame(ghostFrame);
      ghostFrame = 0;
      if (ghostShown) {
        ghostShown = false;
        hideDragGhost().catch(reportGhost);
      }
      return;
    }
    const at = detachOrigin(e.screenX, e.screenY);
    const guideId = tabs.find((tab) => tab.id === tabId)?.guideId;
    if (guideId === undefined) return;
    ghostShown = true;
    cancelAnimationFrame(ghostFrame);
    ghostFrame = requestAnimationFrame(() => {
      ghostFrame = 0;
      showDragGhost(title(guideId), at).catch(reportGhost);
    });
  }

  /** Fin du glisser (relâché, annulé, focus perdu, barre démontée) : le fantôme disparaît toujours. */
  function endGhost() {
    cancelAnimationFrame(ghostFrame);
    ghostFrame = 0;
    ghostShown = false;
    destroyDragGhost().catch(reportGhost);
  }

  onDestroy(endGhost);

  function onPointerDown(e: PointerEvent, id: string, index: number) {
    if (e.button !== 0 || (e.target as Element).closest('[data-close]')) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag = {
      id,
      from: index,
      startX: e.clientX,
      startY: e.clientY,
      dx: 0,
      moving: false,
      to: index,
    };
  }

  function onPointerMove(e: PointerEvent) {
    if (!drag) return;
    const dx = e.clientX - drag.startX;
    if (!drag.moving && Math.hypot(dx, e.clientY - drag.startY) < DRAG_THRESHOLD) return;
    drag.moving = true;
    drag.dx = dx;
    drag.to = dropIndex(e.clientX, drag.id);
    trackGhost(e, drag.id);
  }

  function onPointerUp(e: PointerEvent) {
    const d = drag;
    drag = null;
    endGhost();
    if (!d?.moving) return;
    suppressClick = true;
    setTimeout(() => (suppressClick = false));
    if (outsideWindow(e) && canCreateWindows()) {
      // La nouvelle fenêtre s'ouvre sous le curseur, sa barre de titre en main.
      detachTab(d.id, detachOrigin(e.screenX, e.screenY));
    } else if (d.to !== d.from) {
      moveTab(d.from, d.to);
    }
  }

  function onClick(e: MouseEvent, id: string) {
    // Clic souris : le focus ne reste pas sur l'onglet, sinon ← / → ne changeraient plus d'étape.
    if (e.detail > 0) (e.currentTarget as HTMLElement).blur();
    if (!suppressClick) activateTab(id);
  }

  function openMenu(e: MouseEvent, id: string) {
    e.preventDefault();
    menu = { id, x: e.clientX, y: e.clientY };
  }

  // Le menu reste dans la fenêtre ; le focus va sur son premier élément.
  $effect(() => {
    if (!menu || !menuEl) return;
    const r = menuEl.getBoundingClientRect();
    menuEl.style.left = `${Math.max(4, Math.min(menu.x, window.innerWidth - r.width - 4))}px`;
    menuEl.style.top = `${Math.max(4, Math.min(menu.y, window.innerHeight - r.height - 4))}px`;
    menuEl.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  });

  function runMenu(action: (id: string) => void) {
    const id = menu?.id;
    menu = null;
    if (id) action(id);
  }

  function onMenuKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault();
      menu = null;
      return;
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const items = [...(menuEl?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
    const at = items.indexOf(document.activeElement as HTMLElement);
    const next = (at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
    items[next]?.focus();
  }

  const iconButton =
    'grid size-7 shrink-0 place-items-center rounded-md text-text/70 transition-colors hover:bg-white/10 hover:text-text focus-visible:outline-2 focus-visible:outline-accent';
  const menuItem =
    'block w-full rounded-md px-2.5 py-1.5 text-left hover:bg-accent/15 hover:text-accent focus-visible:bg-accent/15 focus-visible:text-accent focus-visible:outline-none disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-text';
</script>

<svelte:window
  onpointerdown={(e) => {
    if (menu && !menuEl?.contains(e.target as Node)) menu = null;
  }}
  onblur={() => {
    menu = null;
    endGhost();
  }}
/>

<div class="flex shrink-0 items-end gap-0.5 border-b border-white/5 bg-white/[0.03] px-1 pt-1">
  <button
    type="button"
    class="{iconButton} mb-0.5"
    aria-label={t('reader.home')}
    title={t('reader.home')}
    onclick={() => navigate('guides')}
  >
    <House size={15} />
  </button>

  <div
    bind:this={list}
    role="tablist"
    aria-label={t('reader.tabs')}
    class="flex min-w-0 flex-1 items-end gap-0.5 overflow-x-auto [scrollbar-width:none]"
  >
    {#each tabs as tab, i (tab.id)}
      {@const active = tab.id === activeId}
      {@const dragging = drag?.moving && drag.id === tab.id}
      {@const controlled =
        showControlled && isControlled({ windowLabel: MAIN_WINDOW, tabId: tab.id })}
      <div
        data-tab-id={tab.id}
        role="tab"
        tabindex={active ? 0 : -1}
        aria-selected={active}
        title={title(tab.guideId)}
        class="group relative flex max-w-60 min-w-14 shrink cursor-default touch-none items-center gap-1 rounded-t-lg py-1 pr-1 pl-2 text-[11px] select-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent {active
          ? 'bg-[rgb(17_20_28)] text-text shadow-[inset_0_2px_0_var(--accent)]'
          : 'bg-white/[0.03] text-text/60 hover:bg-white/[0.07] hover:text-text/90'} {dragging
          ? 'z-10 bg-[#232a38] opacity-95 shadow-lg'
          : ''}"
        style:transform={dragging ? `translateX(${drag?.dx ?? 0}px)` : undefined}
        onpointerdown={(e) => onPointerDown(e, tab.id, i)}
        onpointermove={onPointerMove}
        onpointerup={onPointerUp}
        onpointercancel={() => {
          drag = null;
          endGhost();
        }}
        onclick={(e) => onClick(e, tab.id)}
        onkeydown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            activateTab(tab.id);
          }
        }}
        onmousedown={(e) => e.button === 1 && e.preventDefault()}
        onauxclick={(e) => {
          if (e.button === 1) {
            e.preventDefault();
            closeTab(tab.id);
          }
        }}
        oncontextmenu={(e) => openMenu(e, tab.id)}
      >
        {#if controlled}
          <span class="size-1.5 shrink-0 rounded-full bg-accent" title={t('reader.controlledHint')}
          ></span>
        {/if}
        <span class="min-w-0 flex-1 truncate">{title(tab.guideId)}</span>
        <button
          type="button"
          data-close
          tabindex="-1"
          class="grid size-4 shrink-0 place-items-center rounded opacity-60 hover:bg-white/15 hover:opacity-100"
          aria-label={t('reader.closeTab')}
          onclick={(e) => {
            e.stopPropagation();
            closeTab(tab.id);
          }}
        >
          <X size={11} />
        </button>
      </div>
    {/each}
  </div>

  <button
    type="button"
    class="{iconButton} mb-0.5"
    aria-label={t('reader.library')}
    title={t('reader.library')}
    onclick={() => navigate('guides')}
  >
    <Plus size={15} />
  </button>
</div>

{#if menu}
  <div
    bind:this={menuEl}
    role="menu"
    tabindex="-1"
    class="fixed z-50 w-52 rounded-xl border border-white/10 bg-[#1d2230] p-1 text-xs shadow-2xl"
    style:left="{menu.x}px"
    style:top="{menu.y}px"
    onkeydown={onMenuKeydown}
  >
    <button type="button" role="menuitem" class={menuItem} onclick={() => runMenu(closeTab)}>
      {t('reader.menu.close')}
    </button>
    <button
      type="button"
      role="menuitem"
      class={menuItem}
      disabled={tabs.length < 2}
      onclick={() => runMenu(closeOtherTabs)}
    >
      {t('reader.menu.closeOthers')}
    </button>
    <hr class="my-1 border-white/10" />
    <button
      type="button"
      role="menuitem"
      class={menuItem}
      disabled={!canCreateWindows()}
      onclick={() => runMenu((id) => detachTab(id))}
    >
      {t('reader.menu.detach')}
    </button>
    <button type="button" role="menuitem" class={menuItem} onclick={() => runMenu(duplicateTab)}>
      {t('reader.menu.duplicate')}
    </button>
  </div>
{/if}
