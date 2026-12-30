import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { servedSkillProblem, SKILL_COPIES, SKILL_URL, staleCopies } from "../scripts/sync-skill.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const skill = readFileSync(new URL("../skills/artifacts-space/SKILL.md", import.meta.url), "utf8");

test("should take the skill only from the site's own address", () => {
  assert.equal(SKILL_URL, "https://artifacts.space/skills/artifacts-space/SKILL.md");
});

test("should accept the served skill when the site answers with it", () => {
  assert.equal(servedSkillProblem(200, skill), null);
});

test("should refuse an error page, so it never overwrites the copies", () => {
  assert.match(servedSkillProblem(404, "Not found"), /answered 404/);
  assert.match(servedSkillProblem(200, "<!doctype html><title>artifacts.space</title>"), /did not answer with the artifacts-space skill/);
  assert.match(servedSkillProblem(200, "---\nname: another-skill\ndescription: x\n---\n"), /did not answer/);
});

test("should refuse a body cut short after the frontmatter", () => {
  const frontmatterOnly = skill.slice(0, skill.indexOf("\n---\n", 4) + 5);
  assert.match(servedSkillProblem(200, frontmatterOnly), /no text under it/);
});

test("should name no copy when both match the served text", () => {
  assert.deepEqual(staleCopies(root, skill), []);
});

test("should name every copy that differs", () => {
  assert.deepEqual(staleCopies(root, `${skill}\nA new line.\n`), SKILL_COPIES);
  const onlyPlugin = (file) => (file.includes("plugins") ? "old" : skill);
  assert.deepEqual(staleCopies(root, skill, onlyPlugin), [SKILL_COPIES[1]]);
});
