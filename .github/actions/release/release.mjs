// Release action: next semver from Conventional Commits (touching INPUT_PATHS) since the last <prefix>X.Y.Z tag,
// version files, changelog, commit, tag, GitHub or Gitea release (API), back-merge into the dev branch. INPUT_MODE=check only prints.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  MAX_ENTRY_LINES, cargoName, cargoVersion, entryBody, entryHeading, gradleVersion, isReleaseCommit, jsonVersion, nextVersion,
  SEED_ENTRY, commitsInMessage, ensureRelease, releasesApi, latestTag, pathspecs, prependChangelog, setCargoLockVersion, setCargoVersion, setGradleVersion,
  setJsonVersion, writeOutputs,
} from "./lib.mjs";

const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).trim();
const tryGit = (...args) => {
  try {
    return git(...args);
  } catch {
    return null;
  }
};
const lines = (text) => (text ?? "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

const isCargo = (file) => /(^|\/)Cargo\.toml$/.test(file);
const isGradle = (file) => /\.gradle(\.kts)?$/.test(file);
const formatOf = (file) =>
  isCargo(file) ? [cargoVersion, setCargoVersion] : isGradle(file) ? [gradleVersion, setGradleVersion] : [jsonVersion, setJsonVersion];
const readVersion = (file) => (existsSync(file) ? formatOf(file)[0](readFileSync(file, "utf8")) : null);

function writeVersion(file, version) {
  if (!existsSync(file)) return;
  const text = readFileSync(file, "utf8");
  writeFileSync(file, formatOf(file)[1](text, version));
  const lock = join(dirname(file), "Cargo.lock");
  const name = isCargo(file) && cargoName(text);
  if (name && existsSync(lock)) writeFileSync(lock, setCargoLockVersion(readFileSync(lock, "utf8"), name, version));
}

// Parsed commits of `range`, without merge commits' own messages and previous release commits.
function commitsOf(range) {
  const log = git("log", "--format=%P%x1f%B%x1e", ...range);
  return log
    .split("\x1e")
    .map((r) => r.trim())
    .filter(Boolean)
    .map((r) => r.split("\x1f"))
    .filter(([parents, msg]) => parents.trim().split(/\s+/).length < 2 && !isReleaseCommit(msg))
    .flatMap(([, msg]) => commitsInMessage(msg));
}

async function main() {
  const env = process.env;
  const mode = env.INPUT_MODE || "release";
  const files = lines(env.INPUT_VERSION_FILES || "package.json");
  const devBranch = (env.INPUT_DEV_BRANCH ?? "dev").trim();
  const prefix = env.INPUT_TAG_PREFIX?.trim() || "v";
  const changelogFile = (env.INPUT_CHANGELOG || "CHANGELOG.md").trim();
  const paths = pathspecs(lines(env.INPUT_PATHS));
  const branch = env.GITHUB_REF_NAME || git("rev-parse", "--abbrev-ref", "HEAD");
  const onBranch = env.GITHUB_REF ? env.GITHUB_REF.startsWith("refs/heads/") : branch !== "HEAD";
  // Another track of the same workflow may have pushed its release commit since checkout: move onto it, and only
  // then (anything else ahead of HEAD stays out, the push then fails as usual).
  if (mode !== "check" && onBranch) {
    git("fetch", "origin", branch);
    const ahead = lines(git("log", "--format=%s", "HEAD..FETCH_HEAD"));
    if (ahead.length && ahead.every(isReleaseCommit) && tryGit("merge-base", "--is-ancestor", "HEAD", "FETCH_HEAD") !== null) {
      git("reset", "--hard", "FETCH_HEAD");
    }
  }

  const fileVersion = readVersion(files[0]);
  const last = latestTag(lines(git("tag", "--merged", "HEAD")), prefix);
  const commits = commitsOf([last ? `${last}..HEAD` : "HEAD", ...(paths.length ? ["--", ...paths] : [])]);
  const version = nextVersion({ last: last?.slice(prefix.length), fileVersion, commits });
  const previous = last ?? "";
  if (!version) {
    console.log(`No releasable commit since ${last}.`);
    return writeOutputs({ released: false, version: "", previous });
  }
  const tag = `${prefix}${version}`;
  const body = last ? entryBody(commits) : entryBody(commits, MAX_ENTRY_LINES) || SEED_ENTRY;
  console.log(`Next version: ${version} (previous: ${last ?? "none"})\n\n${body}\n`);
  if (mode === "check") return writeOutputs({ released: false, version, previous });

  git("config", "user.name", "github-actions[bot]");
  git("config", "user.email", "41898282+github-actions[bot]@users.noreply.github.com");

  if (tryGit("rev-parse", "-q", "--verify", `refs/tags/${tag}`)) {
    console.log(`${tag} already exists: reusing it.`);
  } else {
    for (const f of files) writeVersion(f, version);
    const changelog = existsSync(changelogFile) ? readFileSync(changelogFile, "utf8") : null;
    writeFileSync(changelogFile, prependChangelog(changelog, entryHeading(version, new Date()), body));
    git("add", "--", changelogFile, ...files.filter(existsSync), ...files.filter(isCargo).map((f) => join(dirname(f), "Cargo.lock")).filter(existsSync));
    git("commit", "-m", `chore(release): ${tag}`);
    git("tag", tag);
    git("push", "--atomic", "origin", `HEAD:refs/heads/${branch}`, `refs/tags/${tag}`);
  }

  let release = { id: "", url: "" };
  if (env.RELEASE_SKIP_GH) console.log("RELEASE_SKIP_GH set: no release on the forge.");
  else {
    release = await ensureRelease({ api: releasesApi(env), tag, body: body || `Release ${tag}`, token: env.INPUT_TOKEN || env.GH_TOKEN });
    if (release.reused) console.log(`Release ${tag} already exists.`);
  }

  writeOutputs({ released: true, version, previous, "release-id": release.id, "release-url": release.url });
  // The release is done: a failed back-merge only warns, so publish jobs still run.
  if (devBranch && tryGit("ls-remote", "--exit-code", "--heads", "origin", devBranch) !== null) {
    try {
      git("fetch", "origin", devBranch);
      git("checkout", "-B", devBranch, `origin/${devBranch}`);
      git("merge", "--no-ff", "-m", `chore(release): merge ${tag} into ${devBranch}`, `${tag}^{commit}`);
      git("push", "origin", `HEAD:refs/heads/${devBranch}`);
    } catch {
      tryGit("merge", "--abort");
      console.log(`::warning::Back-merge of ${tag} into ${devBranch} failed (conflict?): merge ${branch} into ${devBranch} by hand.`);
    }
  }
}

try {
  await main();
} catch (err) {
  console.error(`::error::${err.message}`);
  process.exit(1);
}
