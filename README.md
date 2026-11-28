# Mise en Palm

Mise en Palm helps you save recipes, plan meals and follow cooking instructions while your hands are busy. You can use touch, keyboard shortcuts, three camera gestures or supported voice commands.

React displays the interface in the browser. Django REST Framework receives requests from that interface and saves account data in a database. Each account has its own recipes, meal plans, settings and research records. Camera processing stays on the device.

## Start the app

You need Node.js 22.12 or newer and Python 3.10 or newer. Run these commands from the project folder:

```sh
npm --prefix frontend install
npm --prefix frontend run setup:backend
npm --prefix frontend run dev
```

The first command installs frontend packages. The second creates a Python environment, installs backend packages and applies database migrations. A migration updates the database structure to match the saved model definitions. Existing database records are kept by the current migrations.

The third command starts both servers. Open [the local app](http://127.0.0.1:5173/). A fresh database has no default account or shared password; create an account or restore an existing database. The current local database already contains the owner, administrator and 3 mock accounts. See Data and accounts below. Stop the servers with Ctrl+C in the terminal that started them.

Django listens on port 8000 and Vite serves the development interface on port 5173. Vite forwards API and image requests to Django. Do not start another copy if ports 5173 or 8000 are already occupied. The development backend runs without automatic reload, so restart the existing development command after Python changes. Use the same hostname each time because `localhost` and `127.0.0.1` have separate browser cookies.

## Read the project

Read these files in order:

1. This README explains how to start the app and check it.
2. [Implementation guide](docs/development/implementation.md) follows a recipe from the form to the database and cooking view.
3. [HCI design notes](docs/development/hci.md) explain the interface choices and the evaluation still needed.
4. [Validation record](docs/development/validation.md) separates completed checks from unverified behaviour.

The supplied project documents remain in `docs/`. Development notes are kept separately in `docs/development/`. The Word, PDF and PowerPoint files are supplied project artifacts. This documentation update covers the README and development guides only; those artifacts have not been revised to match every current feature.

## Main folders

| Location                                   | Purpose                                                         |
| ------------------------------------------ | --------------------------------------------------------------- |
| `frontend/src/main.tsx`                    | Opens the account screen and application                        |
| `frontend/src/components/AuthGate.tsx`     | Loads the session and account data                              |
| `frontend/src/App.tsx`                     | Connects the recipe library, planner, shopping list and journal |
| `frontend/src/components/RecipeEditor.tsx` | Collects labelled ingredient and step fields                    |
| `frontend/src/components/Cooking.tsx`      | Displays cooking steps and manages timers                       |
| `frontend/src/hooks/`                      | Handles saving, camera input, voice input and mobile navigation |
| `backend/config/`                          | Defines Django settings, routes and server entry point          |
| `backend/kitchen/`                         | Defines database models, validation, access checks and tests    |
| `backend/kitchen/migrations/`              | Contains versioned database structure changes                   |
| `frontend/public/`                         | Holds the camera model and its runtime                          |
| `frontend/scripts/`                        | Contains local setup and launch helpers                         |

## Data and accounts

The current local database contains 5 accounts: `harsh_0506`, `admin`, `monika_das`, `sunil_das` and `shubhankar_das`. The mock display names are Monika Das, Sunil Das and Shubhankar Das. Renaming preserved their account IDs, passwords, recipes and follows. Credentials are not stored in these guides or committed to Git.

The local database is `backend/db.sqlite3`. It remains after the app stops and is excluded from Git. PostgreSQL can be selected through the environment variables described in `backend/.env.example`. The existing checks use SQLite. A hosting-preparation pass also ran all 58 backend tests against an isolated local PostgreSQL 14 database and rehearsed the data transfer. The Render-hosted instance is not yet tested.

Passwords are checked and hashed by Django. A browser cookie identifies the signed-in session. The session cookie cannot be read by page JavaScript because it is marked HttpOnly. A separate request token protects writes against requests made from another site. This protection is called CSRF protection.

Private workspace endpoints require a signed-in user. Public recipe listings, explicitly shared recipe details, public profile search and public profile reads can be used without sign-in. Recipe lookups use the account associated with the request. Knowing another account's recipe identifier does not grant access to it. Django administrators can access records according to their admin permissions.

Most workspace changes are sent after a 700 ms pause in editing. A featured-recipe change is sent immediately and its saved value is checked against the server response. Routine saving and successful-save labels are hidden. Save failures still show a persistent message with recovery controls. A revision number prevents an older browser window from silently overwriting newer account data. If saving fails, keep the page open and use its recovery controls. A conflict or expired session requires exporting unsaved work before reloading.

Research records include command timing, model confidence scores and observations that you enter. They contain no camera frames or audio recordings. Up to 10,000 recent events are retained per account. Recorded counts alone do not establish recognition accuracy.

Browser voice recognition may send audio to the browser's speech provider. Google Fonts makes an external font request. Recipe and profile image bytes live in the database. The camera model and runtime are bundled with the interface.

## Shared recipes

Open **Shared recipes** in the sidebar to browse published recipes. Use **Share one of my recipes** to choose a recipe and explicitly publish it with your username. Recipes are private by default. The shared listing endpoint is public, while publishing and removing a publication require a signed-in account. Local development does not publish the application on the internet.

Sharing creates a separate snapshot of the recipe. Editing or deleting the private recipe does not automatically update or remove that snapshot. Share the recipe again to update it, or select **Stop sharing** to remove it. Only its author can update or remove a publication. **Save a copy to My recipes** creates an independent private recipe that can be edited and cooked normally. Removing a publication does not remove copies other people already saved. Plans, research records and personal favorite choices are never included in the shared snapshot.

Only share recipe text and photos you have permission to publish.

## Profiles and community

Open **My profile** or select your avatar to open your dedicated profile page. **Edit profile** opens a page with your display name, photo, cooking bio and optional Instagram/website links. The profile page contains Recipes and Following sections. Recipes shows deliberately shared recipes, not the account's private library. A featured recipe appears publicly only if that recipe has a shared publication.

**Search cooks** is available in the public navigation and kitchen sidebar. It matches public usernames and display names, shows results in a dropdown and opens a dedicated profile page when a result is selected. There is no separate user-search page. Profiles are private by default. Turning on **Make my profile public** makes the selected profile details visible and allows following. The Following count and list use the same public, active-profile visibility rules. Following a cook never grants access to private recipes, plans or research records.

Changing a profile back to private hides its personal fields and excludes it from public search and Following feeds. A deliberately published recipe remains shared until its author stops sharing it.

The photo editor accepts JPG, PNG and WebP originals up to 20 MB, 8192 pixels per side and 32 million pixels. Before upload, rotate, crop, zoom or reposition the preview, or use Reset or Cancel. The edited output must satisfy the server limit of 2 MB, 4096 pixels per side and 16 million pixels. The server validates and decodes them, corrects orientation and saves a smaller JPEG without the original metadata. Avatar image bytes are stored directly in owner-linked database records. Access respects profile visibility. Social links open the supplied external profile. They do not connect or grant access to an Instagram account.

Signed-in users can like and comment on shared recipes. Likes are public counts and are separate from private Favorites. Comments are public and limited to 1500 characters and 20 new comments per user per hour. A commenter or the recipe author can delete a comment. Public display names are used where available; otherwise the author’s username appears. Emails, plans and research records are excluded. Removing a shared recipe also removes its likes and comments.

**Copy recipe link** creates a link that guests can open without signing in. A localhost link is usable only on the computer running the app. Links will be usable by others once the application is deployed at a reachable address. The current build has not been publicly deployed. Reports, blocking and administrator moderation tools are not yet implemented.

## Library and meal planning

Choose a featured recipe in **My recipes**, or select **None** to hide the featured banner. The choice belongs to the signed-in account and persists in workspace settings. At phone widths, the banner photo appears above the text. Time and hands-free labels keep each icon and its text together.

Meal Planner supports multiple recipes per day. Add a recipe to a date without replacing its existing meals, or remove a single planned entry. Shopping List includes ingredients from every planned recipe in the selected week. Numeric quantities are combined by ingredient and unit; original text quantities stay as written.

Home, Recipes and About have separate public views. Phone and tablet navigation collapses behind a hamburger icon at widths up to 1100 CSS pixels. The kitchen sidebar uses the same breakpoint, with an X, outside-tap dismissal and Escape support. The footer reads Made with an outlined heart by Harsh; Harsh links to the supplied LinkedIn profile.

## Backups

Recipes can be downloaded as readable Word documents or PDFs. Importing a Word document generated by this app opens a review step before recipes are added. Earlier JSON backups remain available under the legacy backup controls. The previous browser-only recipe store can be imported explicitly into the signed-in account. Matching recipe IDs require confirmation before replacement.

The research journal exports its records separately. A save-error backup contains the full current workspace. The recipe import control reads its recipes only. Restoring its plans, settings or research records currently requires a deliberate API operation. Keep the complete backup file until restoration is verified.

## Check the project

| Command                                                                       | What it does                                           | File or database changes                                                              |
| ----------------------------------------------------------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| `npm --prefix frontend test`                                                  | Runs frontend logic tests                              | Does not update saved recipes or project outputs                                      |
| `npm --prefix frontend run build`                                             | Checks TypeScript and creates the production interface | Replaces generated files in `frontend/dist/` and updates TypeScript build information |
| `npm --prefix frontend run test:backend`                                      | Runs Django tests                                      | Creates a temporary test database and removes it afterward                            |
| `backend/.venv/bin/python backend/manage.py check`                            | Checks Django configuration                            | Inspects configuration without changing records                                       |
| `backend/.venv/bin/python backend/manage.py makemigrations --check --dry-run` | Checks for missing database migrations                 | Reports differences without writing migration files                                   |
| `backend/.venv/bin/python backend/manage.py migrate`                          | Applies saved migrations                               | Changes the configured database structure                                             |
| `backend/.venv/bin/python backend/manage.py collectstatic --noinput`          | Collects Django static files                           | Writes generated files under `backend/staticfiles/`                                   |

Do not edit `frontend/dist/`, `backend/staticfiles/`, package lock files or generated build information by hand. Their generating tools replace those changes. Edit source files and regenerate the corresponding output. Migration files are reviewed source history. Do not remove or rewrite applied migrations casually.

The build and automated tests check particular behaviours. Selected desktop, phone and tablet flows have been checked live. This is not a complete accessibility audit or a measured cooking study. Screen-reader announcements and real cooking performance still require evaluation. See the validation record for the current limits.

## Formatting

The frontend uses Prettier and the backend uses Black. To install the backend development formatter, run:

```sh
backend/.venv/bin/python -m pip install -r backend/requirements-dev.txt
```

This changes packages in the local Python environment. It does not change account records. Formatting commands are listed in the implementation guide with their effects.

## Deployment

A `render.yaml` Blueprint is prepared for a free Docker web service and a free PostgreSQL trial in the same region. It is not deployed yet. The free database expires after 30 days; move or upgrade it before expiry. The app accepts `DATABASE_URL`, uses Render's supplied hostname and trusts its HTTPS proxy only when `RENDER=true`. On Render it refuses to start with an ephemeral SQLite fallback. `/health/` checks database connectivity without requiring sign-in or exposing database details.

A local transfer rehearsal preserved account IDs, password hashes, recipes, follows, meal plans, preferences and image-byte hashes in PostgreSQL. No local data was overwritten and no account data has been sent to Render. Applying a reviewed hosted plan and transferring the real database remain separate steps. Automatic Blueprint/service deployment is disabled in the prepared configuration.

The full application needs a Django-capable host. GitHub Pages cannot run its backend. GitHub Actions currently runs checks without publishing the app.

For a production build:

```sh
npm --prefix frontend run build
backend/.venv/bin/python backend/manage.py collectstatic --noinput
backend/.venv/bin/python backend/manage.py migrate
cd backend
.venv/bin/gunicorn config.wsgi:application --bind 127.0.0.1:8000
```

The first three commands generate outputs or update the database as described above. The last command starts the production server. Django serves the built page and WhiteNoise serves its bundled assets.

Set a strong `DJANGO_SECRET_KEY`, `DJANGO_DEBUG=0`, allowed hosts, trusted HTTPS origins and database credentials in the hosting environment. Django does not automatically load `.env` files. The host must provide HTTPS, database backups and a shared rate-limit cache. Configure forwarded HTTPS headers only for a proxy you control. Run `manage.py check --deploy` with the production settings.

The Dockerfile is available as a deployment starting point. It has not been built or deployed in this environment. Source changes were pushed to origin/main in commit badd58e (Files added). Later working-tree changes require their own commit. No public application or hosted database has been deployed. A Git push is not a deployment.

## Current limits

Password reset email, email verification, multi-factor authentication are not implemented. Login throttling currently uses an in-process cache. Multiple production processes need a shared cache and an additional request limiter at the hosting layer.

Cooking timers run while the cooking view is open. Leaving that view or closing the tab stops them. There is no background notification service. Voice recognition and screen wake lock depend on browser support.

## Assets

The visual reference is [Crouton](https://crouton.app/). This project uses its own implementation. Icons come from Lucide. The font families remain DM Sans and Manrope. The original starter photos are from Unsplash, with source identifiers in the implementation guide. Representative Wikimedia Commons photographs are retained for dishes without a supplied replacement; matching dishes use the owner's supplied photos. Author, source and license links appear in the recipe gallery. Full photo credits are retained in backend/recipe_samples/credits.json.

Hand recognition uses the official [MediaPipe Gesture Recognizer](https://developers.google.com/edge/mediapipe/solutions/vision/gesture_recognizer?tab=Web) model and runtime.

The React application lives in `frontend/`, including its dependencies, public assets and build configuration. Django lives in `backend/`. Run `npm --prefix frontend install` once from the project root after this reorganization. `npm --prefix frontend run dev` starts both services. There are no root Node package files or dependencies.

Recipe photos support up to five images, with the first used as the cover. Uploads are validated in memory and stored as binary data in owner-linked database Photo records. No uploaded image files are written to the project. Private photos require authorization. Explicitly sharing a recipe makes its attached photos public. Starter and demo image bytes live in database ImageAsset records, including compatibility paths for older saved recipes. Back up the database to preserve recipes and all their images. Logged-out visitors land on a public homepage with recipe search. Sign-in and account creation are available in the header. Likes, comments, follows and saving a private copy require sign-in.

## Local demo accounts

The supplied sixteen recipes were split evenly between the owner account and 3 mock accounts whose bios identify their demonstration purpose: Monika Das, Sunil Das and Shubhankar Das. Existing recipes were retained. The seeding command publishes 2 recipes per account as local examples. No likes, comments or research results were fabricated. Demo login details are supplied separately in a private local file. The seeding command is repeatable and does not reset existing passwords or overwrite recipes.

Source quantities use text when they contain ranges, unspecified bowl/glass sizes or alternatives. Text quantities stay unchanged when servings change; numeric ingredient amounts still scale. The source discrepancies in Pav Bhaji, bread rolls, paneer and pasta are visible in their instructions or ingredient notes. Recipes without a supplied serving count are marked as 1 batch in the description. Time values for these imported recipes are labelled as estimates. The owner requested the supplied ingredient and instruction wording be retained exactly. Original instructions are stored separately in backend/kitchen/original_recipe_wording.json; any editorial notes remain outside those instructions.

Recipe cards open a full-page ingredient and instruction view. Published recipes show likes and comments there, with a visible jump link near the recipe introduction. Private recipes offer a sharing prompt in that section. The Share recipe action selects the current recipe directly; the general Shared recipes section retains its recipe picker. Let’s cook opens the existing gesture, voice, touch and timer workflow.

Photo uploads open an adjustment preview before saving. Rotate left or right, choose crop proportions, zoom and position the image, then apply or cancel. The same controls are available for profile photos. Original local files remain unchanged. User-supplied image bytes are stored privately in the database and replace representative images only for matching dishes. Rajma now includes the supplied recipe and photo.

The public navigation contains Home, Recipes and About. Home features a short recipe selection; Recipes provides the full searchable public collection. Likes, comments, follows and saving recipes require an account.

Public page layout references reviewed at the owner’s request: [Love and Lemons](https://www.loveandlemons.com/), [Pinch of Yum](https://pinchofyum.com/) and [Budget Bytes](https://www.budgetbytes.com/). These informed navigation, recipe discovery and content hierarchy. Their wording, branding and layouts were not copied. The homepage highlights Butter Chicken and prioritises a selected collection. Aalo sandwiches, Gobhi and Lauki remain in account libraries but are excluded from that featured selection.

Sign-in and recipe pages use the same upper-right back-link treatment. Opened recipes hide catalogue controls. Public Home, Recipes and About routes are accessible while signed in, with a separate My kitchen link to account tools. Recipe dialogs focus without scrolling; cooking mode resets to the top before painting. The wake-lock functionality remains active without a visible screen-awake label.

### Database image storage

Recipe uploads and profile photos are stored in `Photo.data` as binary database values. Starter photos and archived original copies are stored in `ImageAsset.data`. The existing `/media/photos/` and `/media/samples/` URLs serve database bytes with the same access controls. They do not imply files in a media folder. Upload handling uses memory, with no temporary-file handler.

Migration `0006_database_images` imports existing loose images before removing the old file field. The cleanup command `python backend/manage.py remove_migrated_image_files` verifies every source file against database bytes. Add `--remove-verified` to remove only matched files after backing up the migrated database. A missing or mismatched record stops cleanup before any files are removed.

The existing local SQLite database now contains these images. A fresh empty database does not contain the old starter photos, so deployment must restore the migrated database or transfer its image records. Original user files outside the project are untouched. Filesystem media backups are no longer needed for new uploads.
