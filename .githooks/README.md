# Git Hooks

This directory contains git hooks that enforce project standards.

## Installation

Hooks are centralised in `.githooks/` and activated by git via:
```bash
git config core.hooksPath .githooks
```

## Available Hooks

### pre-commit
Lints only the staged `.ts` and `.html` files before the commit is recorded. Fast — surfaces lint errors in seconds without waiting for the full test suite.

**Behaviour:**
- Skips silently if no `.ts`/`.html` files are staged
- Fails immediately if any staged file has a lint error
- Does not run tests — that is pre-push's job

### commit-msg
Prevents AI attribution in commit messages to enforce the "NO AI ATTRIBUTION" rule from AGENTS.md.

**Blocked patterns:**
- `Co-Authored-By: Claude`
- `🤖 Generated with`
- `noreply@anthropic.com`
- `Claude Code`
- etc.

**Example of blocked commit:**
```
feat(walks): add new search feature

Co-Authored-By: Claude Sonnet <noreply@anthropic.com>
```

**This will be rejected with:**
```
❌ COMMIT REJECTED: AI attribution detected in commit message
```

### pre-push
Runs the full set of checks before any push, on every branch:

1. `npm run lint:all` (frontend, server and the GitHub Actions Node 24 check)
2. `npm run typecheck:server`
3. `npm run test` (frontend unit tests)
4. `npm run test:server` (server unit tests)

**Behaviours:**
- Switches to the project's Node.js version with `nvm use` when nvm is installed.
- Blocks the push if any step fails, and prints a timing summary for each step.

**`pre-main`:** pushing to `pre-main` is the way to try a change on staging before it goes on `main`. The Docker build workflow runs for both branches and deploys to staging either way, but only a `main` push tags the image `latest` and publishes release notes. `pre-main` is disposable and can always be force-pushed.

## Optional Post-Push Deployment

Git has no native `post-push` hook. Use `npm run push` instead of `git push` when on `main` to be asked after the push succeeds:

```
Deploy to all environments after the main build succeeds? [y/N]
```

If you answer `y` (or set `DEPLOY_ALL_AFTER_BUILD=1`), the script waits for the Docker build workflow for the pushed commit to finish. If the build succeeds, it triggers the "Deploy to Selected Environments" workflow with `environments=all` and the build's run number as `image_tag`, falling back to `latest` only if the run does not show up in the workflow list in time. On any other branch `npm run push` behaves like a plain `git push`.

## How It Works

1. Hooks live in `.githooks/` (tracked by git).
2. Git uses `core.hooksPath` to run them directly from this directory.
3. Git automatically runs these hooks at the appropriate time.

## Bypassing Hooks (Not Recommended)

If absolutely necessary, you can bypass hooks with:
```bash
git commit --no-verify
```

**However, this violates project standards and should not be used.**
