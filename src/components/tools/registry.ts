import Anvil from '@lucide/svelte/icons/anvil';
import Globe from '@lucide/svelte/icons/globe';
import Handshake from '@lucide/svelte/icons/handshake';
import Languages from '@lucide/svelte/icons/languages';
import Skull from '@lucide/svelte/icons/skull';
import WandSparkles from '@lucide/svelte/icons/wand-sparkles';
import type { Component } from 'svelte';
import type { MessageKey } from '../../lib/i18n';
import BossTool from './BossTool.svelte';
import CompanionsTool from './CompanionsTool.svelte';
import ForgeTool from './ForgeTool.svelte';
import GrimoireTool from './GrimoireTool.svelte';
import LexiconTool from './LexiconTool.svelte';
import WorldTourTool from './WorldTourTool.svelte';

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
  /** Outil qui lit le jeu de données : affiché une fois les données téléchargées. */
  gameData?: boolean;
};

/** Un outil qu'on peut ouvrir : il a un composant. */
export const isToolAvailable = (tool: Tool): boolean => tool.component !== undefined;

export const TOOLS: readonly Tool[] = [
  {
    id: 'grimoire',
    name: 'tools.grimoire.name',
    description: 'tools.grimoire.description',
    icon: WandSparkles,
    color: '#3b2f6b',
    section: 'main',
    component: GrimoireTool,
    gameData: true,
  },
  {
    id: 'boss',
    name: 'tools.boss.name',
    description: 'tools.boss.description',
    icon: Skull,
    color: '#6b2f2f',
    section: 'main',
    component: BossTool,
    gameData: true,
  },
  {
    id: 'lexicon',
    name: 'tools.lexicon.name',
    description: 'tools.lexicon.description',
    icon: Languages,
    color: '#2f4f6b',
    section: 'main',
    component: LexiconTool,
    gameData: true,
  },
  {
    id: 'companions',
    name: 'tools.companions.name',
    description: 'tools.companions.description',
    icon: Handshake,
    color: '#6b5a2f',
    section: 'main',
    component: CompanionsTool,
    gameData: true,
  },
  {
    id: 'worldTour',
    name: 'tools.worldTour.name',
    description: 'tools.worldTour.description',
    icon: Globe,
    color: '#2f6b45',
    section: 'main',
    component: WorldTourTool,
    gameData: true,
  },
  {
    id: 'forge',
    name: 'tools.forge.name',
    description: 'tools.forge.description',
    icon: Anvil,
    color: '#6b452f',
    section: 'main',
    component: ForgeTool,
    gameData: true,
  },
];
