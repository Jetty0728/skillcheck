export interface SkillYamlFrontmatter {
  name?: string;
  description?: string;
  when_to_use?: string;
  version?: string;
  "argument-hint"?: string;
  arguments?: string | string[];
  "disable-model-invocation"?: boolean;
  "user-invocable"?: boolean;
  "allowed-tools"?: string | string[];
  "disallowed-tools"?: string | string[];
  model?: string;
  effort?: string;
  context?: string;
  agent?: string;
  hooks?: Record<string, unknown>;
  paths?: string | string[];
  shell?: string;
}

export interface ParsedSkill {
  dirPath: string;
  dirName: string;
  skillMdPath: string | null;
  yaml: SkillYamlFrontmatter | null;
  body: string;
  hasYamlFrontmatter: boolean;
  references: string[];
  examples: string[];
  scripts: string[];
  assets: string[];
}

export type Severity = "error" | "warning" | "info";

export interface CheckResult {
  rule: string;
  severity: Severity;
  message: string;
  file?: string;
  suggestion?: string;
}

export interface SecurityFinding {
  rule: string;
  severity: Severity;
  message: string;
  file: string;
  line?: number;
  pattern?: string;
  suggestion?: string;
}

export interface TokenEstimate {
  level1: number;
  level2: number;
  level3: number;
  worstCase: number;
  breakdown: {
    file: string;
    tokens: number;
  }[];
}

export interface QualityReport {
  skillPath: string;
  skillName: string;
  format: {
    score: number;
    results: CheckResult[];
  };
  security: {
    score: number;
    findings: SecurityFinding[];
  };
  metrics: {
    score: number;
    tokenEstimate: TokenEstimate;
  };
  overall: number;
  passed: boolean;
}

export const VALID_MODELS = ["sonnet", "opus", "haiku", "inherit"] as const;
export const VALID_EFFORTS = ["low", "medium", "high", "xhigh", "max"] as const;
export const VALID_CONTEXTS = ["fork"] as const;
export const VALID_SHELLS = ["bash", "powershell"] as const;

export const NAME_MAX_LENGTH = 64;
export const DESCRIPTION_MAX_LENGTH = 1024;
export const COMBINED_DESC_MAX_LENGTH = 1536;
export const BODY_RECOMMENDED_LINES = 500;
export const BODY_RECOMMENDED_WORDS = 2000;
