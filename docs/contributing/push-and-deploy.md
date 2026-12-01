# Pushing and deploying

Detail behind the **Git Workflow** and **Deployment Dialect** sections of [AGENTS.md](../../AGENTS.md). Read it before the first push of a session.

## Contributor workflow (no push rights)

- Work on a branch, never on `main`. Name it `<type>/<issue-number>-<short-description>`, for example `fix/123-album-save-button`, cut from an up-to-date `main`. One branch per ticket.
- Commit to that branch with the same commit rules as everyone else: conventional subject ending in `(ref #NNN)`, Markdown body with `## What's new` and `## Technical changes`, no AI attribution. Committing still needs the user to ask.
- When the user asks to push, push the branch to the user's fork (`gh repo fork --remote` sets one up if it does not exist), then open a pull request against `main` with `gh pr create`. Report the pull request URL. Never push to `origin/main`, and do not ask for approval to do so.
- The pull request title is the commit subject, and its description is the commit body. A maintainer integrates the change onto `main` as a single commit, and release notes are generated from that text, so write both for members reading the Release Notes pages.
- Later changes for the same ticket go to the same branch and the same pull request. Each further push still needs the user to ask. Before the branch has been pushed, fold fixes into its commit; once it has been pushed, add new commits so reviewers can see what changed, and do not force-push unless the user asks.
- Leave integrating the pull request to a maintainer: do not complete it yourself, do not switch on GitHub's automatic completion for it, and do not trigger any deployment. The **Deployment Dialect** section does not apply: a contributor's push deploys nothing, and "push" always means the branch.
- Keep the branch current by rebasing it onto `main`. Do not bring `main` into the branch any other way.

## Full deploy (push rights only)

- Never encode deployment scope in the commit message
- Push the commit to `main`
- Wait for `build-push-and-deploy-ngx-ramblers-docker-image.yml` to complete successfully for that pushed commit. "Successfully" means the run's overall conclusion is `success` (`gh run view <databaseId> --json conclusion -q .conclusion`), not just that the staging deploy step passed. If a later job such as the upload-worker deploy failed on an infra blip, run `gh run rerun <databaseId> --failed` and wait for `success`; the deploy workflow refuses a build whose conclusion is `failure`. Never use `allow_old_image` to get round this
- Trigger `deploy-to-environments.yml` with `environments=all` and `image_tag=<successful build run number>`
- The `image_tag` must be a run number of `build-push-and-deploy-ngx-ramblers-docker-image.yml` and **no other workflow**. Every push also triggers CodeQL and other workflows whose run numbers look plausible but tag months-old images (on 2026-08-23 a CodeQL run number deployed a February image estate-wide). Get the number with `gh run list --workflow=build-push-and-deploy-ngx-ramblers-docker-image.yml --limit 1 --json number,headSha` and confirm the `headSha` matches the pushed commit. When in doubt use `image_tag=latest`, which always points at the newest successful build. The deploy workflow validates the tag and the deploy script asserts each app serves the requested build via `/api/version`
- For terminal-driven flows, `npm run push` prompts for this on `main`
- For agent-driven flows, use `npm run push -- --deploy-all-after-build` or the equivalent `gh` workflow dispatch sequence
