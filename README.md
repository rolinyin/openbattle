# OpenBattle

OpenBattle is a CLI tool for running multi-model AI battles and relay-style answer synthesis.

## Install

```bash
npm install -g openbattle
```

## Quick Start

1. Configure provider and models:

```bash
openbattle connect
```

2. Manage active models:

```bash
openbattle models
```

3. Start a battle:

```bash
openbattle battle --topic "How should we design API versioning?"
```

## Battle Modes

- `relay` (default): models collaborate in sequence (`draft -> improve -> review`) and produce one final answer.
- `classic`: multi-round interaction mode for broader comparison.

Example:

```bash
openbattle battle --mode relay --topic "Build a caching strategy"
openbattle battle --mode classic --rounds 3 --topic "Compare React and Vue"
```

## Useful Commands

- `openbattle` start interactive REPL
- `openbattle connect` configure API key and models
- `openbattle models` toggle active models
- `openbattle battle` run a battle session
- `openbattle export --format markdown` export latest battle log
- `openbattle config` open local config file

## Relay Options

```bash
openbattle battle \
  --mode relay \
  --quality-threshold 9 \
  --stabilization-delta 0.3 \
  --model-timeout-ms 120000
```

- `--quality-threshold`: stop when score reaches threshold
- `--stabilization-delta`: stop when improvement is small
- `--max-relay-rounds`: default is active model count
- `--model-timeout-ms`: timeout per model call

## Config Path

Default config path:

```text
~/.config/openbattle/openbattle.json
```

## License

ISC

