#!/usr/bin/env node
import * as path from "node:path";
import { parseSkill } from "../parser.js";
import { lintSkill, computeFormatScore } from "../validator/index.js";
import { scanSkill, computeSecurityScore } from "../security/index.js";
import { estimateTokensForSkill, computeMetricsScore } from "../metrics/index.js";
import type { QualityReport, Severity } from "../types/index.js";

function main() {
  const args = process.argv.slice(2);

  if (args.length === 0) {
    console.log("Usage: skillcheck <skill-directory>");
    console.log("       skillcheck check <skill-directory>");
    console.log("       skillcheck lint <skill-directory>");
    console.log("       skillcheck scan <skill-directory>");
    console.log("       skillcheck metrics <skill-directory>");
    process.exit(1);
  }

  const command = args[0] === "check" || args[0] === "lint" || args[0] === "scan" || args[0] === "metrics"
    ? args[0]
    : "check";
  const skillPath = args[0] === command ? args[1] : args[0];

  if (!skillPath) {
    console.error("Error: skill directory path is required");
    process.exit(1);
  }

  const resolved = path.resolve(skillPath);
  const skill = parseSkill(resolved);

  if (command === "lint") {
    const results = lintSkill(skill);
    printLintResults(results);
    process.exit(results.some((r) => r.severity === "error") ? 1 : 0);
  }

  if (command === "scan") {
    const findings = scanSkill(skill);
    printScanResults(findings);
    process.exit(findings.some((f) => f.severity === "error") ? 1 : 0);
  }

  if (command === "metrics") {
    const estimate = estimateTokensForSkill(skill);
    printMetrics(estimate);
    process.exit(0);
  }

  // Default: full check
  const report = runFullCheck(skill);
  printReport(report);
  process.exit(report.passed ? 0 : 1);
}

function runFullCheck(skill: ReturnType<typeof parseSkill>): QualityReport {
  const formatResults = lintSkill(skill);
  const securityFindings = scanSkill(skill);
  const tokenEstimate = estimateTokensForSkill(skill);

  const formatScore = computeFormatScore(formatResults);
  const securityScore = computeSecurityScore(securityFindings);
  const metricsScore = computeMetricsScore(tokenEstimate);

  const overall = Math.round((formatScore * 0.4 + securityScore * 0.4 + metricsScore * 0.2));
  const passed = overall >= 60 && securityScore >= 50;

  return {
    skillPath: skill.dirPath,
    skillName: skill.yaml?.name ?? skill.dirName,
    format: { score: formatScore, results: formatResults },
    security: { score: securityScore, findings: securityFindings },
    metrics: { score: metricsScore, tokenEstimate },
    overall,
    passed,
  };
}

function printReport(report: QualityReport) {
  const B = "\x1b[1m";
  const R = "\x1b[0m";
  const green = "\x1b[32m";
  const red = "\x1b[31m";
  const yellow = "\x1b[33m";
  const cyan = "\x1b[36m";
  const dim = "\x1b[2m";
  const gray = "\x1b[90m";

  console.log("");
  console.log(`  ${B}skillcheck v0.1.0${R}`);
  console.log(`  ${gray}${report.skillPath}${R}`);
  console.log(`  ${gray}${"─".repeat(50)}${R}`);

  // Format
  console.log("");
  console.log(`  ${B}FORMAT${R} ${dim}(${report.format.score}/100)${R}`);
  for (const r of report.format.results) {
    const icon = r.severity === "error" ? `${red}✗${R}` : r.severity === "warning" ? `${yellow}⚠${R}` : `${cyan}i${R}`;
    const dimMsg = r.suggestion ? `\n  ${gray}  → ${r.suggestion}${R}` : "";
    console.log(`  ${icon} ${r.message}${dimMsg}`);
  }
  if (report.format.results.length === 0) {
    console.log(`  ${green}✓${R} All format checks passed`);
  }

  // Security
  console.log("");
  console.log(`  ${B}SECURITY${R} ${dim}(${report.security.score}/100)${R}`);
  for (const f of report.security.findings) {
    const icon = f.severity === "error" ? `${red}✗${R}` : `${yellow}⚠${R}`;
    const line = f.line ? `:${f.line}` : "";
    const dimMsg = f.suggestion ? `\n  ${gray}  → ${f.suggestion}${R}` : "";
    console.log(`  ${icon} ${f.message} ${dim}(${f.file}${line})${R}${dimMsg}`);
  }
  if (report.security.findings.length === 0) {
    console.log(`  ${green}✓${R} No security issues found`);
  }

  // Metrics
  console.log("");
  console.log(`  ${B}METRICS${R} ${dim}(${report.metrics.score}/100)${R}`);
  const est = report.metrics.tokenEstimate;
  console.log(`  ${green}L1${R} (metadata):     ~${est.level1.toLocaleString()} tokens`);
  console.log(`  ${green}L2${R} (instructions): ~${est.level2.toLocaleString()} tokens`);
  console.log(`  ${green}L3${R} (references):   ~${est.level3.toLocaleString()} tokens (est.)`);
  console.log(`  ${B}Total worst case:${R} ~${est.worstCase.toLocaleString()} tokens`);

  // Score
  console.log("");
  console.log(`  ${gray}${"─".repeat(50)}${R}`);
  const overallIcon = report.passed ? `${green}✓ PASS${R}` : `${red}✗ FAIL${R}`;
  console.log(`  ${B}Overall: ${report.overall}/100${R}  ${overallIcon}`);
  console.log("");
}

function printLintResults(results: import("../types/index.js").CheckResult[]) {
  for (const r of results) {
    const icon = r.severity === "error" ? "✗" : r.severity === "warning" ? "⚠" : "i";
    const tag = r.severity === "error" ? "[ERROR]" : r.severity === "warning" ? "[WARN]" : "[INFO]";
    console.log(`${icon} ${tag} ${r.rule}: ${r.message}`);
    if (r.suggestion) console.log(`  → ${r.suggestion}`);
  }
  if (results.length === 0) console.log("✓ All format checks passed");
}

function printScanResults(findings: import("../types/index.js").SecurityFinding[]) {
  for (const f of findings) {
    const icon = f.severity === "error" ? "✗" : "⚠";
    const tag = f.severity === "error" ? "[ERROR]" : "[WARN]";
    const line = f.line ? `:${f.line}` : "";
    console.log(`${icon} ${tag} ${f.rule}: ${f.message} (${f.file}${line})`);
    if (f.pattern) console.log(`  pattern: ${f.pattern}`);
    if (f.suggestion) console.log(`  → ${f.suggestion}`);
  }
  if (findings.length === 0) console.log("✓ No security issues found");
}

function printMetrics(estimate: import("../types/index.js").TokenEstimate) {
  console.log(`L1 (metadata):     ~${estimate.level1.toLocaleString()} tokens`);
  console.log(`L2 (instructions): ~${estimate.level2.toLocaleString()} tokens`);
  console.log(`L3 (references):   ~${estimate.level3.toLocaleString()} tokens (est.)`);
  console.log(`Total worst case:  ~${estimate.worstCase.toLocaleString()} tokens`);
  console.log("");
  console.log("Breakdown:");
  for (const item of estimate.breakdown) {
    console.log(`  ${item.file}: ~${item.tokens.toLocaleString()} tokens`);
  }
}

main();
