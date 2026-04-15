# OpenBattle - Quick Start Guide

## Installation

# Global install (recommended)
npm install -g openbattle

# Or use locally
cd /Users/yinyuelin/IdeaProjects/openbattle
npm link

## First Steps

# 1. Configure Your Models
Add API keys for the AI models you want to use:

```bash
# Interactive setup
openbattle connect

# Or edit config directly
openbattle config
```

Supported models:
- **Claude 3.5** (Anthropic)
- **GPT-4o** (OpenAI)
- **DeepSeek** (DeepSeek)

# 2. Start Your First Battle

```bash
# Run main battle command
openbattle "Explain quantum computing fundamentals"

# With options
openbattle --rounds 5 "What is consciousness?"
```

## Available Commands

```bash
# Start battle
openbattle [topic]

# List models
openbattle list

# Enable/disable models
openbattle models

# Export battle logs
openbattle export --format json
openbattle export --format markdown

# Open config in editor
openbattle config

# Show help
openbattle --help
```

## Battle Features

- Real-time streaming from all models
- Multi-round cross-questioning debate
- User moderation (/stop, /info, /save)
- Blind peer review (Expert 1/2/3)
- Multi-criteria scoring (6 dimensions)
- Tournament ranking system

## Configuration

Config file: \`~/.config/openbattle/openbattle.json\`

Example structure:
\`\`\`json
{
  "version": "1.0.0",
  "active_models": ["claude-3-5", "gpt-4o"],
  "models": [
    {
      "id": "claude-3-5",
      "provider": "anthropic",
      "api_key": "sk-ant-...",
      "enabled": true
    },
    {
      "id": "gpt-4o",
      "provider": "openai",
      "api_key": "sk-...",
      "enabled": true
    }
  ],
  "battle_settings": {
    "max_rounds": 5,
    "peer_review": true
  }
}
\`\`\`

## Quick Test

```bash
# 1. Add API keys
openbattle connect

# 2. Start battle
openbattle "Compare React vs Vue"
```

## Project Status

- Build: ✅ Complete (esbuild + ESM)
- TypeScript: ✅ Strict mode
- Testing: Ready (Vitest configured)
- Documentation: Ready

## Architecture

```
src/
├── cli/           # CLI commands and parser
├── core/          # Battle engine (state, orchestrator, dispatcher)
├── adapters/       # Model API clients
├── config/         # Configuration management
├── scoring/        # Peer review & ranking
├── export/         # Export formatters
└── utils/          # Utilities
```
