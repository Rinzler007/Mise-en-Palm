# Validation record

## Scope

This record describes checks on the current implementation. Automated checks use simulated inputs and a temporary SQLite test database. They provide evidence for the cases they exercise. They do not establish usability or physical recognition accuracy.

## Automated checks

The frontend suite covers gesture hold timing, cooldown, release, gesture changes, recipe import validation, duplicate identifiers, timer display, request protection and API error reporting. It also checks three selected solid colour pairs against a contrast ratio of 4.5:1.

The colour calculation reads tokens from `src/styles.css`. It converts each red, green and blue component from its CSS byte value to a normalized value between 0 and 1. It then converts the component to linear light and combines the components into relative luminance. This luminance is a dimensionless value. The contrast ratio is the lighter luminance plus 0.05 divided by the darker luminance plus 0.05. The threshold comes from the W3C guidance linked in the HCI notes. It is not a measured device-light value.

The backend suite covers password validation and hashing, session creation and logout, request-token checks, login throttling, owner-scoped access, identifier collisions across accounts, persistence, invalid input and stale-revision rejection. It uses Django's temporary test database. No real account records are used by that suite.

`npm run build` checks TypeScript before bundling the production interface. Django's configuration check reports settings errors. The migration dry run reports model changes without creating migration files. Prettier and Black check consistent formatting. They do not prove that code is correct.

Python comments and formatting in the current documentation pass were checked by comparing parsed syntax trees before and after editing. The trees matched. This establishes that the Python instructions were preserved through that pass.

## Current check results

The following checks completed on November 9, 2026:

| Check                                     | Result                            |
| ----------------------------------------- | --------------------------------- |
| Frontend logic and selected colour checks | 8 tests passed                    |
| Django backend checks                     | 14 tests passed                   |
| Production build and TypeScript           | Passed                            |
| Prettier source/documentation check       | Passed                            |
| Black Python check                        | Passed for 13 files               |
| Django configuration check                | No issues reported                |
| Database migration dry run                | No missing migrations reported    |
| Python instruction preservation           | All compared syntax trees matched |

The two test suites contain 22 tests in total. These results describe the checked code paths. The browser and physical-device limits below still apply.

## Live integration check

A live check in this development session created a temporary account through the frontend's API proxy. It saved a recipe, checked the database record, signed out, signed back in and checked that the recipe persisted. The temporary account was removed afterward. The check exercised HTTP requests. It did not interact with the rendered account form.

## Untested behaviour

Browser automation was blocked in the authoring session. Rendered desktop/mobile layouts, keyboard focus movement, screen-reader announcements, zoom and touch behaviour remain unverified. The updated ingredient/step form needs hands-on entry, row-removal and discard-recovery checks.

Camera recognition has not been tested under real kitchen lighting, distance, sleeves or hand coating. Voice input has not been tested against fan noise, speech playback or delayed echoes. Wake lock support and sustained recognition performance need checks on the intended phone and laptop.

The selected colour test does not inspect the complete rendered style cascade, gradients or text over photos. No full accessibility conformance claim is made. PostgreSQL and the Docker deployment path have not been tested in this environment. No production service has been deployed.

## Research interpretation

The default 900 ms gesture hold, 1200 ms cooldown, 300 ms release interval and 0.75 confidence threshold are assigned starting values. They are not optimized study findings. The gate's recorded duration measures the accepted hold interval. Total recognition response time requires an observation that includes the physical gesture start.

Manual trial records and accidental-activation labels depend on the researcher's observations. Event counts alone do not measure accuracy. Computing an unintended-activation rate also needs a defined observation duration. Repeated correct arithmetic or simulated timings establish computational consistency for those cases. Physical accuracy and repeatability require relevant repeated observations on the actual device.

## Shared-library update, November 26, 2026

The production build, eight frontend tests and twenty backend tests passed after adding shared recipes. Six new backend tests cover private-by-default behavior, anonymous publication rejection, public response fields, owner-only removal, validated snapshot updates and copying a shared recipe into a different account. These checks use a temporary database. The shared-library dialog still needs hands-on desktop and mobile browser verification. No remote service has been published.

## Profiles and community update, November 26, 2026

The backend suite now contains 28 tests. Eight additional tests exercise private profile visibility, owner-only profile editing, link validation, photo decoding/resizing/removal, follow and like idempotency, private-profile following restrictions, the Following feed, comment validation/deletion/rate limits and CSRF enforcement. These are automated API checks with temporary records. Browser layout, keyboard/focus behavior in the new dialogs, photo selection and end-to-end link opening still need hands-on browser verification.

## Frontend folder and readable recipe documents

The frontend now lives in frontend/, including dependencies, public assets and build configuration. Root npm commands delegate to it. Django and Docker use frontend/dist. The production build, eight frontend tests, 34 backend tests and Django system checks passed after the move. Document tests cover Word round trips, edited content, invalid uploads, authentication, CSRF and PDF output. A sample exported PDF was rendered and visually inspected. Word/PDF download controls, Word review dialogs and the sidebar still need a hands-on browser check after restarting the application.

## Backend photos and guest browsing

The frontend package, lock file, scripts and installed dependencies are now all inside frontend/. Run npm commands using --prefix frontend from the root. The previous root launcher package was removed. This supersedes the earlier root-command note.

The application supports five recipe photos with an editable cover and gallery. Photo bytes are stored directly in owner-linked database records. Profile uploads now save a media reference instead of base64 image data. Starter photos are served by Django, with compatibility routes for existing recipes. Guests can browse shared recipes and comments from the account screen. Signing in is required to like, comment, follow or save a private copy. Private recipe photos are guarded by owner and saved-copy/publication references. A saved copy keeps access if the original publication is removed.

The production build, eight frontend tests and 39 backend tests passed. New backend tests verify private image access, publication and unpublication, saved-copy retention, avatar visibility, invalid uploads, the five-photo limit, anonymous discussion permissions and sample compatibility routes. Browser camera, upload selection, guest navigation and layout still require a real browser check after restarting the server.

## Final local integration checks

The final scope adds a public landing page, search and guest recipe viewing, full-page recipe details with direct discussion access, recipe-specific sharing confirmation, text quantities, source photo credits and an idempotent local demo seed. The seed creates three labelled demo accounts and distributes sixteen recipes four per account including the owner. Two examples per account are shared. Existing owner/admin recipes and passwords remain untouched. A private SQLite backup was taken before applying the seed. A test confirms repeatability, owner password retention and existing-recipe retention.

The backend suite now has 42 tests and the frontend suite has 10. Additional checks cover owner-scoped publication lookup, text quantity scaling rules, unsafe photo credits and Word round trips for text quantities and credits. All passed. The sixteen sourced dish photos were inspected together for matching, and a sample PDF was rendered and inspected. No real cooking trials or performance evaluation results were added.

Photo credit records are in backend/recipe_samples/credits.json. Representative images are identified as such in the recipe view. Source image bytes are retained in the database and are cropped only for display. The source recipe revisions for raw poultry follow https://ask.fsis.usda.gov/article/Should-I-wash-chicken-or-other-poultry-before-cooking and https://ask.fsis.usda.gov/article/What-is-a-safe-internal-temperature-for-cooking-meat-and-poultry .

Live Safari screen observations confirmed the original generic share picker and hidden-below-the-fold discussion issue. The recipe-specific confirmation was visible after hot reload. Full guest, photo selection and discussion interactions still require hands-on browser testing; automated API checks and builds do not establish real camera recognition performance.

## Personal photos, photo adjustment and public navigation

User-supplied dish photos replace the matching representative images in recipe records and existing publications. Rajma now has its supplied recipe and photo. Original image bytes are retained in database ImageAsset records; normalised display images are owned by the supplying account through Photo records. Wikimedia attribution was removed from replaced photos. Unsupplied dishes retain their credited images. Backing up the database preserves these images without a separate media folder.

The upload workflow now provides local preview, 90-degree left/right rotation, original/square/landscape/portrait crop proportions, zoom, horizontal and vertical positioning, reset, Apply and Cancel. Both recipe and profile uploads use it. Original source files are not modified. Edits are exported to bounded JPEG files before the server validates them. Two new geometry tests cover rotation, crop boundaries, zoom and positioning. All 12 frontend tests and the production build pass. Browser selection, canvas preview and pointer/keyboard interaction remain to be verified hands-on.

Logged-out navigation now separates Home, Recipes and About into distinct URL views. Home has an introduction and a small selection of featured recipe links; the full searchable catalogue lives on Recipes. The previous full catalogue embedded on Home was removed. Visible interface copy and saved recipe ranges use regular hyphens, numeric quantities and no em dashes, en dashes or Oxford commas.

## Original wording and public-layout revision

The owner’s later instruction to preserve recipe wording supersedes the earlier editorial rewrites. All 16 supplied ingredient lists and method lists were restored in seed data, local recipes and their existing publications. Images and account allocation were preserved. Method counts are 36, 20, 8, 7, 12, 4, 13, 8, 15, 9, 20, 13, 15, 13, 21 and 11. The blender sub-list remains inside its original instruction. Chole and Bhature section names are stored separately from unchanged method text. An additional integration test exports and reimports all 16 recipes and verifies instruction text, section names, ingredient names and counts.

The public styles now have an owning frontend/src/public.css file. Superseded public rules were removed from the general stylesheet. Home uses a recipe-discovery introduction, search, recipe shortcuts and selected food cards. Butter Chicken is included; the 3 named excluded dishes remain available outside the featured homepage collection. About, Recipes and sign-in share consistent widths, spacing, links and footer alignment. Logged-in public-page routing no longer sends About URLs to the account dashboard. Saving a public recipe from a signed-in public page awaits a successful owner-scoped workspace update before confirming.

The duplicate back button inside shared recipe content was removed. Recipe pages keep a single header back link and hide browsing controls while a recipe is open. Dialog focus restoration uses preventScroll; cooking resets the viewport in a layout effect at entry rather than inheriting library scroll. The visible wake-lock status label is removed while the wake-lock lifecycle remains. Browser interactions and visual balance still need hands-on review.

## Button and text alignment audit

A live browser review was attempted, but a saved browser permission denied access to the local app. No alternate browser or automation route was used to bypass that restriction. This pass is a source-level layout audit, not a completed visual inspection.

Corrections made: explicit wrapping action rows for recipe discussion, profile saves and recipe actions; consistent card action alignment when titles or authors wrap; shared-author text and links aligned within a flex row; header navigation wrapping between 701 and 950 pixels; a selector correction so My kitchen retains button padding; footer links and buttons with matching line-height and target height; narrow search forms stacked below 440 pixels; mobile long-label buttons allowed to wrap; recipe metadata wrapped consistently; long ingredient quantities constrained to their column. The negative footer offset was removed.

The production build and all 12 frontend tests passed. These verify compilation and existing logic, not rendered alignment. Desktop and mobile screenshots, authenticated views and focus behavior still require browser access for final visual confirmation.

## Database image storage correction

Migration 0006 copies photo, starter and archived image bytes into database fields. Existing URLs and private/public access rules are preserved. Cleanup compares every file's bytes with the database before removing loose copies. The local migration verified and removed 46 files after a migrated-database backup passed SQLite integrity checks. Source files in the user's Downloads folder were not modified. Fresh databases need the migrated image records restored because starter image files are no longer packaged.

Tests cover database upload bytes, no filesystem output, existing photo access rules, database sample responses and cleanup refusing to delete any files when a batch contains a mismatch. Browser upload interaction remains unverified because local browser access is blocked.
