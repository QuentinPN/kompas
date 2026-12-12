import { DataSourceDisabledError, DOFUSDB_DISABLED } from './data_source';
import { HttpError, httpGetJson, type HttpGetJson } from './platform/http';
import { retryDelayMs, waitRateLimit } from './rate_limit';
import type { AlmanaxDay, Guide, GuideStatus, GuideStep, GuideSummary } from './types';

const GUIDES_API = 'https://ganymede-app.com/api/v2';
const ALMANAX_API = 'https://api.dofusdb.fr/almanax';
const STATUSES: readonly GuideStatus[] = ['gp', 'certified', 'public', 'draft'];
const MAX_ATTEMPTS = 2;

export type AlmanaxLang = 'fr' | 'en' | 'es' | 'pt';

type Raw = Record<string, unknown>;

function asRecord(v: unknown, what: string): Raw {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new Error(`Invalid ${what}`);
  return v as Raw;
}

const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback);
const strOrNull = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);
const num = (v: unknown, fallback = 0): number =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback;
const numOrNull = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? v : null;

/** Champs communs à la liste et au détail. */
function mapGuideBase(raw: unknown): Omit<GuideSummary, 'downloads'> {
  const r = asRecord(raw, 'guide');
  if (typeof r.id !== 'number' || typeof r.name !== 'string') throw new Error('Invalid guide');
  const user = typeof r.user === 'object' && r.user !== null ? (r.user as Raw) : null;
  return {
    id: r.id,
    name: r.name,
    status: STATUSES.find((s) => s === r.status) ?? 'public',
    lang: str(r.lang),
    gameType: str(r.game_type),
    descriptionHtml: str(r.web_description) || str(r.description),
    nodeImage: strOrNull(r.node_image),
    likes: num(r.likes),
    dislikes: num(r.dislikes),
    updatedAt: str(r.updated_at),
    author: strOrNull(user?.name),
  };
}

export function toGuideSummary(raw: unknown): GuideSummary {
  return { ...mapGuideBase(raw), downloads: num((raw as Raw).downloads) };
}

function toStep(raw: unknown): GuideStep {
  const r = asRecord(raw, 'step');
  if (typeof r.id !== 'number') throw new Error('Invalid step');
  // `map` est le nom du monde (« Incarnam »…) ; absent ou « nomap » : pas de position.
  const map = strOrNull(r.map);
  const hasPosition = map !== null && map !== 'nomap';
  return {
    id: r.id,
    name: strOrNull(r.name),
    map: hasPosition ? map : null,
    x: hasPosition ? numOrNull(r.pos_x) : null,
    y: hasPosition ? numOrNull(r.pos_y) : null,
    html: str(r.web_text),
  };
}

export function toGuide(raw: unknown): Guide {
  const steps = Array.isArray((raw as Raw | null)?.steps) ? ((raw as Raw).steps as unknown[]) : [];
  return { ...mapGuideBase(raw), steps: steps.flatMap(tryMap(toStep)) };
}

/** Applique `fn` en ignorant les entrées malformées au lieu de tout rejeter. */
function tryMap<T, R>(fn: (v: T) => R): (v: T) => R[] {
  return (v) => {
    try {
      return [fn(v)];
    } catch {
      return [];
    }
  };
}

/** Texte localisé (`{fr, en, …}`) ; à défaut de la langue demandée : fr, puis en. */
function localized(v: unknown, lang: AlmanaxLang): string | null {
  if (typeof v !== 'object' || v === null) return null;
  const r = v as Raw;
  for (const l of [lang, 'fr', 'en']) {
    const text = r[l];
    if (typeof text === 'string' && text !== '') return text;
  }
  return null;
}

/** `date` : jour de Paris au format `YYYY-MM-DD` (voir `toParisDate`). */
export function toAlmanaxDay(raw: unknown, lang: AlmanaxLang, date: string): AlmanaxDay {
  const r = asRecord(raw, 'almanax');
  const bonusName = localized(r.name, lang);
  if (bonusName === null) throw new Error('Invalid almanax');
  const items = Array.isArray(r.items) ? (r.items as unknown[]) : [];
  const itemIds = Array.isArray(r.itemIds) ? (r.itemIds as unknown[]) : [];
  const quantities = Array.isArray(r.quantities) ? (r.quantities as unknown[]) : [];
  const offering = itemIds.flatMap((id, i) => {
    const item = items.find(
      (it): it is Raw => typeof it === 'object' && it !== null && (it as Raw).id === id,
    );
    const name = localized(item?.name, lang);
    if (!item || name === null) return [];
    return [{ name, quantity: num(quantities[i], 1), imageUrl: strOrNull(item.img) }];
  });
  const npc = typeof r.npc === 'object' && r.npc !== null ? (r.npc as Raw) : null;
  return {
    date,
    bonusName,
    bonusHtml: localized(r.desc, lang) ?? '',
    offering,
    npcName: localized(npc?.name, lang),
  };
}

/** Jour calendaire à Paris (`YYYY-MM-DD`), quel que soit le fuseau de la machine. */
export function toParisDate(date: Date): string {
  // La locale en-CA formate en `YYYY-MM-DD`.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Paris',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

/**
 * 2 tentatives au plus pour les erreurs réseau et 5xx ; un 429 attend puis rejoue (3 tentatives
 * au plus, décompte séparé) ; les autres 4xx ne sont pas rejoués.
 */
export async function getWithRetry(getJson: HttpGetJson, url: string): Promise<unknown> {
  let rateLimited = 0;
  for (let attempt = 1; ; attempt++) {
    try {
      return await getJson(url);
    } catch (error) {
      if (error instanceof HttpError && error.status === 429) {
        const delay = retryDelayMs(429, error.headers, ++rateLimited);
        if (delay === null) throw error;
        await waitRateLimit(delay);
        attempt--;
        continue;
      }
      const permanent = error instanceof HttpError && error.status < 500;
      if (permanent || attempt >= MAX_ATTEMPTS) throw error;
    }
  }
}

export async function fetchGuides(
  status: GuideStatus,
  getJson: HttpGetJson = httpGetJson,
): Promise<GuideSummary[]> {
  const raw = await getWithRetry(getJson, `${GUIDES_API}/guides?status=${status}`);
  if (!Array.isArray(raw)) throw new Error('Invalid guides list');
  return raw.flatMap(tryMap(toGuideSummary));
}

export async function fetchGuide(id: number, getJson: HttpGetJson = httpGetJson): Promise<Guide> {
  return toGuide(await getWithRetry(getJson, `${GUIDES_API}/guides/${id}`));
}

export async function fetchAlmanax(
  date: Date,
  lang: AlmanaxLang,
  getJson: HttpGetJson = httpGetJson,
): Promise<AlmanaxDay> {
  if (DOFUSDB_DISABLED) throw new DataSourceDisabledError();
  const iso = toParisDate(date);
  const [year, month, day] = iso.split('-');
  const raw = await getWithRetry(getJson, `${ALMANAX_API}?date=${month}/${day}/${year}`);
  return toAlmanaxDay(raw, lang, iso);
}
