import * as fs from "node:fs";
import * as path from "node:path";
import { parse as parseYaml } from "yaml";
import type { ParsedSkill, SkillYamlFrontmatter } from "./types/index.js";

export function parseSkill(skillDir: string): ParsedSkill {
  const resolved = path.resolve(skillDir);
  const dirName = path.basename(resolved);
  const skillMdPath = path.join(resolved, "SKILL.md");

  let yaml: SkillYamlFrontmatter | null = null;
  let body = "";
  let hasYamlFrontmatter = false;

  if (fs.existsSync(skillMdPath)) {
    const raw = fs.readFileSync(skillMdPath, "utf-8");
    const trimmed = raw.trimStart();

    if (trimmed.startsWith("---")) {
      hasYamlFrontmatter = true;
      const endMatch = trimmed.indexOf("\n---", 3);
      if (endMatch !== -1) {
        const yamlStr = trimmed.slice(3, endMatch);
        try {
          yaml = parseYaml(yamlStr) as SkillYamlFrontmatter;
        } catch {
          yaml = null;
        }
        body = trimmed.slice(endMatch + 4).trim();
      }
    } else {
      body = trimmed;
    }
  }

  const references = listSubDir(resolved, "references");
  const examples = listSubDir(resolved, "examples");
  const scripts = listSubDir(resolved, "scripts");
  const assets = listSubDir(resolved, "assets");

  return {
    dirPath: resolved,
    dirName,
    skillMdPath: fs.existsSync(skillMdPath) ? skillMdPath : null,
    yaml,
    body,
    hasYamlFrontmatter,
    references,
    examples,
    scripts,
    assets,
  };
}

function listSubDir(base: string, sub: string): string[] {
  const dir = path.join(base, sub);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.join(sub, path.relative(dir, path.join(entry.parentPath, entry.name))));
}
