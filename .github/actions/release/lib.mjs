// Pure helpers of the release and changed actions: semver, Conventional Commits, version files, changelog, globs.
import { appendFileSync } from "node:fs";

const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/;
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const parseSemver = (v) => {
  const m = SEMVER.exec(v ?? "");
  return m ? m.slice(1).map(Number) : null;
};

export function compareSemver(a, b) {
  const [x, y] = [parseSemver(a), parseSemver(b)];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
}

// Highest `<prefix>X.Y.Z` tag among `tags` (`v` ignores `android-v1.4.0`, `android-v` ignores `v1.4.0`), or null.
export function latestTag(tags, prefix = "v") {
  const tag = new RegExp(`^${escapeRe(prefix)}(\\d+\\.\\d+\\.\\d+)$`);
  const versions = tags.map((t) => tag.exec(t.trim())?.[1]).filter(Boolean);
  versions.sort(compareSemver);
  return versions.length ? `${prefix}${versions.at(-1)}` : null;
}

// Git pathspecs of `paths` lines: `:(…)` pathspecs as is, `!glob` excluded, any other line a glob.
export const pathspecs = (lines) =>
  lines.map((l) => (l.startsWith(":") ? l : l.startsWith("!") ? `:(exclude,glob)${l.slice(1)}` : `:(glob)${l}`));

const HEADER = /^(\w+)(?:\(([^)]*)\))?(!)?: (.+)$/;
const BREAKING_FOOTER = /^BREAKING[ -]CHANGE: /m;
export const PATCH_TYPES = ["fix", "perf", "refactor", "revert"];

// { type, scope, breaking, subject } of a commit message; type is null for a non-conventional message.
export function parseCommit(message) {
  const [first, ...rest] = message.trim().split(/\r?\n/);
  const m = HEADER.exec(first.trim());
  if (!m) return { type: null, scope: null, breaking: false, subject: first.trim() };
  return { type: m[1].toLowerCase(), scope: m[2] || null, breaking: !!m[3] || BREAKING_FOOTER.test(rest.join("\n")), subject: m[4].trim() };
}

// Parsed commits of one message: the commit itself, plus each conventional header in its body (squash merges list
// the squashed commits as `* feat: x`).
export function commitsInMessage(message) {
  const body = message.trim().split(/\r?\n/).slice(1);
  const nested = body.map((l) => l.trim().replace(/^[*-] /, "")).filter((l) => HEADER.test(l) && !BREAKING_FOOTER.test(l));
  return [parseCommit(message), ...nested.map(parseCommit)];
}

export const isReleaseCommit = (message) => /^chore\(release\)/.test(message.trim());

const BUMPS = ["patch", "minor", "major"];
const bumpOf = (c) => (c.breaking ? "major" : c.type === "feat" ? "minor" : PATCH_TYPES.includes(c.type) ? "patch" : null);

// Biggest bump the parsed commits call for, or null when none is releasable.
export function bumpType(commits) {
  const rank = Math.max(-1, ...commits.map((c) => BUMPS.indexOf(bumpOf(c))));
  return rank < 0 ? null : BUMPS[rank];
}

export function applyBump(version, bump) {
  const [major, minor, patch] = parseSemver(version);
  if (bump === "major" && major > 0) return `${major + 1}.0.0`;
  if (bump === "major" || bump === "minor") return `${major}.${minor + 1}.0`;
  return `${major}.${minor}.${patch + 1}`;
}

// Version to release, or null. A valid file version above the last tag (or with no tag) is a manual bump and wins.
// `last` is the previous release's version, without the tag prefix.
export function nextVersion({ last, fileVersion, commits }) {
  if (parseSemver(fileVersion) && (!last || compareSemver(fileVersion, last) > 0)) return fileVersion;
  if (!last) return "0.1.0";
  const bump = bumpType(commits);
  return bump ? applyBump(last, bump) : null;
}

export const MAX_ENTRY_LINES = 50;

const bullet = (c) => `- ${c.subject}${c.scope ? ` (${c.scope})` : ""}`;

// Body of the changelog section (also the GitHub release notes); `cap` limits the bullets, then "…".
export function entryBody(commits, cap = Infinity) {
  const groups = [
    ["Changements cassants", commits.filter((c) => c.breaking)],
    ["Nouveautés", commits.filter((c) => !c.breaking && c.type === "feat")],
    ["Corrections", commits.filter((c) => !c.breaking && PATCH_TYPES.includes(c.type))],
  ];
  const lines = [];
  let left = cap;
  for (const [title, list] of groups) {
    if (!list.length || left <= 0) continue;
    lines.push(`${lines.length ? "\n" : ""}### ${title}\n`);
    for (const c of list.slice(0, left)) lines.push(bullet(c));
    if (list.length > left) lines.push("- …");
    left -= list.length;
  }
  return lines.join("\n");
}

// Body of a first release (no previous tag) without listed commit: the file's version seeded as is.
export const SEED_ENTRY = "- Première version suivie.";

export const entryHeading = (version, date) => `## ${version} — ${date.toISOString().slice(0, 10)}`;

// Changelog text with the section inserted after the `# Changelog` header (created when missing), keeping its line endings.
export function prependChangelog(text, heading, body) {
  const eol = text?.includes("\r\n") ? "\r\n" : "\n";
  const section = `${heading}\n\n${body ? `${body}\n\n` : ""}`.replaceAll("\n", eol);
  if (!text?.trim()) return `# Changelog${eol}${eol}${section}`.replace(/(\r?\n)+$/, eol);
  const lines = text.split(eol);
  const header = lines.findIndex((l) => /^# /.test(l));
  if (header < 0) return `# Changelog${eol}${eol}${section}${text}`;
  // Before the first release section, so an intro under the title stays above it; appended when there is none yet.
  const first = lines.findIndex((l, i) => i > header && /^## /.test(l));
  const at = first < 0 ? lines.length : first;
  const before = lines.slice(0, at).join(eol).replace(/(\r?\n|\s)+$/, "");
  const after = lines.slice(at).join(eol);
  return `${before}${eol}${eol}${section}${after}`.replace(/(\r?\n)+$/, eol);
}

// [start, end] offsets of the JSON string value at `path` (keys from the root), or null. Assumes valid JSON.
export function jsonStringAt(text, path) {
  const stack = []; // open containers: { obj, key } with the key that leads to it
  let key = null;
  let expectKey = false;
  const want = JSON.stringify(path);
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      let j = i + 1;
      while (text[j] !== '"') j += text[j] === "\\" ? 2 : 1;
      const str = JSON.parse(text.slice(i, j + 1));
      if (expectKey) {
        key = str;
        expectKey = false;
      } else if (stack.at(-1)?.obj && JSON.stringify([...stack.slice(1).map((s) => s.key), key]) === want) {
        return [i + 1, j];
      }
      i = j;
    } else if (ch === "{" || ch === "[") {
      stack.push({ obj: ch === "{", key });
      expectKey = ch === "{";
    } else if (ch === "}" || ch === "]") {
      stack.pop();
    } else if (ch === ",") {
      expectKey = !!stack.at(-1)?.obj;
    }
  }
  return null;
}

const replaceAt = (text, [start, end], value) => text.slice(0, start) + value + text.slice(end);

// Version string of a JSON file's text (top-level "version"), or null.
export function jsonVersion(text) {
  const at = jsonStringAt(text, ["version"]);
  return at && text.slice(...at);
}

// JSON text with every semver "version" it holds (top level, and package-lock's packages[""]) set to `version`.
// A non-semver value (tauri's "../package.json") is left alone.
export function setJsonVersion(text, version) {
  for (const path of [["version"], ["packages", "", "version"]]) {
    const at = jsonStringAt(text, path);
    if (at && parseSemver(text.slice(...at))) text = replaceAt(text, at, version);
  }
  return text;
}

// [start, end] of the version value in the `[package]` table of a Cargo.toml text, and the package name.
function cargoPackage(text) {
  const m = /^\[package\][^\S\r\n]*\r?$([\s\S]*?)(?=^\[|(?![\s\S]))/m.exec(text);
  if (!m) return null;
  const start = m.index + m[0].length - m[1].length;
  const v = /^version\s*=\s*"([^"]*)"/m.exec(m[1]);
  const name = /^name\s*=\s*"([^"]*)"/m.exec(m[1])?.[1] ?? null;
  if (!v) return { name, at: null };
  const vStart = start + v.index + v[0].length - v[1].length - 1;
  return { name, at: [vStart, vStart + v[1].length] };
}

export function cargoVersion(text) {
  const at = cargoPackage(text)?.at;
  return at ? text.slice(...at) : null;
}

export const cargoName = (text) => cargoPackage(text)?.name ?? null;

export function setCargoVersion(text, version) {
  const at = cargoPackage(text)?.at;
  return at ? replaceAt(text, at, version) : text;
}

// Cargo.lock text with the version of package `name` set to `version`.
export function setCargoLockVersion(text, name, version) {
  return text.replace(new RegExp(`(^\\[\\[package\\]\\]\\r?\\nname = "${escapeRe(name)}"\\r?\\nversion = ")[^"]*`, "m"), `$1${version}`);
}

// [start, end] of group 1 of the first line-start (so uncommented) `key = value` / `key value` assignment, searched
// from `defaultConfig {` first, then from the top; or null.
function gradleAt(text, key, value) {
  const re = new RegExp(`^[^\\S\\r\\n]*${key}\\s*=?\\s*${value}`, "gmd");
  const find = (from) => {
    re.lastIndex = from;
    return re.exec(text)?.indices[1] ?? null;
  };
  const block = /\bdefaultConfig\s*\{/.exec(text);
  return (block && find(block.index)) || find(0);
}

// versionName (single or double quotes) and versionCode (raw token) positions.
const gradleName = (text) => gradleAt(text, "versionName", `["']([^"'\\r\\n]*)["']`);
const gradleCode = (text) => gradleAt(text, "versionCode", `([^\\s/]+)`);

// versionName of a build.gradle(.kts) text, or null.
export const gradleVersion = (text) => {
  const at = gradleName(text);
  return at && text.slice(...at);
};

// Gradle text with versionName set to `version` and versionCode + 1, the rest byte for byte. Throws when versionCode
// is missing or not an integer literal.
export function setGradleVersion(text, version) {
  const code = gradleCode(text);
  const value = code && text.slice(...code);
  if (!/^\d+$/.test(value ?? "")) throw new Error(`versionCode is not an integer literal (${value ?? "missing"})`);
  if (!gradleName(text)) throw new Error("versionName is missing");
  text = replaceAt(text, code, String(Number(value) + 1));
  return replaceAt(text, gradleName(text), version);
}

// Regex of a glob relative to the repo root: `**` spans directories, `*` and `?` stay inside one.
export function globToRegex(glob) {
  let re = "";
  for (let i = 0; i < glob.length; i++) {
    const ch = glob[i];
    if (ch === "*" && glob[i + 1] === "*") {
      const slash = glob[i + 2] === "/";
      re += slash ? "(?:.*/)?" : ".*";
      i += slash ? 2 : 1;
    } else if (ch === "*") re += "[^/]*";
    else if (ch === "?") re += "[^/]";
    else re += ch.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${re}$`);
}

// [{ name, globs }] from `name: glob glob …` lines.
export const parseTargets = (text) =>
  text
    .split(/\r?\n/)
    .map((l) => /^\s*([^:#\s][^:]*):(.*)$/.exec(l))
    .filter(Boolean)
    .map(([, name, globs]) => ({ name: name.trim(), globs: globs.trim().split(/\s+/).filter(Boolean) }));

// Names of the targets with a changed file (every target when `all`, or when `files` is null: no base to diff against).
export function selectTargets(targets, files, all = false) {
  if (all || !files) return targets.map((t) => t.name);
  return targets.filter((t) => t.globs.map(globToRegex).some((re) => files.some((f) => re.test(f)))).map((t) => t.name);
}

// Writes step outputs to $GITHUB_OUTPUT (and prints them).
export function writeOutputs(outputs) {
  const text = Object.entries(outputs).map(([k, v]) => `${k}=${v}\n`).join("");
  process.stdout.write(text);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, text);
}

// Releases API root: GitHub's on github.com, otherwise Gitea's ({server}/api/v1, same release endpoints and fields).
export function releasesApi(env) {
  const server = (env.GITHUB_SERVER_URL || "https://github.com").replace(/\/+$/, "");
  const gitea = env.GITEA_ACTIONS === "true" || server !== "https://github.com";
  const root = gitea ? `${server}/api/v1` : (env.GITHUB_API_URL || "https://api.github.com").replace(/\/+$/, "");
  return `${root}/repos/${env.GITHUB_REPOSITORY}/releases`;
}

// Reuses the release of `tag` or creates it; returns { id, url }. `token` auth works on both GitHub and Gitea.
export async function ensureRelease({ api, tag, body, token, fetch = globalThis.fetch }) {
  const headers = { Accept: "application/json", "Content-Type": "application/json", ...(token && { Authorization: `token ${token}` }) };
  const call = async (url, init) => {
    const res = await fetch(url, { headers, ...init });
    if (!res.ok && !(init.method === "GET" && res.status === 404)) throw new Error(`${init.method} ${url}: ${res.status} ${await res.text()}`);
    return res.ok ? res.json() : null;
  };
  const found = await call(`${api}/tags/${encodeURIComponent(tag)}`, { method: "GET" });
  const release = found ?? (await call(api, { method: "POST", body: JSON.stringify({ tag_name: tag, name: tag, body }) }));
  return { id: release.id, url: release.html_url, reused: Boolean(found) };
}
