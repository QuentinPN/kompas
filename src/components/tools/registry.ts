import Globe from '@lucide/svelte/icons/globe';
import Languages from '@lucide/svelte/icons/languages';
import Skull from '@lucide/svelte/icons/skull';
import WandSparkles from '@lucide/svelte/icons/wand-sparkles';
import type { Component } from 'svelte';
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
};

export const TOOLS: readonly Tool[] = [
  {
    id: 'grimoire',
    name: 'tools.grimoire.name',
    description: 'tools.grimoire.description',
    icon: WandSparkles,
    color: '#3b2f6b',
    section: 'main',
    component: GrimoireTool,
  },
  {
    id: 'boss',
    name: 'tools.boss.name',
    description: 'tools.boss.description',
    icon: Skull,
    color: '#6b2f2f',
    section: 'main',
    component: BossTool,
  },
  {
    id: 'lexicon',
    name: 'tools.lexicon.name',
    description: 'tools.lexicon.description',
    icon: Languages,
    color: '#2f4f6b',
    section: 'main',
    component: LexiconTool,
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
