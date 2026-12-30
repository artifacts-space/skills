#!/usr/bin/env node
// Keeps the artifacts-space skill here the same as the one artifacts.space
// serves. The site's MCP server hands its own copy of the skill to clients
// that read skills from MCP servers, and serves that text to anyone at
// SKILL_URL. This repository is what `npx skills add` and the plugin install
// from disk, so its copy follows the site's: edit the skill in the app, ship
// it, then run this.
// Plain Node, no dependencies.
// Usage: node scripts/sync-skill.mjs          write the served text to both copies
//        node scripts/sync-skill.mjs --check  fail when a copy differs from it
//        node scripts/sync-skill.mjs --force  write even a text under half the length of a copy

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const SKILL_URL = "https://artifacts.space/skills/artifacts-space/SKILL.md";
export const SKILL_COPIES = ["skills/artifacts-space/SKILL.md", "plugins/artifacts-space/skills/artifacts-space/SKILL.md"];

const FRONTMATTER = /^---\r?\n[\s\S]*?^name: artifacts-space$[\s\S]*?\r?\n---\r?\n/m;

/** The problem with a fetched body, or null when it is the skill: a wrong page must never overwrite the copies. */
export function servedSkillProblem(status, body) {
  if (status !== 200) return `${SKILL_URL} answered ${status}`;
  if (!FRONTMATTER.test(body)) return `${SKILL_URL} did not answer with the artifacts-space skill`;
  // A body cut short after its frontmatter is not the skill either.
  if (!/^# \S/m.test(body.replace(FRONTMATTER, ""))) return `${SKILL_URL} answered with the skill's frontmatter and no text under it`;
  // The skill ends with a newline; a body cut mid-line does not.
  if (!body.endsWith("\n")) return `${SKILL_URL} answered with a skill that stops mid-line`;
  return null;
}

/** True when `served` is under half the length of `current`: more likely a body cut short than an edit, so a write asks for --force. */
export function shrinksTooMuch(current, served) {
  return served.length * 2 < current.length;
}

const sameLines = (text) => text.replace(/\r\n/g, "\n");

/** The copies under `root` that differ from `served`, as repository paths. Line endings are not counted: a Windows checkout may hold CRLF. */
export function staleCopies(root, served, read = (file) => readFileSync(file, "utf8")) {
  return SKILL_COPIES.filter((path) => sameLines(read(join(root, path))) !== sameLines(served));
}

async function fetchServed() {
  // A site that cannot be reached is said as that, apart from a copy that differs.
  const unreachable = (error) => new Error(`could not reach ${SKILL_URL} (${error instanceof Error ? error.message : String(error)}). Nothing was compared or written; try again.`);
  const response = await fetch(SKILL_URL, { redirect: "error", signal: AbortSignal.timeout(20_000) }).catch((error) => {
    throw unreachable(error);
  });
  const body = await response.text().catch((error) => {
    throw unreachable(error);
  });
  const problem = servedSkillProblem(response.status, body);
  if (problem) throw new Error(problem);
  return body;
}

async function main() {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const served = await fetchServed();
  const stale = staleCopies(root, served);
  if (stale.length === 0) {
    console.log("✓ the skill here matches the one artifacts.space serves");
    return;
  }
  if (process.argv.includes("--check")) {
    for (const path of stale) console.error(`✗ ${path} differs from ${SKILL_URL}`);
    console.error("Run `node scripts/sync-skill.mjs`, raise `version` in every manifest, and commit.");
    process.exit(1);
  }
  const cut = stale.filter((path) => shrinksTooMuch(readFileSync(join(root, path), "utf8"), served));
  if (cut.length > 0 && !process.argv.includes("--force")) {
    console.error(`✗ the served skill is under half the length of ${cut.join(" and ")}, which looks cut short. Nothing was written; pass --force if the skill really shrank.`);
    process.exit(1);
  }
  for (const path of stale) writeFileSync(join(root, path), served);
  console.log(`✓ wrote the served skill to ${stale.join(" and ")}. Raise \`version\` in every manifest before you commit.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`✗ ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  });
}
