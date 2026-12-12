import Globe from '@lucide/svelte/icons/globe';
import Languages from '@lucide/svelte/icons/languages';
import Skull from '@lucide/svelte/icons/skull';
import WandSparkles from '@lucide/svelte/icons/wand-sparkles';
import type { Component } from 'svelte';
import { DOFUSDB_DISABLED } from '../../lib/data_source';
import type { MessageKey } from '../../lib/i18n';
import BossTool from './BossTool.svelte';
import GrimoireTool from './GrimoireTool.svelte';
import LexiconTool from './LexiconTool.svelte';

// Outils de l'onglet Outils. Un outil sans `component` est affiché grisé (« Bientôt ») ; pour en
// brancher un, lui donner son composant.

export type Tool = {
  id: string;
  name: MessageKey;
  description: MessageKey;
  icon: Component<{ size?: number }>;
  /** Fond de la pastille d'icône. */
  color: string;
  /** `soon` : rangé sous « Bientôt ». */
  section: 'main' | 'soon';
  component?: Component;
  /** Outil qui lit DofusDB : indisponible tant que `DOFUSDB_DISABLED` est vrai. */
  dofusdb?: boolean;
};

/** Un outil qu'on peut ouvrir : il a un composant et sa source de données n'est pas coupée. */
export const isToolAvailable = (tool: Tool): boolean =>
  tool.component !== undefined && !(tool.dofusdb && DOFUSDB_DISABLED);

export const TOOLS: readonly Tool[] = [
  {
    id: 'grimoire',
    name: 'tools.grimoire.name',
    description: 'tools.grimoire.description',
    icon: WandSparkles,
    color: '#3b2f6b',
    section: 'main',
    component: GrimoireTool,
    dofusdb: true,
  },
  {
    id: 'boss',
    name: 'tools.boss.name',
    description: 'tools.boss.description',
    icon: Skull,
    color: '#6b2f2f',
    section: 'main',
    component: BossTool,
    dofusdb: true,
  },
  {
    id: 'lexicon',
    name: 'tools.lexicon.name',
    description: 'tools.lexicon.description',
    icon: Languages,
    color: '#2f4f6b',
    section: 'main',
    component: LexiconTool,
    dofusdb: true,
  },
  {
    id: 'worldTour',
    name: 'tools.worldTour.name',
    description: 'tools.worldTour.description',
    icon: Globe,
    color: '#2f6b45',
    section: 'soon',
  },
];
