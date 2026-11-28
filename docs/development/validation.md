# Development checks

This guide explains how to inspect the application during development. Run commands from the project root. The commands below describe their effects on source files, generated outputs and databases.

## Inspect source and configuration

| Command                                                                       | Purpose                                                              | Effect                                                |
| ----------------------------------------------------------------------------- | -------------------------------------------------------------------- | ----------------------------------------------------- |
| `npm --prefix frontend test`                                                  | Exercises frontend logic, including voice parsing and gesture timing | Runs source tests without replacing recipe records    |
| `npm --prefix frontend run test:backend`                                      | Exercises Django account and recipe behaviour                        | Creates a temporary database and removes it afterward |
| `backend/.venv/bin/python backend/manage.py check`                            | Inspects Django configuration                                        | Reports configuration issues without changing records |
| `backend/.venv/bin/python backend/manage.py makemigrations --check --dry-run` | Compares models with saved migrations                                | Reports differences without creating migration files  |
| `npm --prefix frontend run format:check`                                      | Inspects frontend and documentation formatting                       | Reports differences without rewriting source          |
| `npm --prefix frontend run format:python:check`                               | Inspects Python formatting                                           | Reports differences without rewriting source          |

Django uses the database selected by the environment. Keep hosted credentials out of ordinary local commands. The test runner creates a test database through that configured connection, which requires suitable database permissions.

## Generate outputs

`npm --prefix frontend run build` compiles TypeScript and writes the production interface to `frontend/dist/`. It replaces files in that generated folder and updates TypeScript build information.

`backend/.venv/bin/python backend/manage.py collectstatic --noinput` copies static resources to `backend/staticfiles/`. Edit the source resources and regenerate this folder when needed.

`backend/.venv/bin/python backend/manage.py migrate` applies saved migrations to the configured database. It changes database structure and may run data migrations. Keep a database backup before maintenance involving existing records.

`npm --prefix frontend run format` rewrites frontend source and development documentation using Prettier. `npm --prefix frontend run format:python` rewrites Python formatting using Black. Review their changes before committing.

## Follow the cooking workflow

The recipe overview pairs its photo with the summary. Cooking places ingredients behind a disclosure and keeps detailed gesture help expandable. Voice accepts “show ingredients” and “hide ingredients”. Use the same recipe throughout a browser review so changes in navigation, servings and timers remain easy to follow. For example, open lemon and spinach pasta, select 4 servings and enter cooking mode.

An open palm advances and a closed fist returns. Thumbs up opens a timer control. Point vertically to adjust its minutes and give another thumbs up to start. A running timer responds to thumbs up with pause or resume. Completion offers Dismiss, Restart and Add time through pointing selection followed by thumbs-up confirmation. Point with 1 finger and hold to establish its resting height, then move the hand vertically to scroll. Returning to that height or lowering the hand stops movement. These gestures are available together. Release between step and timer commands.

For voice input, use explicit phrases such as “set a timer for 20 minutes”, “pause timer”, “resume timer”, “cancel timer”, “scroll down” and “go to step 4”. The command list in the cooking panel describes the supported vocabulary. Unknown phrases produce no action.

A countdown belongs to its recipe step. It stays active within the open cooking view when another step is displayed. Returning to its step reveals it again. Closing cooking or the tab stops timers. The finish confirmation expires after 20 seconds and cancels when navigation changes the step.

## Protect records during review

Use a separate account for edits that should remain separate from personal recipes. Sharing a recipe publishes a snapshot and its attached images. Making a profile public exposes its selected profile fields. Following an account does not grant access to its private workspace.

Database image bytes belong to the configured database. Source-code changes and deployments do not copy local image records to Render. A database transfer is a separate operation. Avoid replacing the hosted database with an older local copy because hosted accounts may contain newer changes.

The image cleanup command defaults to inspection. `--remove-verified` enables removal of matching loose files after their bytes have been found in the database. Preserve original files and a database backup before cleanup.

## Publish source changes

Commit under Harsh Das on `main` and push to GitHub. Render uses `main` with automatic deployment disabled. A manual deployment builds and publishes the selected source revision. Documentation-only changes can remain on GitHub without a website rebuild.

The hosted service is [Mise en Palm](https://mise-en-palm-efu1.onrender.com/). Its `/health/` route returns a small database-connectivity status response. The database blocks external connections after the initial data transfer. The free database's expiry appears in Render's dashboard.
