import * as fs from "node:fs";
import * as path from "node:path";
import type { ParsedSkill, TokenEstimate } from "../types/index.js";

const AVG_CHARS_PER_TOKEN = 4;

function estimateTokens(text: string): number {
  return Math.ceil(text.length / AVG_CHARS_PER_TOKEN);
}

export function estimateTokensForSkill(skill: ParsedSkill): TokenEstimate {
  const breakdown: { file: string; tokens: number }[] = [];

  // L1: Metadata (name + description, always loaded)
  const nameStr = skill.yaml?.name ?? "";
  const descStr = skill.yaml?.description ?? "";
  const whenToUse = skill.yaml?.when_to_use ?? "";
  const l1 = estimateTokens(`${nameStr} ${descStr} ${whenToUse}`);
  breakdown.push({ file: "SKILL.md (metadata)", tokens: l1 });

  // L2: SKILL.md body
  const l2 = estimateTokens(skill.body);
  breakdown.push({ file: "SKILL.md (body)", tokens: l2 });

  // L3: All supporting files
  let l3 = 0;
  const supportingDirs = ["references", "examples"] as const;
  for (const dir of supportingDirs) {
    const files = dir === "references" ? skill.references : skill.examples;
    for (const file of files) {
      const fullPath = path.join(skill.dirPath, file);
      if (fs.existsSync(fullPath)) {
        try {
          const content = fs.readFileSync(fullPath, "utf-8");
          const tokens = estimateTokens(content);
          l3 += tokens;
          breakdown.push({ file, tokens });
        } catch {
          // skip unreadable files
        }
      }
    }
  }

  return {
    level1: l1,
    level2: l2,
    level3: l3,
    worstCase: l1 + l2 + l3,
    breakdown,
  };
}

export function computeMetricsScore(estimate: TokenEstimate): number {
  let score = 100;

  // L1 should be small (< 200 tokens)
  if (estimate.level1 > 200) score -= 15;

  // L2 should be under 5k tokens
  if (estimate.level2 > 5000) score -= 20;
  else if (estimate.level2 > 3000) score -= 10;

  // L3 worst case should be reasonable
  if (estimate.worstCase > 30000) score -= 20;
  else if (estimate.worstCase > 20000) score -= 10;

  return Math.max(0, score);
}
