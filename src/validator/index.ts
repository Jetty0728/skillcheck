import * as fs from "node:fs";
import * as path from "node:path";
import type { CheckResult, ParsedSkill } from "../types/index.js";
import {
  NAME_MAX_LENGTH,
  DESCRIPTION_MAX_LENGTH,
  COMBINED_DESC_MAX_LENGTH,
  BODY_RECOMMENDED_LINES,
  BODY_RECOMMENDED_WORDS,
  VALID_MODELS,
  VALID_EFFORTS,
  VALID_CONTEXTS,
  VALID_SHELLS,
} from "../types/index.js";

export function lintSkill(skill: ParsedSkill): CheckResult[] {
  const results: CheckResult[] = [];

  checkSkillMd(results, skill);
  checkYamlPresence(results, skill);

  if (skill.yaml) {
    checkName(results, skill);
    checkDescription(results, skill);
    checkVersion(results, skill);
    checkModel(results, skill);
    checkEffort(results, skill);
    checkContext(results, skill);
    checkShell(results, skill);
  }

  checkBodySize(results, skill);
  checkDirectoryStructure(results, skill);
  checkScriptFiles(results, skill);

  return results;
}

function fail(
  results: CheckResult[],
  rule: string,
  msg: string,
  file?: string,
  suggestion?: string,
) {
  results.push({ rule, severity: "error", message: msg, file, suggestion });
}

function warn(
  results: CheckResult[],
  rule: string,
  msg: string,
  file?: string,
  suggestion?: string,
) {
  results.push({ rule, severity: "warning", message: msg, file, suggestion });
}

function info(
  results: CheckResult[],
  rule: string,
  msg: string,
  file?: string,
  suggestion?: string,
) {
  results.push({ rule, severity: "info", message: msg, file, suggestion });
}

function checkSkillMd(results: CheckResult[], skill: ParsedSkill) {
  if (!skill.skillMdPath) {
    fail(results, "missing-skill-md", "SKILL.md file is missing", undefined, "Every skill must have a SKILL.md file in its root directory");
  }
}

function checkYamlPresence(results: CheckResult[], skill: ParsedSkill) {
  if (skill.skillMdPath && !skill.hasYamlFrontmatter) {
    warn(results, "missing-yaml", "SKILL.md has no YAML frontmatter", skill.skillMdPath, "Add YAML frontmatter with at least name and description fields");
  }
}

function checkName(results: CheckResult[], skill: ParsedSkill) {
  const name = skill.yaml!.name;
  if (!name) {
    fail(results, "missing-name", "YAML frontmatter is missing 'name' field", skill.skillMdPath ?? undefined);
    return;
  }

  if (name.length > NAME_MAX_LENGTH) {
    fail(results, "name-too-long", `name is ${name.length} chars, max is ${NAME_MAX_LENGTH}`, skill.skillMdPath ?? undefined, `Shorten the name to ${NAME_MAX_LENGTH} characters or less`);
  }

  if (!/^[a-z][a-z0-9-]*$/.test(name)) {
    fail(results, "name-format", `name "${name}" must be lowercase with hyphens only, start with a letter`, skill.skillMdPath ?? undefined, "Use lowercase letters, digits, and hyphens. No underscores or uppercase");
  }

  if (/anthropic|claude/i.test(name)) {
    fail(results, "name-restricted", `name "${name}" must not contain "anthropic" or "claude"`, skill.skillMdPath ?? undefined);
  }
}

function checkDescription(results: CheckResult[], skill: ParsedSkill) {
  const desc = skill.yaml!.description;
  if (!desc) {
    warn(results, "missing-description", "YAML frontmatter is missing 'description' field — Claude uses this to decide when to auto-invoke", skill.skillMdPath ?? undefined, "Add a description with specific trigger phrases users would actually say");
    return;
  }

  if (desc.length > DESCRIPTION_MAX_LENGTH) {
    fail(results, "description-too-long", `description is ${desc.length} chars, max is ${DESCRIPTION_MAX_LENGTH}`, skill.skillMdPath ?? undefined);
  }

  const combined = desc.length + (skill.yaml!.when_to_use?.length ?? 0);
  if (combined > COMBINED_DESC_MAX_LENGTH) {
    fail(results, "combined-desc-too-long", `description + when_to_use is ${combined} chars, max combined is ${COMBINED_DESC_MAX_LENGTH}`, skill.skillMdPath ?? undefined);
  }

  if (desc.length < 20) {
    warn(results, "description-too-short", `description is only ${desc.length} chars — too vague for reliable auto-invocation`, skill.skillMdPath ?? undefined, "Include specific trigger phrases and scenarios");
  }
}

function checkVersion(results: CheckResult[], skill: ParsedSkill) {
  const ver = skill.yaml!.version;
  if (ver && !/^\d+\.\d+\.\d+/.test(ver)) {
    warn(results, "invalid-version", `version "${ver}" is not valid semver`, skill.skillMdPath ?? undefined, 'Use semantic versioning like "0.1.0"');
  }
}

function checkModel(results: CheckResult[], skill: ParsedSkill) {
  const model = skill.yaml!.model;
  if (model && !(VALID_MODELS as readonly string[]).includes(model)) {
    fail(results, "invalid-model", `model "${model}" is not valid. Must be one of: ${VALID_MODELS.join(", ")}`, skill.skillMdPath ?? undefined);
  }
}

function checkEffort(results: CheckResult[], skill: ParsedSkill) {
  const effort = skill.yaml!.effort;
  if (effort && !(VALID_EFFORTS as readonly string[]).includes(effort)) {
    fail(results, "invalid-effort", `effort "${effort}" is not valid. Must be one of: ${VALID_EFFORTS.join(", ")}`, skill.skillMdPath ?? undefined);
  }
}

function checkContext(results: CheckResult[], skill: ParsedSkill) {
  const ctx = skill.yaml!.context;
  if (ctx && !(VALID_CONTEXTS as readonly string[]).includes(ctx)) {
    warn(results, "invalid-context", `context "${ctx}" is not recognized. Known values: ${VALID_CONTEXTS.join(", ")}`, skill.skillMdPath ?? undefined);
  }
}

function checkShell(results: CheckResult[], skill: ParsedSkill) {
  const shell = skill.yaml!.shell;
  if (shell && !(VALID_SHELLS as readonly string[]).includes(shell)) {
    warn(results, "invalid-shell", `shell "${shell}" is not valid. Must be one of: ${VALID_SHELLS.join(", ")}`, skill.skillMdPath ?? undefined);
  }
}

function checkBodySize(results: CheckResult[], skill: ParsedSkill) {
  if (!skill.body) return;
  const lines = skill.body.split("\n").length;
  const words = skill.body.split(/\s+/).filter(Boolean).length;

  if (lines > BODY_RECOMMENDED_LINES) {
    warn(results, "body-too-long", `SKILL.md body is ${lines} lines, recommended max is ${BODY_RECOMMENDED_LINES}`, skill.skillMdPath ?? undefined, "Move detailed content to references/ directory");
  }

  if (words > 3000) {
    info(results, "body-wordy", `SKILL.md body has ~${words} words (recommended ~${BODY_RECOMMENDED_WORDS}). Consider using references/ for detailed docs`, skill.skillMdPath ?? undefined);
  }
}

function checkDirectoryStructure(results: CheckResult[], skill: ParsedSkill) {
  const allowedDirs = new Set(["references", "examples", "scripts", "assets"]);
  const entries = fs.readdirSync(skill.dirPath, { withFileTypes: true });

  for (const entry of entries) {
    if (entry.isDirectory() && !allowedDirs.has(entry.name)) {
      info(results, "extra-directory", `Unexpected directory "${entry.name}/" — standard dirs are: references, examples, scripts, assets`, path.join(skill.dirPath, entry.name));
    }
  }
}

function checkScriptFiles(results: CheckResult[], skill: ParsedSkill) {
  for (const script of skill.scripts) {
    const fullPath = path.join(skill.dirPath, script);
    try {
      fs.accessSync(fullPath, fs.constants.X_OK);
    } catch {
      info(results, "script-not-executable", `Script "${script}" is not executable`, fullPath, "Run: chmod +x " + script);
    }
  }
}

export function computeFormatScore(results: CheckResult[]): number {
  let score = 100;
  for (const r of results) {
    if (r.severity === "error") score -= 15;
    else if (r.severity === "warning") score -= 5;
  }
  return Math.max(0, score);
}
