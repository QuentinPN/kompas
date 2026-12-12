import { HttpError, httpGetJson, type HttpGetJson } from './platform/http';
import { retryDelayMs, waitRateLimit } from './rate_limit';
import type { AlmanaxDay, Guide, GuideStatus, GuideStep, GuideSummary } from './types';

const GUIDES_API = 'https://ganymede-app.com/api/v2';
const ALMANAX_API = 'https://api.dofusdu.de/dofus3/v1';
/** Jours au plus par requête Almanax (limite de l'API). */
export const ALMANAX_MAX_DAYS = 35;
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

const recordOrNull = (v: unknown): Raw | null =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Raw) : null;

/** Un jour de la réponse Almanax de doduapi (`[{ date, bonus, tribute }]`). */
function toAlmanaxDay(raw: unknown): AlmanaxDay {
  const r = asRecord(raw, 'almanax');
  const bonus = recordOrNull(r.bonus);
  const bonusName = strOrNull(recordOrNull(bonus?.type)?.name);
  if (typeof r.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(r.date) || bonusName === null) {
    throw new Error('Invalid almanax');
  }
  const tribute = recordOrNull(r.tribute);
  const item = recordOrNull(tribute?.item);
  const name = strOrNull(item?.name);
  const images = recordOrNull(item?.image_urls);
  return {
    date: r.date,
    bonusName,
    bonusText: str(bonus?.description),
    offering:
      name === null
        ? []
        : [
            {
              name,
              quantity: num(tribute?.quantity, 1),
              imageUrl: strOrNull(images?.icon) ?? strOrNull(images?.sd),
            },
          ],
  };
}

/** Jours de la réponse Almanax ; un jour mal formé est écarté. */
export function toAlmanaxDays(raw: unknown): AlmanaxDay[] {
  if (!Array.isArray(raw)) throw new Error('Invalid almanax list');
  return raw.flatMap(tryMap(toAlmanaxDay));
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

/** Almanax des jours `from` à `to` (`YYYY-MM-DD`, jours de Paris), `ALMANAX_MAX_DAYS` au plus. */
export async function fetchAlmanax(
  from: string,
  to: string,
  lang: AlmanaxLang = 'fr',
  getJson: HttpGetJson = httpGetJson,
): Promise<AlmanaxDay[]> {
  const days = (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1;
  if (!(days >= 1 && days <= ALMANAX_MAX_DAYS)) throw new RangeError(`Almanax range: ${days} days`);
  const query = `range%5Bfrom%5D=${from}&range%5Bto%5D=${to}`;
  return toAlmanaxDays(await getWithRetry(getJson, `${ALMANAX_API}/${lang}/almanax?${query}`));
}
