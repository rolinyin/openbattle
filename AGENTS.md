# Repository Guidelines

## Project Structure & Module Organization
`openbattle` is a TypeScript CLI application. Keep feature code under [`src/`](/Users/yinyuelin/IdeaProjects/openbattle/src) by domain:
- `src/cli/`: command parsing, REPL, and command handlers
- `src/core/`: orchestration, state machine, concurrency, streaming
- `src/adapters/`: provider integrations (`anthropic`, `openai`, `deepseek`, `ark`, `ali`, `zhipu`, `kimi`, `minmax`, `gemini`)
- `src/config/`, `src/scoring/`, `src/export/`, `src/utils/`, `src/types/`

Tests live in [`tests/unit/`](/Users/yinyuelin/IdeaProjects/openbattle/tests/unit). Build artifacts go to `dist/` and should not be edited directly.

## Build, Test, and Development Commands
- `npm run dev`: watch-mode build via esbuild for local iteration.
- `npm run build`: one-time development build to `dist/`.
- `npm run build:prod`: production build (`NODE_ENV=production`).
- `npm run test`: run Vitest once.
- `npm run test:watch`: run Vitest in watch/UI mode.
- `npm run test:coverage`: run tests with coverage report and thresholds.
- `npm run lint`: lint `src/` with ESLint strict TypeScript rules.
- `npm run typecheck`: run `tsc --noEmit`.

For CLI manual checks, use `npm link` then run commands like:
- `openbattle connect` (provider + model selection + API key setup)
- `openbattle models` (manage active models via multi-select)
- `openbattle battle --topic "..."` (default relay mode)
- `openbattle battle --mode classic --topic "..."`

Current interaction notes:
- `openbattle list` has been removed.
- In model selection UIs, `Esc` cancels.
- Multi-select UIs use `Space` to toggle and `Enter` to apply.
- `battle` default mode is `relay`.
- Relay round order is deterministic: first active model drafts, then models improve in active-model order.
- Relay max rounds default to active model count (override with `--max-relay-rounds`).
- Relay supports `--quality-threshold`, `--stabilization-delta`, and `--model-timeout-ms`.
- Relay output includes per-round answer text, score, and reviewer note, plus final answer and model leaderboard.

## Coding Style & Naming Conventions
Use ESM TypeScript with `strict` mode enabled. Follow existing style:
- 2-space indentation, semicolons, single quotes
- file names in lowercase (e.g., `state-machine.ts`, `formatters.ts`)
- exported classes/types in `PascalCase`; functions/variables in `camelCase`

Run `npm run lint && npm run typecheck` before opening a PR.

## Testing Guidelines
Framework: Vitest (`tests/unit/**/*.test.ts` or `*.spec.ts`).  
Coverage uses V8 with `80%` minimum for lines/functions/branches/statements (see `vitest.config.ts` and `.nycrc.json`).

Add unit tests beside existing module suites (e.g., adapter changes in `tests/unit/adapters.test.ts`). Prefer behavior-focused test names like `should stream model output in round 1`.

## Commit & Pull Request Guidelines
This workspace snapshot does not include `.git`, so commit history is not inspectable here. Use clear Conventional Commit format:
- `feat(cli): add battle round flag validation`
- `fix(core): prevent duplicate state transition`

PRs should include:
- concise problem/solution summary
- linked issue (if available)
- test evidence (`npm run test`, coverage/lint/typecheck results)
- sample CLI output or screenshots when changing UX text/flows
