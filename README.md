# skillcheck

Quality & testing framework for AI Agent Skills — lint, security scan, token estimation.

`skillcheck` is a CLI tool that checks your [Claude Code Skills](https://docs.anthropic.com/en/docs/claude-code/skills) for format correctness, security issues, and token efficiency before publishing.

## Features

- **Format Linting** — Validates SKILL.md structure, YAML frontmatter, naming conventions, and directory layout
- **Security Scanning** — Detects prompt injection, dangerous shell commands, credential leaks, and sensitive file access
- **Token Estimation** — Estimates token usage across metadata, instructions, and reference files
- **CLI & Library** — Use as a command-line tool or import as a Node.js library

## Install

```bash
npm install
npm run build
```

## Usage

### Full Check

```bash
npm run dev -- check ./my-skill
```

Output:

```
  skillcheck v0.1.0
  /path/to/my-skill
  ──────────────────────────────────────────────────

  FORMAT (100/100)
  ✓ All format checks passed

  SECURITY (100/100)
  ✓ No security issues found

  METRICS (100/100)
  L1 (metadata):     ~42 tokens
  L2 (instructions): ~380 tokens
  L3 (references):   ~150 tokens (est.)
  Total worst case:  ~572 tokens

  ──────────────────────────────────────────────────
  Overall: 100/100  ✓ PASS
```

### Individual Commands

```bash
# Format linting only
npm run dev -- lint ./my-skill

# Security scan only
npm run dev -- scan ./my-skill

# Token metrics only
npm run dev -- metrics ./my-skill
```

## Checks

### Format Rules

| Rule | Description |
|------|-------------|
| `missing-skill-md` | SKILL.md must exist |
| `missing-yaml` | YAML frontmatter should be present |
| `name-format` | Name must be lowercase with hyphens |
| `name-restricted` | Name must not contain "anthropic" or "claude" |
| `description-too-short` | Description should be at least 20 characters |
| `invalid-model` | Model must be one of: sonnet, opus, haiku, inherit |
| `body-too-long` | Body should be under 500 lines |

### Security Rules

| Category | Rules |
|----------|-------|
| Prompt Injection | Instruction override, system prompt extraction, role switch / jailbreak, output manipulation, base64 encoding |
| Shell Dangers | `curl \| sh`, `eval`, `sudo`, `chmod 777`, `rm /etc`, `dd` disk wipe, credential leak, env collection, network exfiltration |
| Sensitive Files | SSH key access, AWS credential access, gitconfig access |

## Scoring

Overall score is a weighted average:

- **Format**: 40%
- **Security**: 40%
- **Metrics**: 20%

A skill passes if the overall score >= 60 and security score >= 50.

## Development

```bash
# Install dependencies
npm install

# Type check
npm run lint

# Run tests
npm test

# Run in dev mode
npm run dev -- check ./test-skills/good-skill
```

## License

MIT
