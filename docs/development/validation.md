# Validation record

Updated November 27, 2026. This record separates automated checks, observed browser behaviour and checks reported by the user. Passing these checks does not establish that every feature is bug-free or that the app meets a complete accessibility standard.

## Automated checks

| Check                           | Latest result       | Scope                                                                                                                           |
| ------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Frontend tests                  | 12 passed           | Gesture timing, API protection, imports, text quantities, timer display, selected contrast pairs and crop geometry              |
| Backend tests                   | 52 passed           | SQLite persistence, validation, ownership, authentication, sharing, profiles, search, meal plans, documents and database images |
| TypeScript and production build | Passed              | Compiles the interface and creates frontend/dist                                                                                |
| Django configuration check      | Passed              | Checks the local configuration                                                                                                  |
| Migration consistency           | No changes detected | Models match the saved migrations                                                                                               |

The backend tests use a temporary SQLite database. They do not modify the owner's real recipes. A later hosting-preparation pass ran 58 backend tests against an isolated local PostgreSQL 14 database. This is not verification of a Render-hosted instance. The 3 demo-related backend tests were also rerun successfully after renaming the mock accounts.

Run the checks from the project root:

```sh
npm --prefix frontend test
npm --prefix frontend run test:backend
npm --prefix frontend run build
backend/.venv/bin/python backend/manage.py check
backend/.venv/bin/python backend/manage.py makemigrations --check --dry-run
npm --prefix frontend run format:check
npm --prefix frontend run format:python:check
```

The frontend suite checks selected solid colour pairs against a contrast ratio of at least 4.5:1. It calculates relative luminance from the configured CSS colours. It does not inspect every rendered combination, text over imagery or screen brightness. Formatting checks establish consistent source formatting rather than runtime correctness.

## Live browser checks

Earlier browser inspections were blocked by a saved permission. The user later changed the site permission and access to the local app succeeded. Those earlier blocked attempts are not the current validation status.

The following interactions were observed in the local in-app browser:

| Area               | Observed result                                                                    | Limits                                                                                                                  |
| ------------------ | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Sign-in            | The owner's supplied account signed in and opened My kitchen                       | Passwords were not copied into documentation                                                                            |
| Library            | Saved recipes and the selected Butter chicken banner loaded                        | Not every recipe was opened                                                                                             |
| Featured choice    | The existing selection remained selected across navigation and refresh             | No live test changed the owner's choice                                                                                 |
| Profile navigation | Own profile, avatar navigation and a searched user's dedicated page opened         | Not every account or visibility combination was exercised live                                                          |
| Profile editing    | The page-based editor and its saved fields loaded; closing returned to the profile | No saved identity or visibility values were changed                                                                     |
| User search        | Public search matches appeared and a result opened its profile                     | Automated tests cover pagination, inactive users and private-profile exclusion                                          |
| Following          | The count of 1 matched the displayed followed cook                                 | The mock account was later renamed Monika Das without changing its ID                                                   |
| Meal planner       | Week view and recipe picker loaded                                                 | Adding multiple real account meals was not exercised live; automated tests cover multi-entry persistence and validation |
| Shopping list      | The empty week displayed its planning prompt                                       | Aggregation is implemented; a populated real-account shopping list was not checked in this pass                         |
| Recipe details     | Chicken biryani opened with its ingredients and source instructions                | No recipe wording was changed during checking                                                                           |
| Cooking            | Entry started at the top; Next and Previous changed the instruction correctly      | No measured cooking trial or timing study was performed                                                                 |
| Images             | Existing recipe and profile images loaded in the inspected views                   | No complete inventory-wide visual comparison was made                                                                   |

The temporary test recipe was discarded rather than saved. No real recipe was added or replaced during the upload check.

## Photo adjustment and upload

A user-supplied paratha photo was opened through the browser's file chooser in an unsaved recipe. The preview showed the selected image. The following were exercised:

- Rotate right changed the preview orientation.
- Square crop and zoom changed the framing.
- Horizontal position accepted keyboard adjustment.
- Reset returned the shape and zoom to their original values.
- Apply photo uploaded the adjusted image and returned to the recipe editor.
- The uploaded square JPEG loaded at 1242 by 1242 pixels.
- Cancel discarded the unsaved recipe after confirmation.

The uploaded test image contained 275508 bytes in Photo.data, with image/jpeg as its content type. A filesystem check found 0 loose media files. This checks the actual upload and storage path, not only the crop geometry functions.

Recipe and profile photos share the adjustment component. The live upload test used a recipe draft; saving a replacement profile photo was not performed. Multi-photo uploads, every crop proportion, every error case and every device have not all been exercised live.

## Responsive and visual checks

The public homepage was inspected at 320, 390, 768, 1024 and 1440 CSS pixels. The public hamburger menu was present through the tablet widths and expanded navigation returned on desktop. The homepage had no horizontal page overflow at those checked widths. Selecting Recipes in the phone menu opened the recipe collection with the menu collapsed. Escape closed the menu.

An authenticated tablet check found that the visible sidebar constrained the content and caused recipe search/filter overlap. The kitchen sidebar breakpoint was extended to 1100 pixels and filter controls were allowed to wrap. A repeat check at 768 pixels showed no filter overlap and no horizontal page overflow. The tablet menu opened after refresh.

The large Close navigation control was replaced by an X beside the logo. Live checks confirmed that X, outside tap and Escape set the menu's expanded state to false. The close control retains an accessible label and a 44-pixel touch target.

The phone featured card now places its photo above the text. At 320 and 390 pixels, each metadata label stayed on a single line and page width matched the viewport. A later phone screenshot showed the full Butter chicken card with its 60 min and Hands-free friendly labels aligned below the action.

The routine All changes saved label is absent. Save-error recovery remains implemented. The footer displays Made with an outlined heart by Harsh. The heart's computed stroke matched the footer text colour, its fill was none and Harsh pointed to the supplied LinkedIn URL. No external LinkedIn navigation was needed to verify the target.

These checks cover selected pages and widths. They do not cover every orientation, browser engine, zoom setting, screen-reader configuration or long-content state.

## Database image migration

Migration 0006 copied existing uploaded photos, starter images and archived copies into database fields. Existing image URLs and access checks were retained. The migrated database backup passed SQLite integrity_check before cleanup.

The cleanup command verified all 46 source files against database bytes and removed their loose copies. Original files outside the project were not modified. Empty media directories were subsequently removed. The credits JSON remains in source control because it is attribution metadata rather than an image file.

Automated tests cover uploads creating no files, serving image bytes from the database, owner/public/saved-copy access, database sample routes and cleanup refusing to remove a batch when any file differs. Fresh database migrations also pass after loose image files have been removed. A fresh database still needs the migrated image records restored before starter image URLs can resolve.

## Recipe wording and local accounts

The owner's supplied ingredient names, text quantities and method wording are retained. The 16 supplied recipe fixtures have a document round-trip test that checks instruction text, sections, ingredient names and counts. Rajma is stored as an additional supplied recipe with its original 13 ingredients and 23 steps. Text quantities remain as written instead of being scaled or replaced by invented measurements.

The local database has 5 accounts: the owner, administrator and 3 mock users. The mock display names are Monika Das, Sunil Das and Shubhankar Das, with usernames monika_das, sunil_das and shubhankar_das. Their bios explain that they are demonstration accounts. Renaming preserved account IDs, passwords, recipes and follow relationships. Credentials remain outside the repository and these documents.

## User-reported device checks

The user reported checking camera gestures and microphone controls. This is a user confirmation rather than an assistant-observed hardware test. The assistant did not enable the camera or microphone during the later photo and visual checks.

No participant dataset, gesture recognition accuracy, false-activation rate, response-time result or formal study conclusion is established by these checks. Research records are not substitutes for labelled trials. Camera frames and audio recordings are not saved in those records.

## Remaining verification and deployment

- Run a full keyboard-only and screen-reader audit, including dialogs and nested photo adjustment.
- Check a populated shopping list and multiple planned meals through the live UI in a disposable test workspace.
- Exercise multi-photo queues, profile-photo replacement and upload error recovery on additional browsers.
- Check long bios, large Following lists, enlarged text, rotation and additional device sizes.
- Test PostgreSQL with the current binary image fields and prepare a verified database transfer.
- Configure and verify hosting, HTTPS, a shared production rate-limit cache and database backup/restore.
- Evaluate hands-free use during real cooking with documented participants, conditions and labelled intended actions.

The source was pushed to origin/main as badd58e (Files added). This documentation update and any later working-tree edits are not automatically committed or deployed. Public hosting, hosted PostgreSQL and production restore checks are still outstanding.

## Hosting preparation

The prepared Render Blueprint defines a free Docker web service and free PostgreSQL trial, with automatic deployment disabled. No Render resource has been created or charged. The free PostgreSQL trial expires after 30 days and is not a permanent production database.

All 58 backend tests passed against an isolated local PostgreSQL 14 instance, including 6 new hosting configuration and health checks. The 6 hosting checks also passed on SQLite. A transfer rehearsal copied local records into that isolated database and compared account IDs, password hashes, recipe count, follow relationships, plans, settings and every photo/asset hash. The values matched. The isolated PostgreSQL process was stopped afterward; no data was sent to a hosted database.

Docker is installed but its engine was not running during preparation, so the updated container has not been built locally. Render workspace selection, Blueprint review/approval, the remote build, real data transfer and HTTPS browser checks remain pending. Native Sites hosting was not used because its Workers runtime does not run this Django server.
