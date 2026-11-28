# HCI design notes

## Purpose

The app supports cooking when a person's hands are wet, occupied or covered in food. Human-computer interaction, shortened to HCI, helps us reason about how the person sees feedback, chooses an action and recovers when something goes wrong.

The friendly recipe language is intentional. Controls still need clear names and useful feedback. A friendly appearance alone does not establish usability. The statements below describe implemented choices and the reasons for them. Their effects during cooking remain to be evaluated.

## Follow one cooking task

Consider a person cooking lemon and spinach pasta. They open the recipe, choose 4 servings and start cooking. The app displays 1 instruction at a time. Ingredient quantities stay nearby. The person can use a visible button, a keyboard shortcut, an open palm or the supported spoken command to advance.

The cook sees the gesture hold progress before the command is accepted. Afterward, the step text changes and the system asks for release before another gesture. A timer can remain visible while the person moves to the next instruction. If saving fails, a persistent message explains the recovery choices without hiding the cooking controls.

## Show the current state

Ordinary autosaves happen quietly. A persistent recovery message appears if changes cannot be saved. Routine saving and successful-save labels were removed to reduce header clutter. Cooking shows the current step, timer state, camera state and gesture hold progress. Errors use text and available actions. Decorative dots are not used to imply a connection or successful save.

These choices support visibility of system status. The save hook still tracks the server response internally. Immediate recipe updates do not by themselves prove a successful save. Revision checks, leave warnings and sign-out flushing protect against silently leaving unsaved work.

## Keep commands visible

The cooking panel lists all 3 gestures beside their meanings. Voice examples and keyboard alternatives are also visible. The person can recognize an available action without memorizing the whole command set.

Limiting gestures to 3 commands reduces the number of gesture choices. This is consistent with the concern behind Hick's Law: choosing among more alternatives can take longer. The project has not measured decision time or fitted a choice-time model. Gesture vocabulary size alone does not prove that the interface is easier to use.

## Make controls easier to reach

Common icon buttons, favorite buttons, serving controls and several other frequent controls have a minimum target size of 44 CSS pixels in each direction. Previous and next cooking controls have a minimum height of 52 CSS pixels. The clickable step indicators have a 24-pixel minimum height while keeping their thin visual progress marks.

Larger targets address the motor-control concern described by Fitts' Law. The project has not measured movement time, distance or pointing error. These sizes are design choices for evaluation.

[W3C target-size guidance](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum) explains why size and spacing matter. Some controls still need a complete rendered-page inspection. These rules do not establish full accessibility conformance.

## Group related information

The ingredient editor groups quantity, unit and ingredient name in each row. The step editor groups the instruction with its optional timer. Separate section labels distinguish ingredients from instructions. Cooking groups navigation, timers and hands-free controls by task.

Grouping uses proximity and visible structure to show relationships. This follows Gestalt principles of perceptual organization. The intended result is that the person can find related information without interpreting a special text format. The effect still needs observation during actual recipe entry.

## Prevent accidental actions

Gesture recognition uses a confidence threshold, a hold requirement, a cooldown and a release requirement. A held pose can fire once. It cannot keep advancing the recipe while the hand stays in that pose.

The recipe editor requires named ingredients and instructions. It offers labelled numeric fields for quantities and times. Removing the last ingredient or step is disabled so that the form always shows an entry field. Closing an edited form asks before discarding input.

Database validation and revision checks protect account records from invalid input and stale-window replacement. A conflict does not automatically overwrite newer account data.

These mechanisms address error prevention. They can also increase effort or delay. In particular, the default 900 ms hold may feel slow for some users. The current defaults have not been optimized through a cooking study.

## Support correction and recovery

The cook can return to the previous step, select a visible step, pause a timer or dismiss it. Touch and keyboard input remain available if recognition fails. Finishing cooking requires an explicit interface action on the final step.

Save failures remain visible in both main views. A connection failure offers retry. A conflict or rejected session explains the need to export unsaved work and reload. Retry is disabled when replaying the same request cannot fix the problem.

The editor returns keyboard focus to a nearby row after a row is removed. Dialogs have accessible names and return focus when closed. The kitchen menu stays outside the keyboard order while hidden, contains focus while open and supports Escape, outside tap and an X with an accessible Close navigation label. The X retains a 44-pixel touch target while taking less visual space than the former full-width close button.

Menu opening and dismissal were checked live. Screen-reader operation and a complete keyboard-only audit remain to be evaluated.

## Make text readable

The app retains DM Sans and Manrope. Important descriptions and form labels use larger text than the earlier interface. Secondary text is darker and common controls have more room around their labels. Colour is accompanied by wording for saving, camera errors and timers.

The selected solid text/button palette pairs are checked against a contrast ratio of at least 4.5:1. This follows [W3C contrast guidance](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum). The calculation checks configured colours only. It does not inspect every rendered combination, text over imagery, device brightness or a user's visual abilities.

The recipe editor uses the browser's required-field and range checks. Custom form errors are announced and receive focus. Current cooking instructions have a polite live region so assistive software can announce a changed step without relying on a colour change.

## Evaluate the design

The [usability heuristics described by Nielsen Norman Group](https://www.nngroup.com/articles/ten-usability-heuristics/) support the concerns above: visible feedback, consistent controls, prevention, recovery and clear help. They provide a review framework. They do not substitute for evaluating this implementation.

The next evaluation should follow the same pasta task through recipe entry, serving adjustment, cooking and error recovery. Check keyboard-only use, narrow screens, zoom, screen-reader announcements and whether saved state is understood correctly. Include camera denial, unsupported voice input and a disconnected server.

For gesture evaluation, record the intended gesture, observed response, lighting, camera distance, sleeves, hand condition and noise. Measure response time separately from the gate's recorded hold duration. Include periods of ordinary cooking movement to observe unintended activations.

Daily cooking notes should record breakdowns and workarounds. The proposed evaluation includes up to 10 participants comparing 3 hold times and a possible 2-week cooking diary. This is a proposal rather than a completed or finalised study. No user-study results or real-world recognition accuracy are claimed here.

## Profiles and shared recipes

Publishing and making a profile public are separate explicit actions. Private favorites remain separate from public likes. Profile forms explain which details become visible, and removing a publication explains that previously saved private copies remain. Written loading and error feedback is used without blinking status indicators. Profiles open as dedicated pages, while recipe editing and photo adjustment still use named dialogs. The profile separates public recipes from Following and offers Edit profile only for the owner.

## Responsive discovery and profile pages

At phone and tablet widths up to 1100 CSS pixels, navigation collapses behind a hamburger icon. The logo remains visible and the menu exposes the same destinations and search when opened. This reduces competing controls in a narrow header without removing functions. The kitchen sidebar uses the same breakpoint, avoiding the narrow content column observed during the tablet review.

User search stays in navigation instead of occupying a mostly empty page. Results show the display name, username and available avatar. Choosing a result opens a dedicated profile URL that can be revisited or shared. Search is limited to public, active profiles. The dropdown remains open through Safari's blur-before-click sequence, and supports Escape and outside-pointer dismissal.

The featured recipe is an account choice rather than an automatically selected dish. None removes the banner. On phones, the image and text stack vertically. Each time or hands-free icon stays with its own label, allowing groups to wrap without splitting their meaning. Related controls wrap rather than overlap.

The Following count and displayed accounts use matching visibility rules. A missing response field is reported as an unavailable list rather than incorrectly claiming that nobody is followed. These changes address consistent feedback and trust in displayed information.

Live inspections covered selected widths from 320 to 1440 pixels. These observations support the specific layouts checked, not every device, orientation, text size or assistive technology. The user reported checking camera gestures and microphone controls; no measured recognition result or formal study outcome is inferred from that report.
