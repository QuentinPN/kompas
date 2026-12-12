// Jeu de données de Kompas, construit depuis les données Ankama extraites par dofusdude
// (releases de dofusdude/dofus3-main). Usage : `pnpm data:build [--game-version 3.8.4.8]`.
// Sortie dans `dist-data/` : fichiers JSON (noms en fr/en/es/pt, + de pour le lexique),
// `images.tar`, `ATTRIBUTION.txt` et `manifest.json` (écrit en dernier).

import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { buildBosses, flaggedOutsideDungeons } from './bosses.ts';
import { assertCounts, buildChecklists, parseCurated, SOUL_STONES } from './checklists.ts';
import { buildCompanions } from './companions.ts';
import { fetchAssets, findRelease, SOURCE_REPO } from './download.ts';
import { buildDungeons } from './dungeons.ts';
import type { ForgeTable } from '../../src/lib/tools/forge_types.ts';
import { buildForge } from './forge.ts';
import { buildGrimoire } from './grimoire.ts';
import { pickEntries, resolveTexts, textIds, type Lang } from './i18n.ts';
import { buildLexicon, dropUnnamed } from './lexicon.ts';
import { pipelineHash, SCHEMA, sha256, stableStringify } from './output.ts';
import { readTarGz, writeTar } from './tar.ts';
import { num, parseDumpKeepingRids, records, recordsByRid, type Raw } from './unity.ts';

export const ATTRIBUTION =
  "Données du jeu © Ankama Games, extraites par dofusdude (dofus3-main). Kompas n'est pas affilié à Ankama.\n";

const ROOT = resolve(import.meta.dirname, '../..');
const MEMOS = join(ROOT, 'src/lib/tools/boss_memos.json');
/** Table du modèle de forgemagie (poids par caractéristique), partagée avec l'application. */
const FORGE_TABLE = join(ROOT, 'src/lib/tools/forge_data.json');
/** Captures du Dofus Ocre, établies à la main ; sans ce fichier, pas de liste Ocre. */
const OCRE = join(ROOT, 'scripts/data/curated/ocre.json');

const JSON_ASSETS = [
  'achievements.json',
  'areas.json',
  'breeds.json',
  'companion_spells.json',
  'companions.json',
  'dungeons.json',
  'effects.json',
  'items.json',
  'maps_information.json',
  'monster_races.json',
  'monsters.json',
  'quests.json',
  'quest_objectives.json',
  'quest_steps.json',
  'spell_levels.json',
  'spell_states.json',
  'spell_variants.json',
  'spells.json',
  'subareas.json',
];
const LANG_ASSETS: Record<Lang, string> = {
  fr: 'fr.json',
  en: 'en.json',
  es: 'es.json',
  pt: 'pt.json',
  de: 'de.json',
};
/** Archives d'images : préfixe des fichiers dans l'archive source, dossier dans `images.tar`. */
const IMAGE_ASSETS = {
  spells: { asset: 'spell_images_48.tar.gz', file: (id: string) => `sort_${id}-48.png` },
  heads: { asset: 'class_head_images_64.tar.gz', file: (id: string) => `Head_${id}-64.png` },
  companions: { asset: 'companion_images_84.tar.gz', file: (id: string) => `square_${id}-84.png` },
  monsters: { asset: 'monster_images_64.tar.gz', file: (id: string) => `${id}-64.png` },
} as const;
type ImageKind = keyof typeof IMAGE_ASSETS;

const log = (line: string) => console.log(`[data] ${line}`);
const mb = (bytes: number) => `${(bytes / 1e6).toFixed(2)} MB`;

async function main() {
  const started = Date.now();
  const { values } = parseArgs({
    options: {
      'game-version': { type: 'string' },
      out: { type: 'string', default: join(ROOT, 'dist-data') },
      cache: { type: 'string', default: join(ROOT, '.cache/dofus3') },
    },
  });
  const outDir = resolve(values.out);

  const release = await findRelease(values['game-version']);
  log(`${SOURCE_REPO} ${release.tag}`);
  const paths = await fetchAssets(
    release,
    [
      ...JSON_ASSETS,
      ...Object.values(LANG_ASSETS),
      ...Object.values(IMAGE_ASSETS).map((i) => i.asset),
    ],
    values.cache,
    log,
  );
  const path = (name: string) => paths.get(name) as string;
  const readJson = async (name: string): Promise<unknown> =>
    JSON.parse(await readFile(path(name), 'utf8'));
  const dump = async (name: string, ...classes: string[]): Promise<Raw[]> =>
    records(await readJson(name), classes);

  // Français chargé en entier : les modèles de description servent à repérer les sorts lancés.
  const frEntries = (await readJson('fr.json')) as { entries: Record<string, string> };

  const memosFile = JSON.parse(await readFile(MEMOS, 'utf8')) as {
    memos?: Record<string, unknown>;
  };
  const memoIds = Object.keys(memosFile.memos ?? {})
    .map(Number)
    .filter(Number.isInteger);

  const monsters = await dump('monsters.json', 'MonsterData');
  const races = await dump('monster_races.json', 'MonsterRaceData');
  const dungeonRows = await dump('dungeons.json', 'DungeonData');
  const { bosses, missing: missingBosses } = buildBosses({
    monsters,
    races,
    dungeons: dungeonRows,
    memoIds,
  });
  const flaggedOnly = flaggedOutsideDungeons(monsters, dungeonRows);

  const breedRows = await dump('breeds.json', 'BreedData');
  const companionRows = await dump('companions.json', 'CompanionData');
  const companionSpells = await dump('companion_spells.json', 'CompanionSpellData');
  const effectRows = await dump('effects.json', 'EffectData');
  const templates = new Map(
    effectRows.map((e) => [num(e.id), frEntries.entries[String(num(e.descriptionId))]]),
  );
  const spellRows = await dump('spells.json', 'SpellData');
  const spellLevels = await dump('spell_levels.json', 'SpellLevelData');
  const grimoire = buildGrimoire({
    breeds: breedRows,
    variants: await dump('spell_variants.json', 'SpellVariantData'),
    spells: spellRows,
    spellLevels,
    effects: effectRows,
    states: await dump('spell_states.json', 'SpellStateData'),
    monsters,
    companionSpells,
    companions: companionRows,
    templateOf: (id) => templates.get(id),
  });
  const companions = buildCompanions(companionRows, companionSpells, spellLevels);

  const subareaRows = await dump('subareas.json', 'SubAreaData');
  const areaRows = await dump('areas.json', 'AreaData');
  const dungeons = buildDungeons(dungeonRows, subareaRows, areaRows);

  // Rids gardés : les effets des objets sont des références vers des `EffectInstanceDice`.
  const itemsDump = parseDumpKeepingRids(await readFile(path('items.json'), 'utf8'));
  const itemRows = records(itemsDump, ['ItemData', 'WeaponData']);
  const forgeTable = JSON.parse(await readFile(FORGE_TABLE, 'utf8')) as ForgeTable;
  const forge = buildForge({
    items: itemRows,
    instances: recordsByRid(itemsDump, ['EffectInstanceDice']),
    effects: effectRows,
    table: forgeTable.stats,
  });
  const questRows = await dump('quests.json', 'QuestData');
  const ocreRaw = await readFile(OCRE, 'utf8').then(
    (raw) => JSON.parse(raw) as unknown,
    (error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return null;
      throw error;
    },
  );
  const stoneIds = new Set<number>(SOUL_STONES.map((s) => s.itemId));
  const checklists = buildChecklists({
    quests: questRows,
    questSteps: await dump('quest_steps.json', 'QuestStepData'),
    objectives: await dump(
      'quest_objectives.json',
      'QuestObjectiveFightMonsterData',
      'QuestObjectiveFightMonstersOnMapData',
      'QuestObjectiveBringSoulToNpcData',
    ),
    dungeons: dungeonRows,
    monsters,
    maps: await dump('maps_information.json', 'MapInformationData'),
    subareas: subareaRows,
    items: itemRows.filter((i) => stoneIds.has(num(i.id))),
    ocre: ocreRaw === null ? null : parseCurated(ocreRaw),
  });
  // Avant toute écriture : un jeu de données incohérent ne remplace pas le précédent.
  assertCounts(checklists.lists);

  const lexicon = {
    items: buildLexicon({ rows: itemRows, iconField: 'iconId' }),
    monsters: buildLexicon({ rows: monsters, iconField: 'gfxId' }),
    spells: buildLexicon({ rows: spellRows, iconField: 'iconId' }),
    companions: buildLexicon({ rows: companionRows, iconField: 'assetId' }),
    breeds: buildLexicon({ rows: breedRows, nameField: 'shortNameId' }),
    areas: buildLexicon({ rows: areaRows }),
    subareas: buildLexicon({ rows: subareaRows }),
    dungeons: buildLexicon({ rows: dungeonRows }),
    quests: buildLexicon({ rows: questRows }),
    achievements: buildLexicon({
      rows: await dump('achievements.json', 'AchievementData'),
      iconField: 'iconId',
    }),
  };

  // Images référencées, recopiées de leurs archives (PNG d'origine).
  const images = new Map<string, Buffer>();
  const imagePath = async (kind: ImageKind, ids: Iterable<number | string>) => {
    const spec = IMAGE_ASSETS[kind];
    const archive = readTarGz(await readFile(path(spec.asset)));
    const byFile = new Map(
      [...archive].map(([name, data]) => [name.split('/').at(-1) ?? name, data]),
    );
    const found = new Map<string, string>();
    for (const id of new Set([...ids].map(String))) {
      const data = byFile.get(spec.file(id));
      if (!data) continue;
      const target = `${kind}/${id}.png`;
      images.set(target, data);
      found.set(id, target);
    }
    return (id: number | string) => found.get(String(id)) ?? null;
  };
  const spellImg = await imagePath(
    'spells',
    grimoire.spells.map((s) => s.iconId),
  );
  const headImg = await imagePath(
    'heads',
    grimoire.breeds.flatMap((b) => [b.heads.male, b.heads.female]),
  );
  const companionImg = await imagePath(
    'companions',
    companions.map((c) => c.assetId),
  );
  const monsterImg = await imagePath(
    'monsters',
    bosses.map((b) => b.gfxId),
  );

  const files: Record<string, unknown> = {
    'bosses.json': { bosses: bosses.map((b) => ({ ...b, img: monsterImg(b.gfxId) })) },
    'grimoire.json': {
      breeds: grimoire.breeds.map((b) => ({
        ...b,
        heads: { male: headImg(b.heads.male), female: headImg(b.heads.female) },
      })),
      spells: grimoire.spells.map((s) => ({ ...s, img: spellImg(s.iconId) })),
      effects: grimoire.effects,
      spellNames: grimoire.spellNames,
      states: grimoire.states,
      monsters: grimoire.monsters,
    },
    'companions.json': {
      companions: companions.map((c) => ({ ...c, img: companionImg(c.assetId) })),
    },
    'dungeons.json': { dungeons },
    'checklists.json': checklists,
    'forge.json': forge.file,
    ...Object.fromEntries(Object.entries(lexicon).map(([k, v]) => [`lexicon-${k}.json`, v])),
  };

  // Textes : une langue à la fois, réduite aux ids cités.
  const ids = textIds(files);
  const texts = new Map<Lang, Map<number, string>>([['fr', pickEntries(frEntries, ids)]]);
  for (const lang of ['en', 'es', 'pt', 'de'] as const) {
    texts.set(lang, pickEntries(await readJson(LANG_ASSETS[lang]), ids));
  }

  await rm(outDir, { recursive: true, force: true });
  await mkdir(outDir, { recursive: true });
  const manifest: { name: string; sha256: string; bytes: number }[] = [];
  const emit = async (name: string, data: Buffer | string) => {
    await writeFile(join(outDir, name), data);
    manifest.push({ name, sha256: sha256(data), bytes: Buffer.byteLength(data) });
  };
  const counts: Record<string, number> = {};
  for (const [name, value] of Object.entries(files)) {
    let resolved = resolveTexts(value, texts);
    if (name.startsWith('lexicon-')) resolved = dropUnnamed(resolved as { n: unknown }[]);
    if (Array.isArray(resolved)) counts[name] = resolved.length;
    await emit(name, stableStringify(resolved));
  }
  await emit('images.tar', writeTar(images));
  await emit('ATTRIBUTION.txt', ATTRIBUTION);
  manifest.sort((a, b) => (a.name < b.name ? -1 : 1));
  const manifestJson = stableStringify({
    schema: SCHEMA,
    gameVersion: release.tag,
    pipelineHash: await pipelineHash(ROOT),
    builtAt: new Date().toISOString(),
    files: manifest,
  });
  await writeFile(join(outDir, 'manifest.json'), manifestJson);

  const kinds = (k: string) => bosses.filter((b) => b.kind === k).length;
  log(
    `bosses: ${bosses.length} (boss ${kinds('boss')}, archmonster ${kinds('archmonster')}, other ${kinds('other')})`,
  );
  log(`  isBoss flag outside dungeons: ${flaggedOnly.length} ${flaggedOnly.join(',')}`);
  log(`  missing monsters: ${missingBosses.join(',') || 'none'}`);
  log(
    `  isMiniBoss vs kind archmonster mismatches: ${
      bosses
        .filter((b) => b.isMiniBoss !== (b.kind === 'archmonster'))
        .map((b) => b.id)
        .join(',') || 'none'
    }`,
  );
  log(
    `breeds: ${grimoire.breeds.length}, spells: ${grimoire.spells.length} (depth 1: ${grimoire.spells.filter((s) => s.depth === 1).length}, depth 2: ${grimoire.spells.filter((s) => s.depth === 2).length}), effects: ${grimoire.effects.length}`,
  );
  log(`  variant breeds without breed: ${grimoire.skippedVariantBreeds.join(',') || 'none'}`);
  log(
    `companions: ${companions.length}, dungeons: ${dungeons.length} (without subarea: ${dungeons.filter((d) => d.subareas.length === 0).length})`,
  );
  log(
    `checklists: ${checklists.lists
      .map(
        (l) =>
          `${l.id} ${l.items.length} (positions ${l.items.filter((i) => i.pos).length}, no stone ${l.items.filter((i) => !i.stone).length})`,
      )
      .join(', ')}${ocreRaw === null ? ' — no curated/ocre.json, no Ocre list' : ''}`,
  );
  log(
    `lexicon: ${Object.entries(counts)
      .filter(([n]) => n.startsWith('lexicon-'))
      .map(([n, c]) => `${n.slice(8, -5)} ${c}`)
      .join(', ')}`,
  );
  log(
    `forge: ${forge.file.items.length} items, ${forge.file.runes.length} runes, ${forge.file.stats.length} characteristics (runes without a known characteristic: ${forge.unmappedRunes.join(',') || 'none'})`,
  );
  for (const m of forge.mismatches) {
    log(
      `  rune bonuses ${m.key} c${m.c}: game [${m.game.join(',')}], table [${m.table.join(',')}]`,
    );
  }
  log(
    `images: ${images.size} (spells ${grimoire.spells.filter((s) => spellImg(s.iconId)).length}/${grimoire.spells.length}, bosses ${bosses.filter((b) => monsterImg(b.gfxId)).length}/${bosses.length}, companions ${companions.filter((c) => companionImg(c.assetId)).length}/${companions.length})`,
  );
  for (const f of manifest) log(`  ${f.name.padEnd(28)} ${mb(f.bytes)}`);
  log(
    `total ${mb(manifest.reduce((a, f) => a + f.bytes, 0))} in ${((Date.now() - started) / 1000).toFixed(1)} s`,
  );
}

await main();
