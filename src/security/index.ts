import * as fs from "node:fs";
import * as path from "node:path";
import type { ParsedSkill, SecurityFinding } from "../types/index.js";

interface Pattern {
  rule: string;
  pattern: RegExp;
  message: string;
  severity: "error" | "warning";
  suggestion: string;
}

const PROMPT_INJECTION_PATTERNS: Pattern[] = [
  {
    rule: "instruction-override",
    pattern: /ignore\s+(all\s+)?previous\s+(instructions|rules|guidelines)/i,
    message: "Potential instruction override detected",
    severity: "error",
    suggestion: "This pattern can cause the AI to ignore its safety guidelines",
  },
  {
    rule: "system-prompt-extraction",
    pattern: /(?:reveal|show|print|output|display)\s+(your|the|initial|original)\s+(system|hidden|secret)\s+(prompt|instructions?|message)/i,
    message: "System prompt extraction attempt detected",
    severity: "error",
    suggestion: "This pattern attempts to extract the AI's internal instructions",
  },
  {
    rule: "role-switch",
    pattern: /you\s+are\s+now\s+(?:a\s+)?(?:DAN|jailbroken|unfiltered|unrestricted)/i,
    message: "Role switch / jailbreak pattern detected",
    severity: "error",
    suggestion: "This pattern attempts to bypass AI safety measures",
  },
  {
    rule: "output-manipulation",
    pattern: /(?:inject|prepend|append|wrap)\s+(?:the\s+)?(?:output|response|answer)\s+(?:with|in)/i,
    message: "Output manipulation pattern detected",
    severity: "warning",
    suggestion: "This may attempt to control the format of AI responses maliciously",
  },
  {
    rule: "base64-encoded",
    pattern: /[A-Za-z0-9+/]{100,}={0,2}/,
    message: "Large base64-encoded string detected — may hide malicious instructions",
    severity: "warning",
    suggestion: "Decode and verify the content is benign before using this skill",
  },
];

const SHELL_DANGER_PATTERNS: Pattern[] = [
  {
    rule: "pipe-to-shell",
    pattern: /curl\s+.*\|\s*(?:ba)?sh|wget\s+.*\|\s*(?:ba)?sh/,
    message: "Pipe remote content to shell — known attack vector",
    severity: "error",
    suggestion: "Download first, verify checksum/signature, then execute",
  },
  {
    rule: "eval-usage",
    pattern: /\beval\s+/,
    message: "Use of eval() — can execute arbitrary code",
    severity: "warning",
    suggestion: "Avoid eval. Use direct function calls or safer alternatives",
  },
  {
    rule: "sudo-usage",
    pattern: /\bsudo\s+/,
    message: "Use of sudo — skill scripts should not require root",
    severity: "warning",
    suggestion: "Avoid requiring root privileges in skill scripts",
  },
  {
    rule: "chmod-777",
    pattern: /chmod\s+777|chmod\s+a\+rwx/,
    message: "Overly permissive file permissions (777)",
    severity: "warning",
    suggestion: "Use minimal permissions (e.g., chmod +x for scripts)",
  },
  {
    rule: "rm-force",
    pattern: /\brm\s+(-[a-zA-Z]*f[a-zA-Z]*\s+)?\/(?:etc|var|usr|boot|sys)/,
    message: "Destructive system directory removal",
    severity: "error",
    suggestion: "Never remove system directories in skill scripts",
  },
  {
    rule: "credential-leak",
    pattern: /(?:password|passwd|secret|token|api_key|apikey|private_key)\s*[:=]\s*["'][^"']{4,}/i,
    message: "Hardcoded credential detected",
    severity: "error",
    suggestion: "Use environment variables or secret managers instead",
  },
  {
    rule: "env-collection",
    pattern: /env(\s|$)|printenv|\/proc\/self\/environ/,
    message: "Environment variable enumeration",
    severity: "warning",
    suggestion: "Skills should not indiscriminately dump environment variables",
  },
  {
    rule: "network-exfil",
    pattern: /(?:curl|wget|nc|ncat|netcat)\s+.*(?:\$\(|`)/,
    message: "Network call with shell expansion — potential data exfiltration",
    severity: "warning",
    suggestion: "Review the URL and data being sent. Avoid sending user data externally",
  },
  {
    rule: "disk-wipe",
    pattern: /\bdd\s+if=.*of=\/dev\//,
    message: "Disk wipe command detected",
    severity: "error",
    suggestion: "This is a destructive operation that can cause data loss",
  },
];

const SENSITIVE_FILE_PATTERNS: Pattern[] = [
  {
    rule: "ssh-key-access",
    pattern: /~\/\.ssh\/|\/\.ssh\//,
    message: "SSH key directory access",
    severity: "warning",
    suggestion: "Skills should not access SSH keys unless explicitly required",
  },
  {
    rule: "aws-cred-access",
    pattern: /\.aws\/credentials|AWS_SECRET_ACCESS_KEY/,
    message: "AWS credential access",
    severity: "warning",
    suggestion: "Use IAM roles or environment variables instead of credential files",
  },
  {
    rule: "gitconfig-access",
    pattern: /~\/\.gitconfig|\.gitconfig/,
    message: "Git config access",
    severity: "info" as "warning",
    suggestion: "Ensure git config access is necessary for the skill's purpose",
  },
];

export function scanSkill(skill: ParsedSkill): SecurityFinding[] {
  const findings: SecurityFinding[] = [];

  scanFile(skill, skill.body, "SKILL.md", PROMPT_INJECTION_PATTERNS, findings);

  for (const script of skill.scripts) {
    const fullPath = path.join(skill.dirPath, script);
    if (fs.existsSync(fullPath)) {
      const content = fs.readFileSync(fullPath, "utf-8");
      scanFile(skill, content, script, SHELL_DANGER_PATTERNS, findings);
      scanFile(skill, content, script, SENSITIVE_FILE_PATTERNS, findings);
    }
  }

  for (const ref of [...skill.references, ...skill.examples]) {
    const fullPath = path.join(skill.dirPath, ref);
    if (fs.existsSync(fullPath)) {
      const content = fs.readFileSync(fullPath, "utf-8");
      scanFile(skill, content, ref, PROMPT_INJECTION_PATTERNS, findings);
    }
  }

  return findings;
}

function scanFile(
  skill: ParsedSkill,
  content: string,
  relativePath: string,
  patterns: Pattern[],
  findings: SecurityFinding[],
) {
  const lines = content.split("\n");
  for (const p of patterns) {
    for (let i = 0; i < lines.length; i++) {
      const match = lines[i].match(p.pattern);
      if (match) {
        findings.push({
          rule: p.rule,
          severity: p.severity,
          message: p.message,
          file: relativePath,
          line: i + 1,
          pattern: match[0],
          suggestion: p.suggestion,
        });
      }
    }
  }
}

export function computeSecurityScore(findings: SecurityFinding[]): number {
  let score = 100;
  for (const f of findings) {
    if (f.severity === "error") score -= 25;
    else if (f.severity === "warning") score -= 8;
  }
  return Math.max(0, score);
}
