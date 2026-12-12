export type GuideStatus = 'gp' | 'certified' | 'public' | 'draft';

export type Pos = { x: number; y: number };

export type GuideSummary = {
  id: number;
  name: string;
  status: GuideStatus;
  lang: string;
  gameType: string;
  descriptionHtml: string;
  nodeImage: string | null;
  likes: number;
  dislikes: number;
  downloads: number;
  updatedAt: string;
  author: string | null;
};

export type GuideStep = {
  id: number;
  name: string | null;
  map: string | null;
  x: number | null;
  y: number | null;
  html: string;
};

export type Guide = Omit<GuideSummary, 'downloads'> & { steps: GuideStep[] };

export type AlmanaxOffering = { name: string; quantity: number; imageUrl: string | null };

/** `bonusText` : texte brut. */
export type AlmanaxDay = {
  date: string;
  bonusName: string;
  bonusText: string;
  offering: AlmanaxOffering[];
};

export type TabRef = { windowLabel: string; tabId: string };

export type FontSize = 's' | 'm' | 'l';

export type Settings = {
  alwaysOnTop: boolean;
  sideButtons: boolean;
  copyAsTravel: boolean;
  /** Met à jour les guides téléchargés dès qu'une version plus récente est publiée. */
  autoUpdateGuides: boolean;
  opacity: number;
  fontSize: FontSize;
  guideLang: string;
  shortcuts: {
    previous: string | null;
    next: string | null;
    copyPosition: string | null;
    openLexicon: string | null;
  };
  activeProfileId: string;
  schemaVersion: 1;
};

export type GuideProgress = {
  currentStep: number;
  /** Step index -> indexes (DOM order) of the checked checkboxes of that step. */
  checked: Record<number, number[]>;
  updatedAt: string;
};

/** Stats du personnage pour l'outil Boss, telles qu'affichées sur sa fiche (Dofus 3). */
export type PlayerStats = { fuite: number; retraitPA: number; retraitPM: number };

export type Profile = {
  id: string;
  name: string;
  progress: Record<number, GuideProgress>;
  /** Absent des profils créés avant l'outil Boss : lire avec `playerStats(profile)`. */
  stats?: PlayerStats;
  /**
   * Outil Tour du Monde : cases cochées ou décochées à la main, par liste puis par ligne (elles
   * priment sur la coche déduite des guides). Absent des profils d'avant l'outil : lire avec
   * `checklistOverrides(profile, listId)`.
   */
  checklists?: Record<string, Record<string, boolean>>;
};
