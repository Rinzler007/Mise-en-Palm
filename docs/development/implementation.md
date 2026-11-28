# Implementation guide

## Follow one recipe

The example below follows lemon and spinach pasta. Its quantities and times are recipe data. They are not measurements from a cooking study.

The browser first requests `/api/auth/session/`. Django returns the signed-in account and a token used to protect later requests. Public visitors see Home, Recipes or About, with sign-in available in navigation. After sign-in, the browser loads `/api/workspace/`. Public routes remain public-facing views while My kitchen opens the private recipe library.

When a new account has no initialized workspace, `AuthGate.tsx` sends the starter recipes to Django. The account's first workspace revision is then returned. Later visits load the database records.

## Enter a recipe

`RecipeEditor.tsx` displays separate fields for the recipe name, ingredient quantities, units and instructions. For example, the pasta ingredient has quantity `200`, unit `g` and name `linguine`. A cooking step can also have a timer duration in minutes.

When you save, the form collects those fields into a `Recipe` object. It checks required names and finite quantities. Browser field constraints also check input ranges. The editor keeps at least one ingredient and one step. A field-specific label is available to assistive software for each row.

The object enters the recipe state in `App.tsx`. The recipe box updates immediately. Saving runs in the background, with a persistent recovery message if it fails. Routine successful-save text is not displayed. Closing an edited form asks before discarding unsaved input.

## Save account data

`useWorkspaceSync.ts` receives the recipe state together with the meal plan, settings, shopping checks and research events. For ordinary edits it waits for a 700 ms pause before requesting a save. Changes to `settings.featuredRecipeId` use a zero-delay timer and verify the server returned the selected value. Waiting briefly avoids starting a request for every small change. This delay is a chosen setting called a debounce delay. It is not a measured best value.

Only one save request runs at a time. If the user changes another field during a request, the hook sends the newer state after the first request finishes.

Each request includes the latest known workspace revision. A revision is a server-managed whole number that increases after a successful write. Django compares the submitted number with the database value. A mismatch returns HTTP 409. The old snapshot remains unsaved and the interface offers export and reload. A connection failure can be retried. An expired session also requires recovery through reload or sign-in.

The hook returns its saving state and error to the interface. `SaveFeedback.tsx` keeps failures visible in the library and cooking views. A browser leave warning is registered while unsaved data remains in memory. Sign-out waits for a successful save.

## Validate and store the request

`WorkspaceSerializer` checks incoming recipe fields and relationships. For example, a planned meal must refer to a recipe included in the proposed workspace. Timer durations and quantities must fall within their accepted ranges.

`workspace_view` then starts one database transaction. A transaction groups changes so they are all committed together or all rolled back on failure. The view advances the revision only if the submitted revision matches the stored one. It updates the owner's recipes, preferences, plan and retained research records before returning the new revision.

`Recipe` stores basic fields in database columns. Its ordered ingredients and instructions are stored as JSON values. `Workspace` stores settings and meal-plan references. `ResearchEvent` stores timestamped observations. Account-owned records have owner relationships. `ImageAsset` holds database-backed starter and archived image bytes separately from the owner-linked `Photo` records. Owner filtering is applied by the server using the authenticated request.

The separate `/api/recipes/` endpoints also support recipe creation, reading, editing and deletion. Those operations advance the workspace revision so an older open page cannot silently overwrite them. Deleting a recipe also removes its meal-plan references.

## Featured recipe and meal plans

`settings.featuredRecipeId` is optional. An absent or empty choice renders the library without a featured banner; no recipe is selected automatically. Deleting or losing access to the referenced private recipe also hides the banner. A profile's public featured link is resolved only from that owner's existing SharedRecipe publication.

`Workspace.plan` maps a YYYY-MM-DD date to an ordered list of recipe IDs. The frontend converts older single-ID values to lists on load. The API still accepts a legacy single-ID value. Each list must contain 1-50 entries and each ID must refer to a recipe in the submitted workspace. Remove the date key when its last entry is removed. Deleting a recipe through the recipe API removes its occurrences without removing other meals on those dates.

The shopping list visits every planned entry in the selected week. Repeating a recipe therefore contributes its ingredients more than once. Numeric amounts with matching names and units are combined. Text quantities remain separate where needed to retain the supplied wording.

## Profiles and navigation

`PublicHome.tsx` owns the public header and routes Home, Recipes, About and profile views. `/?view=profile&cook={user_id}` opens a dedicated profile page. `Profile.tsx` contains the profile header, shared-recipe grid, Following section, page-based editor and navigation search. The old popup profile path and separate search-page layout were removed.

Search cooks is a navigation input with a 250 ms debounce. Results come from `/api/profiles/?q=...&page=...`, matching active public profiles by username or display name. Result pages contain up to 24 entries. Selecting a result follows its profile URL. Outside pointer presses and Escape close the search dropdown. A null blur target does not remove results before Safari can dispatch the clicked link's navigation.

Profile visibility is independent of recipe publication. Public profile data excludes private workspace contents. The Following count and list both filter to public, active accounts. The embedded list shows at most 100 cooks and indicates when additional records exist. Private profile details are hidden from other accounts. Mock accounts are named Monika Das, Sunil Das and Shubhankar Das while their bios retain the demo explanation.

Both the public navigation and kitchen sidebar collapse at widths up to 1100 CSS pixels. `useMobileNavigation.ts` keeps the closed kitchen sidebar inert, contains focus while open and restores focus when it closes. The sidebar has an icon-only X with an accessible Close navigation label. Outside tap and Escape also dismiss it. The public menu is an inline disclosure that expands within the header.

At widths up to 700 pixels, the featured card uses a single column with the photo above its copy. Metadata labels are inline-flex groups with no internal wrapping. The footer heart is a Lucide SVG that inherits the text colour and size; its Harsh link opens the supplied LinkedIn URL in a new tab.

## Photo preview and database storage

`PhotoEditor.tsx` decodes the original in the browser and displays a canvas-backed preview. It supports 90-degree rotation in either direction, original/square/landscape/portrait crops, zoom, horizontal/vertical positioning, Reset, Apply and Cancel. The original limit is 20 MB, 8192 pixels per side and 32 million pixels. Output is a JPEG at quality 0.85 with a maximum side of 2048 for recipes or 512 for profile previews. The server independently validates the upload and normalises recipe photos to 2048 pixels or avatars to 256 pixels.

`store_photo()` writes validated JPEG bytes into `Photo.data` with its owner, kind and content type. Django uses an in-memory upload handler without a temporary-file handler. `/media/photos/{uuid}/` serves database bytes after checking ownership, public publication references, saved-copy references or public-avatar visibility. URL paths do not represent filesystem media files.

`ImageAsset` holds starter photos and archived original copies as database bytes. Only allowlisted sample names can be requested through `/media/samples/{name}` and the legacy asset routes. Archived originals are not exposed through those sample routes. Attribution remains in recipe photo credits and `backend/recipe_samples/credits.json`.

Migration 0006 copies old media files into database records before dropping Photo.file. The `remove_migrated_image_files` command first verifies the complete batch against database bytes. Its default is read-only; `--remove-verified` removes matched loose files. Missing or mismatched bytes stop the batch before deletion. Back up the migrated database before cleanup.

A fresh clone has no accounts or image records because the local database is excluded from Git and loose image assets are no longer packaged. Restore the migrated database or transfer its records before expecting starter or existing image URLs to resolve. The app does not recreate those images from source files.

## Scale ingredients

Numeric ingredient quantities can scale in the detail and cooking views. An ingredient with `quantityText` displays that exact text and keeps it unchanged. Original ingredient names and instruction text are retained, including optional step section headings. For each ingredient, the implementation uses:

`q = a × t / s`

Here, `a` is the saved ingredient amount in its recipe unit. `s` is the recipe's original serving count. `t` is the serving count selected in the interface. `q` is the displayed amount in the same unit as `a`. Serving counts are whole-number counts without a measurement unit.

For the example recipe, `a = 200 g`, `s = 2` and `t = 4`. The displayed amount is `q = 200 × 4 / 2 = 400 g`. The values come from recipe data and the serving control. No camera measurement enters this calculation.

`amount()` in `lib.ts` rounds the displayed value to at most two decimal places. The original recipe amount stays unchanged. This arithmetic check does not establish the physical accuracy of weighing an ingredient.

## Accept a gesture

`useGestures.ts` requests a camera stream only after the user enables gestures. It passes decoded video frames to the bundled MediaPipe recognizer. Inference runs on the browser's main thread and is spaced by at least 85 ms. This spacing is a scheduling choice. It does not guarantee smooth performance on every device.

The recognizer supplies a gesture name and a confidence score. Open palm, closed fist and thumbs up reach the command timing gate. The recognizer also accepts Pointing_Up for continuous scrolling. The default accepted score threshold is 0.75. A model confidence score does not represent measured recognition accuracy.

`GestureGate.update()` receives the accepted pose, the current browser clock time and the configured hold/cooldown values. The clock comes from `performance.now()` in milliseconds. The hold duration comes from settings and defaults to 900 ms.

The visible hold fraction is:

`p = min(1, (t - t0) / d)`

Here, `t` is the current browser clock time in milliseconds. `t0` is the clock time when the current accepted pose began. `d` is the required hold duration in milliseconds. `p` is a dimensionless fraction between 0 and 1. The cooking view converts it to the width of the progress bar.

For an illustrative open-palm hold, `t0 = 12000 ms`, `t = 12900 ms` and `d = 900 ms`. Then `p = 1` and the gate can issue the next-step command. These numbers explain the calculation. They are not saved recognition measurements.

After firing, the gate blocks another activation until the cooldown has elapsed and no accepted command pose has been present for 300 ms. The default cooldown is 1200 ms. An unrecognized pose can count as release; the gate does not verify that the hand has physically been lowered.

The cooking view receives next-step, previous-step and timer commands. Pointing_Up controls scrolling through `ContinuousScroll` in `scrollGesture.ts`. No gesture mode is selected.

For scrolling, the recognizer provides the wrist's vertical image coordinate as a normalized value from 0 to 1. An initial hold records its resting height. Moving above or below that height supplies a signed displacement. A 0.04-image-height resting region absorbs small movements. Beyond that region, displacement is multiplied by the chosen gain of 2400 CSS pixels per second per unit of normalized height. Speed is capped at 600 CSS pixels per second. These values are implementation choices.

Each animation frame converts speed and elapsed milliseconds to a scroll distance in CSS pixels. Elapsed time is capped at 64 ms to avoid a large jump after a pause. Missing poses and observations older than 220 ms stop movement. Hiding the tab also resets the hold. The original single-command gate remains responsible for step and timer poses.

Accepted commands create research records with their source, model score and hold duration. Scrolling records a command when movement begins in a direction. Camera frames are excluded.

## Handle alternative inputs

Touch buttons and keyboard shortcuts remain available when camera input is disabled or fails. The shortcuts are right/left arrows for steps, T for a timer and R for reading the current step.

`useVoice.ts` listens only after the user enables it. Final recognized phrases are passed to `parseVoiceCommand()` in `voiceCommands.ts`. The parser returns an action with an optional duration or step number. For example, “set a timer for 20 minutes” produces a timer action with `minutes: 20`. `Cooking.tsx` receives that value and starts a 1200-second timer. The parser accepts explicit commands for step navigation, scrolling, reading a step, timer controls and finishing cooking. Unknown phrases produce no action. Recognition results received while the app is speaking are ignored to reduce self-triggering. Delayed echoes after playback remain a testing concern.

The browser supplies speech recognition and may use a remote service. Its errors are shown to the user. Text instructions and touch controls remain available.

## Track timers

The timer field starts with the step's suggested duration or 5 minutes when no suggestion exists. A per-step map retains chosen values during the cooking session. Thumbs up opens the compact editor and a second accepted thumbs up confirms it. The active control supplies `onPointMove` to the gesture hook so pointing movement adjusts minutes without scrolling the page. Accumulated movement changes 1 minute per 48 CSS pixels of the controller output. A closed fist closes the editor. These context changes require no manual mode selector. The cook can enter 1-1440 minutes or supply a duration through voice. `startTimer()` validates that value and multiplies it by 60 to obtain seconds. For example, 20 minutes becomes 1200 seconds.

The cooking view stores a deadline using the device clock. Every 250 ms it calculates the seconds remaining until that deadline. The display rounds upward to a whole second and stops at zero. Completed timers expose Dismiss, Restart and Add time. Pointing moves the highlighted action and thumbs up confirms it. Voice and touch use the same action handlers. Restart restores the original duration. Adding time starts an extra countdown after completion or extends the remaining time of an active countdown. Pausing retains the remaining seconds. Resuming creates a new deadline from those retained seconds.

Each timer belongs to a step. The compact navigation area displays the current step's timer. Earlier timers continue within the open cooking view. Returning to a step reveals its timer again. A notice explains background timers and completion uses the step number in its announcement. Closing the tab or leaving cooking stops timers.

The voice command “finish cooking” opens a confirmation and records its request time. “Confirm finish” is accepted for 20 seconds. Confirmation stops timers and ends cooking. “Keep cooking”, a step change or expiry cancels the pending confirmation. Browser scheduling, device-clock changes and speech support affect this workflow.

## Check or format source files

`npm --prefix frontend run format:check` checks frontend source, launch scripts and development Markdown with Prettier. `npm --prefix frontend run format:python:check` checks Python with Black. These commands report differences without rewriting source.

`npm --prefix frontend run format` rewrites the same frontend and documentation files. `npm --prefix frontend run format:python` rewrites Python formatting. Review changes before committing. Formatting checks do not change records. They also do not prove runtime correctness.

## API locations

| Path                                   | Methods                    | Use                                               |
| -------------------------------------- | -------------------------- | ------------------------------------------------- |
| `/api/auth/session/`                   | GET                        | Current account and request token                 |
| `/api/auth/register/`                  | POST                       | Create an account                                 |
| `/api/auth/login/`                     | POST                       | Start a session                                   |
| `/api/auth/logout/`                    | POST                       | End a session                                     |
| `/api/workspace/`                      | GET and PUT                | Read or save the account workspace                |
| `/api/recipes/`                        | GET and POST               | List or create the owner's recipes                |
| `/api/recipes/{client_id}/`            | GET, PUT, PATCH and DELETE | Work with one owner-scoped recipe                 |
| `/api/profile/`                        | GET and PUT                | Read or update the signed-in profile              |
| `/api/profiles/`                       | GET                        | Search public profiles                            |
| `/api/profiles/{user_id}/`             | GET                        | Read a profile under visibility rules             |
| `/api/profiles/{user_id}/follow/`      | PUT                        | Follow or unfollow a public cook                  |
| `/api/photos/`                         | POST                       | Upload validated image bytes                      |
| `/media/photos/{uuid}/`                | GET                        | Read an authorised database photo                 |
| `/media/samples/{name}`                | GET                        | Read an allowlisted database sample               |
| `/api/shared-recipes/`                 | GET and POST               | Browse publications or publish a snapshot         |
| `/api/shared-recipes/{uuid}/`          | GET and DELETE             | Read or remove a publication                      |
| `/api/shared-recipes/{uuid}/like/`     | PUT                        | Set the account's like choice                     |
| `/api/shared-recipes/{uuid}/comments/` | GET and POST               | Read or add public comments                       |
| `/api/comments/{id}/`                  | DELETE                     | Remove an authorised comment                      |
| `/api/my-publication/`                 | GET                        | Find the owner's publication for a private recipe |
| `/api/recipe-documents/import/`        | POST                       | Preview a readable Word recipe import             |
| `/api/recipe-documents/export/`        | POST                       | Download readable Word or PDF recipes             |
| `/admin/`                              | Django administration      | Authorised staff operations                       |

## Assets and output families

Recipe and profile images live in the configured database. The old starter Unsplash identifiers are retained as attribution history: `photo-1473093295043-cdd812d0e601`, `photo-1525351484163-7529414344d8`, `photo-1512621776951-a57141f2eefd`, `photo-1528207776546-365bb710ee93`, `photo-1546069901-ba9599a7e63c` and `photo-1547592180-85f173990554`. There is no recipe-photo folder under frontend/public.

`frontend/public/models/` contains the official gesture model. `frontend/public/mediapipe/` contains the matching runtime files copied from the installed MediaPipe package. If that package is upgraded, review and replace those copied runtime files together. The model must remain compatible with the runtime.

`frontend/dist/` and `backend/staticfiles/` are regenerated build outputs. Account data lives in the configured database. Recipe exports, journal exports and unsaved-workspace backups are downloaded to the browser's chosen location. Those files are not automatically added to the repository.

## Hosted application

Render builds the Dockerfile from `main`. Its first build stage creates the React output. The Python stage installs backend packages, copies that output and collects static files. At startup, Django applies saved migrations and Gunicorn listens on the host's assigned port.

`DATABASE_URL` selects PostgreSQL. Render's hostname is added to allowed hosts and trusted HTTPS origins when `RENDER=true`. The server refuses to use a temporary SQLite fallback on Render. The hosted database stores account records and image bytes. External database access is blocked after the initial transfer.

Source changes are committed under Harsh Das on `main`. Automatic deployment is disabled. A Git push updates source on GitHub and a separate Render deployment publishes it. The local SQLite database and hosted PostgreSQL database contain separate records after the initial transfer.

## Recipe and cooking layout

`App.tsx` and `SharedLibrary.tsx` wrap the photograph and summary in `recipe-overview-hero`. A separate grid holds ingredients and the full method. This changes presentation while retaining recipe text. Downloads share a secondary action row.

`Cooking.tsx` displays a compact recipe heading and a controlled ingredients disclosure above the current instruction. Voice commands can open and close that disclosure. A single progress bar reports the current step and a step chooser provides direct navigation. The camera and voice controls stay outside the collapsed gesture guide. The main area grows with longer instructions and navigation uses a sticky bottom position. The long ingredient list contributes page height only while it is open.
