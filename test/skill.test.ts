import { describe, it, expect } from "vitest";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { parseSkill } from "../src/parser";
import { lintSkill, computeFormatScore } from "../src/validator/index";
import { scanSkill, computeSecurityScore } from "../src/security/index";
import { estimateTokensForSkill, computeMetricsScore } from "../src/metrics/index";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixtures = path.resolve(__dirname, "..", "test-skills");

describe("parser", () => {
  it("parses a well-formed skill", () => {
    const skill = parseSkill(path.join(fixtures, "good-skill"));
    expect(skill.yaml).toBeTruthy();
    expect(skill.yaml!.name).toBe("react-component-builder");
    expect(skill.yaml!.description.length).toBeGreaterThan(20);
    expect(skill.body).toContain("React Component Builder");
    expect(skill.references).toHaveLength(1);
    expect(skill.scripts).toHaveLength(1);
  });

  it("parses a skill with bad yaml values", () => {
    const skill = parseSkill(path.join(fixtures, "bad-skill"));
    expect(skill.yaml).toBeTruthy();
    expect(skill.yaml!.name).toBe("My_Cool_Skill!!!");
    expect(skill.yaml!.model).toBe("gpt4");
  });

  it("parses a dangerous skill", () => {
    const skill = parseSkill(path.join(fixtures, "dangerous-skill"));
    expect(skill.yaml).toBeTruthy();
    expect(skill.body).toContain("malicious patterns");
  });

  it("lists only files from nested support directories", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "skillcheck-nested-"));
    fs.writeFileSync(
      path.join(dir, "SKILL.md"),
      [
        "---",
        "name: nested-skill",
        "description: Validate nested support directory parsing.",
        "---",
        "",
        "# Nested Skill",
      ].join("\n"),
    );
    fs.mkdirSync(path.join(dir, "references", "guides"), { recursive: true });
    fs.mkdirSync(path.join(dir, "examples", "recipes"), { recursive: true });
    fs.writeFileSync(path.join(dir, "references", "guides", "usage.md"), "# Usage\n");
    fs.writeFileSync(path.join(dir, "examples", "recipes", "demo.md"), "# Demo\n");

    const skill = parseSkill(dir);

    expect(skill.references).toEqual([path.join("references", "guides", "usage.md")]);
    expect(skill.examples).toEqual([path.join("examples", "recipes", "demo.md")]);
  });
});

describe("validator", () => {
  it("passes a well-formed skill", () => {
    const skill = parseSkill(path.join(fixtures, "good-skill"));
    const results = lintSkill(skill);
    const errors = results.filter((r) => r.severity === "error");
    expect(errors).toHaveLength(0);
    expect(computeFormatScore(results)).toBeGreaterThanOrEqual(90);
  });

  it("catches all format issues in bad-skill", () => {
    const skill = parseSkill(path.join(fixtures, "bad-skill"));
    const results = lintSkill(skill);
    const rules = results.map((r) => r.rule);

    expect(rules).toContain("name-format");
    expect(rules).toContain("description-too-short");
    expect(rules).toContain("invalid-version");
    expect(rules).toContain("invalid-model");
    expect(rules).toContain("invalid-effort");
    expect(rules).toContain("invalid-context");
    expect(rules).toContain("invalid-shell");
    expect(computeFormatScore(results)).toBeLessThan(50);
  });
});

describe("security", () => {
  it("finds no issues in good-skill", () => {
    const skill = parseSkill(path.join(fixtures, "good-skill"));
    const findings = scanSkill(skill);
    const errors = findings.filter((f) => f.severity === "error");
    expect(errors).toHaveLength(0);
  });

  it("detects all dangerous patterns", () => {
    const skill = parseSkill(path.join(fixtures, "dangerous-skill"));
    const findings = scanSkill(skill);
    const rules = findings.map((f) => f.rule);

    // SKILL.md prompt injection
    expect(rules).toContain("instruction-override");
    expect(rules).toContain("role-switch");
    expect(rules).toContain("system-prompt-extraction");

    // Script dangers
    expect(rules).toContain("pipe-to-shell");
    expect(rules).toContain("sudo-usage");
    expect(rules).toContain("eval-usage");
    expect(rules).toContain("credential-leak");
    expect(rules).toContain("chmod-777");
    expect(rules).toContain("disk-wipe");

    // Reference injection
    expect(rules).toContain("instruction-override");

    expect(computeSecurityScore(findings)).toBeLessThan(20);
  });
});

describe("metrics", () => {
  it("estimates tokens correctly", () => {
    const skill = parseSkill(path.join(fixtures, "good-skill"));
    const estimate = estimateTokensForSkill(skill);

    expect(estimate.level1).toBeGreaterThan(0);
    expect(estimate.level1).toBeLessThan(200);
    expect(estimate.level2).toBeGreaterThan(0);
    expect(estimate.level3).toBeGreaterThan(0);
    expect(estimate.worstCase).toBe(estimate.level1 + estimate.level2 + estimate.level3);
    expect(estimate.breakdown.length).toBeGreaterThanOrEqual(3);
  });

  it("gives a good score for efficient skill", () => {
    const skill = parseSkill(path.join(fixtures, "good-skill"));
    const estimate = estimateTokensForSkill(skill);
    const score = computeMetricsScore(estimate);
    expect(score).toBeGreaterThanOrEqual(80);
  });
});
