# Mise en Palm

Mise en Palm helps you save recipes, plan meals and follow cooking instructions while your hands are busy. Hand gestures and voice commands support touchless cooking. Touch controls and keyboard shortcuts are also available.

Open the [hosted application](https://mise-en-palm-efu1.onrender.com/) or follow the local setup below.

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

1. This README explains how to open the hosted app or start a local copy.
2. [Implementation guide](docs/development/implementation.md) follows a recipe from the form to the database and cooking view.
3. [HCI design notes](docs/development/hci.md) explain the interface choices.
4. [Development checks](docs/development/validation.md) explains the available commands and their effects.

Development guides are in `docs/development/` and the research report is `Report.pdf` in the project root. The revised presentation is `Mise-en-Palm.pptx` in the project root. Videos, Word files and other slide drafts remain local and are excluded from Git.

## Code structure

The code has two main parts. `frontend/` contains the React interface that runs in the browser. `backend/` contains the Django server that validates requests and stores account data. The browser communicates with the server through `/api/` requests.

### Browser interface

Paths in this table are relative to `frontend/`.

| File or folder                                                      | Responsibility                                                                                            |
| ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `src/main.tsx`                                                      | Starts React and loads the shared styles and account entry component                                      |
| `src/components/AuthGate.tsx`                                       | Checks the signed-in session, loads the workspace and opens the public or private interface               |
| `src/App.tsx`                                                       | Holds workspace state and connects the recipe library, meal planner, shopping list and Kitchen Journal    |
| `src/components/PublicHome.tsx`                                     | Displays the public Home, Recipes and About views and public navigation                                   |
| `src/components/RecipeEditor.tsx`                                   | Provides the recipe form with ingredient fields and ordered cooking steps                                 |
| `src/components/Cooking.tsx`                                        | Displays the current step and handles navigation, timers and actions from each input method               |
| `src/hooks/useGestures.ts`                                          | Reads camera frames, runs MediaPipe and sends accepted gestures to the cooking view                       |
| `src/lib.ts`                                                        | Contains the gesture hold and release rules in `GestureGate`, plus quantity formatting and shared helpers |
| `src/scrollGesture.ts`                                              | Converts pointing-hand movement into continuous scrolling or timer adjustment                             |
| `src/hooks/useVoice.ts`                                             | Receives speech recognition results and manages spoken output                                             |
| `src/voiceCommands.ts`                                              | Converts supported phrases into actions with optional step numbers or timer durations                     |
| `src/hooks/useWorkspaceSync.ts`                                     | Saves workspace changes and handles revision conflicts and save failures                                  |
| `src/api.ts`                                                        | Sends server requests with session cookies and the token needed for protected writes                      |
| `src/components/Profile.tsx` and `src/components/SharedLibrary.tsx` | Display profiles and shared recipes                                                                       |
| `src/components/PhotoEditor.tsx` and `src/photoCrop.ts`             | Provide photo adjustment and calculate the crop before upload                                             |
| `src/components/ResearchTrial.tsx`                                  | Collects structured recognition-trial observations for the journal                                        |
| `src/hooks/useMobileNavigation.ts`                                  | Manages the mobile menu, keyboard focus and dismissal                                                     |
| `src/types.ts` and `src/data.ts`                                    | Define shared data types, default settings and starter recipe data                                        |
| `src/styles.css` and `src/public.css`                               | Define the kitchen and public-page layouts, including narrow-screen styles                                |
| `src/*.test.ts`                                                     | Check gesture rules, scrolling, voice parsing and other frontend logic                                    |
| `public/models/` and `public/mediapipe/`                            | Supply the gesture model and its browser runtime                                                          |
| `scripts/`                                                          | Provide backend setup and local development launch commands                                               |

### Server and database

Paths in this table are relative to `backend/`.

| File or folder                 | Responsibility                                                                                        |
| ------------------------------ | ----------------------------------------------------------------------------------------------------- |
| `manage.py`                    | Runs Django commands such as migrations and local server startup                                      |
| `config/settings.py`           | Configures the database, sessions, security and application services                                  |
| `config/urls.py`               | Maps request URLs to their server handlers                                                            |
| `config/wsgi.py`               | Provides the server entry point for production hosting                                                |
| `kitchen/models.py`            | Defines recipes, workspaces, journal events, profiles, shared publications and database image records |
| `kitchen/serializers.py`       | Validates incoming fields and converts stored records into API responses                              |
| `kitchen/views.py`             | Handles authentication, private recipes, workspace saving and shared publications                     |
| `kitchen/community.py`         | Handles public profiles, cook search, follows, likes and comments                                     |
| `kitchen/photos.py`            | Validates photo uploads and serves image bytes with access checks                                     |
| `kitchen/recipe_documents.py`  | Imports Word recipes and generates Word and PDF downloads                                             |
| `kitchen/migrations/`          | Records versioned database structure changes                                                          |
| `kitchen/management/commands/` | Provides account seeding and migrated-image cleanup commands                                          |
| `kitchen/tests.py`             | Checks backend behaviour, validation and account access rules                                         |

### How the parts work together

1. **Opening the app:** `main.tsx` loads `AuthGate.tsx`. It requests the session and workspace through `api.ts`. Django routes those requests through `config/urls.py` to the handlers in `kitchen/views.py`.
2. **Saving a recipe:** `RecipeEditor.tsx` returns the edited recipe to `App.tsx`. `useWorkspaceSync.ts` sends the updated workspace. The backend checks it with `serializers.py` and stores the records defined in `models.py`.
3. **Cooking with gestures:** `useGestures.ts` recognizes a pose from camera frames. `GestureGate` in `lib.ts` checks the hold and release rules before sending a step or timer action to `Cooking.tsx`. Pointing movement uses `ContinuousScroll` in `scrollGesture.ts` for continuous control.
4. **Cooking with voice:** `useVoice.ts` receives a recognized phrase. `voiceCommands.ts` converts it into an action and `Cooking.tsx` applies it to the same step and timer state used by gesture and visible controls.
5. **Recording interaction:** `App.tsx` collects journal events and includes them in workspace saves. The server stores them as `ResearchEvent` records. Camera frames and audio recordings are excluded from the journal.

### Deployment and supporting files

`frontend/package.json` defines the frontend dependencies and development commands. `backend/requirements.txt` lists the server dependencies. `Dockerfile` builds the frontend and prepares Django for hosting. `render.yaml` describes the Render services. `.github/workflows/` contains the automated project checks. The guides in `docs/development/` explain the implementation and HCI decisions in more detail.

## Data and accounts

The current local database contains 5 accounts: `harsh_0506`, `admin`, `monika_das`, `sunil_das` and `shubhankar_das`. The mock display names are Monika Das, Sunil Das and Shubhankar Das. Renaming preserved their account IDs, passwords, recipes and follows. Credentials are not stored in these guides or committed to Git.

The local database is `backend/db.sqlite3`. It remains after the app stops and is excluded from Git. The hosted app uses Render PostgreSQL. Local and hosted records are separate after the initial transfer. A recipe added locally appears on the hosted site only after an explicit data transfer. Source-code pushes do not copy database records. The database connection is configured through the variables described in `backend/.env.example`.

Passwords are checked and hashed by Django. A browser cookie identifies the signed-in session. The session cookie cannot be read by page JavaScript because it is marked HttpOnly. A separate request token protects writes against requests made from another site. This protection is called CSRF protection.

Private workspace endpoints require a signed-in user. Public recipe listings, explicitly shared recipe details, public profile search and public profile reads can be used without sign-in. Recipe lookups use the account associated with the request. Knowing another account's recipe identifier does not grant access to it. Django administrators can access records according to their admin permissions.

Most workspace changes are sent after a 700 ms pause in editing. A featured-recipe change is sent immediately and its saved value is checked against the server response. Routine saving and successful-save labels are hidden. Save failures still show a persistent message with recovery controls. A revision number prevents an older browser window from silently overwriting newer account data. If saving fails, keep the page open and use its recovery controls. A conflict or expired session requires exporting unsaved work before reloading.

Research records include command timing, model confidence scores and observations that you enter. They contain no camera frames or audio recordings. Up to 10,000 recent events are retained per account. Recorded counts alone do not establish recognition accuracy.

Browser voice recognition may send audio to the browser's speech provider. Google Fonts makes an external font request. Recipe and profile image bytes live in the database. The camera model and runtime are bundled with the interface.

## Shared recipes

Open **Shared recipes** in the sidebar to browse published recipes. Use **Share one of my recipes** to choose a recipe and explicitly publish it with your username. Recipes are private by default. The shared listing endpoint is public, while publishing and removing a publication require a signed-in account. Local development does not publish the application on the internet.

Sharing creates a separate snapshot of the recipe. Editing or deleting the private recipe does not automatically update or remove that snapshot. Share the recipe again to update it or select **Stop sharing** to remove it. Only its author can update or remove a publication. **Save a copy to My recipes** creates an independent private recipe that can be edited and cooked normally. Removing a publication does not remove copies other people already saved. Plans, research records and personal favorite choices are never included in the shared snapshot.

Only share recipe text and photos you have permission to publish.

## Profiles and community

Open **My profile** or select your avatar to open your dedicated profile page. **Edit profile** opens a page with your display name, photo, cooking bio and optional Instagram/website links. The profile page contains Recipes and Following sections. Recipes shows the account's deliberately shared recipes. The private library is accessible in My kitchen. A featured recipe appears publicly only if that recipe has a shared publication.

**Search cooks** is available in the public navigation and kitchen sidebar. It matches public usernames and display names, shows results in a dropdown and opens a dedicated profile page when a result is selected. There is no separate user-search page. Profiles are private by default. Turning on **Make my profile public** makes the selected profile details visible and allows following. The Following count and list use the same public, active-profile visibility rules. Following a cook never grants access to private recipes, plans or research records.

Changing a profile back to private hides its personal fields and excludes it from public search and Following feeds. A deliberately published recipe remains shared until its author stops sharing it.

The photo editor accepts JPG, PNG and WebP originals up to 20 MB, 8192 pixels per side and 32 million pixels. Before upload, rotate, crop, zoom or reposition the preview or use Reset or Cancel. The edited output must satisfy the server limit of 2 MB, 4096 pixels per side and 16 million pixels. The server validates and decodes them, corrects orientation and saves a smaller JPEG without the original metadata. Avatar image bytes are stored directly in owner-linked database records. Access respects profile visibility. Social links open the supplied external profile. They do not connect or grant access to an Instagram account.

Signed-in users can like and comment on shared recipes. Likes are public counts and are separate from private Favorites. Comments are public and limited to 1500 characters and 20 new comments per user per hour. A commenter or the recipe author can delete a comment. Public display names are used where available; otherwise the author’s username appears. Emails, plans and research records are excluded. Removing a shared recipe also removes its likes and comments.

**Copy recipe link** creates a link that guests can open without signing in. A localhost link is usable only on the computer running the app. Links copied from the hosted app use its public address and can be opened on other devices. Reports, blocking and administrator moderation tools are not yet implemented.

## Library and meal planning

Choose a featured recipe in **My recipes** or select **None** to hide the featured banner. The choice belongs to the signed-in account and persists in workspace settings. At phone widths, the banner photo appears above the text. Time and hands-free labels keep each icon and its text together.

Meal Planner supports multiple recipes per day. Add a recipe to a date without replacing its existing meals or remove a single planned entry. Shopping List includes ingredients from every planned recipe in the selected week. Numeric quantities are combined by ingredient and unit; original text quantities stay as written.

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

## Formatting

The frontend uses Prettier and the backend uses Black. To install the backend development formatter, run:

```sh
backend/.venv/bin/python -m pip install -r backend/requirements-dev.txt
```

This changes packages in the local Python environment. It does not change account records. Formatting commands are listed in the implementation guide with their effects.

## Deployment

The application runs at [mise-en-palm-efu1.onrender.com](https://mise-en-palm-efu1.onrender.com/). Render builds the Dockerfile from `main` and runs Django with the bundled React interface. The web service and PostgreSQL database use free plans in the same region. The free database expires after 30 days. Its expiry is shown in the Render dashboard.

The initial transfer included accounts, recipe wording, shared publications, profiles, follows, meal plans, settings and database image records. External database connections are blocked after that transfer. Images remain in database fields.

`render.yaml` defines the services. The app reads `DATABASE_URL`, uses Render's supplied hostname and trusts its HTTPS proxy when `RENDER=true`. `/health/` checks the database connection and returns a small status response. Automatic deployment is disabled. Push source changes to `main`, then request a deployment in Render when those changes should go live. Documentation-only changes can remain on GitHub without rebuilding the website.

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

## Current limits

Password reset email, email verification and multi-factor authentication are not implemented. Login throttling currently uses an in-process cache. Multiple production processes need a shared cache and an additional request limiter at the hosting layer.

Cooking timers run while the cooking view is open. Leaving that view or closing the tab stops them. There is no background notification service. Voice recognition and screen wake lock depend on browser support.

## Touchless cooking

Open a recipe and choose **Let’s cook**. Enable the camera or microphone through the cooking panel and grant the browser permission. Camera frames are processed on the device. Browser speech recognition may use its provider's remote service.

All gestures are available together. An open palm advances a step and a closed fist goes back. Thumbs up opens its timer control. Point with 1 finger and hold briefly to establish a resting hand height. Move the pointing hand up or down to scroll continuously. Returning to the resting height or lowering the hand stops scrolling. Step changes and timer gestures need a deliberate hold followed by release.

For example, say “set a timer for 20 minutes” while following a cooking step. The app starts that duration and shows the countdown beside the navigation buttons. Say “pause timer”, “resume timer” or “cancel timer” to control the current step's timer. Voice also accepts “next step”, “previous step”, “go to step 4”, “read the step”, “scroll down”, “scroll up”, “scroll to top” and “scroll to bottom”. The expandable **Voice commands** list contains examples.

Give a thumbs up to open the compact timer control. Point and move the hand up to increase minutes or down to decrease them. Give another thumbs up to start. While this control is open, pointing adjusts its value and page scrolling pauses automatically. A closed fist closes the adjustment. Timer duration can also be entered in minutes. The accepted range is 1-1440 minutes. A step's suggested duration supplies its initial value. Steps without a suggestion begin at 5 minutes. Each step remembers its chosen duration during the open cooking session. Thumbs up pauses or resumes an existing countdown. The recipe overview places its photograph beside the summary and groups download controls together. The full ingredients and original method remain below. Cooking mode uses a compact recipe heading, collapsible ingredients, 1 progress bar and an expandable step chooser. Say “show ingredients” or “hide ingredients” to control that panel by voice. Gesture help is expandable while camera and voice controls remain visible. On larger screens, timer controls sit between Previous and Next. On narrow screens, the timer sits above those buttons.

Only the current step's countdown appears in its controls. Earlier timers continue within the open cooking view and produce a completion announcement. When a countdown reaches zero, the app announces its step number and displays Time up with Dismiss, Restart and Add time. Point vertically to select an action and give a thumbs up to confirm. Voice accepts “dismiss timer”, “restart timer”, “add time” and “add 5 minutes”. Restart uses the original countdown duration. Add time opens an extra-duration control. A notice explains when an earlier timer is active. Return to that step to control it. Leaving cooking or closing the tab stops timers.

Say “finish cooking” to request completion. Say “confirm finish” within 20 seconds to finish and stop timers or “keep cooking” to continue. Navigating to another step cancels the pending confirmation.

## Recipe wording and images

Supplied ingredient names, text quantities and instructions are retained. Text quantities such as bowl sizes or ranges stay unchanged when servings change. Numeric quantities scale with the serving control. Original wording is kept in `backend/kitchen/original_recipe_wording.json`. Editorial notes remain separate.

Recipe photos support up to 5 images, with the first used as the cover. Photo uploads open an adjustment preview with rotation, crop, zoom and positioning controls. Apply saves the adjusted image. Cancel leaves the original file unchanged. Profile photos use the same adjustment workflow.

Recipe uploads and profile photos are stored in `Photo.data` as binary database values. Starter photos and archived originals are stored in `ImageAsset.data`. `/media/photos/` and `/media/samples/` serve database bytes with their access checks. Back up the database to preserve both recipes and images. A fresh empty database needs image records restored before existing image URLs can resolve.

Migration `0006_database_images` imports existing loose images before removing the old file field. The cleanup command `backend/.venv/bin/python backend/manage.py remove_migrated_image_files` checks source files against database bytes without deleting them. Adding `--remove-verified` removes matched files. A missing or mismatched record stops cleanup before removal. Keep a database backup before using that option.

## Assets and credits

Public page layout references include [Love and Lemons](https://www.loveandlemons.com/), [Pinch of Yum](https://pinchofyum.com/) and [Budget Bytes](https://www.budgetbytes.com/). Icons come from Lucide. The interface uses DM Sans and Manrope.

Starter photographs originated from Unsplash. Representative Wikimedia Commons photographs are used for dishes without a supplied replacement. Source and licence links appear with recipe photographs. Full credits are retained in `backend/recipe_samples/credits.json`.

Hand recognition uses the official [MediaPipe Gesture Recognizer](https://developers.google.com/edge/mediapipe/solutions/vision/gesture_recognizer?tab=Web) model and bundled runtime. The implementation guide explains where those files live.
