# HCI design notes

## Purpose

Mise en Palm supports cooking while a person's hands are wet, occupied or covered in food. The main interaction is touchless control through deliberate hand gestures and voice commands. Touch and keyboard controls provide additional ways to complete the same cooking task.

Human-computer interaction, shortened to HCI, concerns how people understand and use the interface. These notes connect the implemented controls to that purpose.

## Follow one cooking task

Consider a person making lemon and spinach pasta. They open the recipe, choose 4 servings and select Let’s cook. The screen presents 1 instruction at a time with ingredients nearby. After enabling the camera or microphone, they can advance through the instructions without touching the screen.

For example, the cook says “set a timer for 20 minutes”. The countdown appears beside the step navigation. They can pause it with “pause timer” and continue with “resume timer”. Moving to the next step hides that countdown from the current controls. The earlier timer continues within the open cooking view and announces its step number when it finishes.

## Keep gestures predictable

An open palm advances a step, a closed fist goes back and thumbs up opens its timer control. Pointing with 1 finger controls scrolling through vertical hand movement. These actions are available together, with no mode selector.

A pointing hold establishes the hand's resting height. Movement above or below that height controls scroll direction and speed. Returning near that height or lowering the hand stops movement. A small resting region absorbs minor hand movement.

The camera panel displays recognition state and hold progress. Step changes and timer commands use a confidence threshold, deliberate hold, cooldown and release requirement. Pointing uses the initial hold followed by continuous control. Losing recognition, hiding the tab or turning off the camera stops scrolling.

## Make voice commands discoverable

The voice panel shows example phrases and an expandable command list. Commands cover navigation, reading the current instruction, scrolling, timer duration, timer controls, gesture mode and finishing cooking. For example, “go to step 4” moves directly to that instruction.

Finishing cooking uses a 2-stage spoken interaction. “Finish cooking” opens a confirmation. “Confirm finish” completes it within 20 seconds and stops timers. “Keep cooking”, a step change or expiry cancels the pending request. This gives the person an opportunity to recover from an unintended request without reaching for a button.

Camera and microphone access begin after the person enables them and grants browser permission. Camera frames stay on the device. The browser's speech service may process audio remotely. The interface explains that difference near the controls.

## Group related controls

The recipe overview pairs its photograph with the summary and actions. Ingredients and the complete method use separate columns with readable spacing. Cooking uses a main instruction area beside a compact hands-free panel. Ingredients open below the recipe heading and gesture instructions open within their help section. A single progress bar and step chooser keep long recipes from adding rows of progress marks. The compact timer sits between Previous and Next on larger screens. On narrow screens, it occupies a row above those buttons. Thumbs up opens the duration control. Pointing adjusts minutes and another thumbs up confirms. That step retains its chosen duration during the cooking session. The active countdown replaces the duration-entry controls. Completion exposes Dismiss, Restart and Add time through gesture selection, voice and touch. This keeps timer operation close to navigation without adding a large panel.

The ingredient editor groups quantity, unit and ingredient name. The step editor keeps instruction text beside its optional timer value. Separate section labels show how fields belong together. Proximity helps people locate related controls through their position.

## Show useful feedback

Cooking displays the current step, timer state, camera state and gesture hold progress. Text explains rejected actions and errors. An earlier-step timer notice makes background activity visible while leaving the current countdown area clear.

Ordinary saves happen quietly. A persistent recovery message appears when account changes cannot be saved. The interface offers retry for connection failures and export followed by reload for conflicts or an expired session. Workspace revisions protect against replacing newer records with an older browser snapshot.

## Support access and recovery

Frequently used controls have labelled actions and room around their targets. Shared action rows use a 12-pixel gap and a 46-pixel minimum button height. Library heading actions share their height and baseline. Text buttons use the same minimum height. On narrow screens, action rows wrap with consistent spacing. Common icon controls have a 44 CSS pixel target. Cooking navigation has a 52-pixel minimum height. Step indicators wrap within the available width and retain a 24-pixel target.

The editor returns focus to a nearby field after a row is removed. Dialogs have accessible names and restore focus when closed. The kitchen sidebar remains outside the keyboard order while hidden and contains focus when open. Escape, outside taps and a labelled X close it.

Cooking instructions use a polite live region to announce a changed step to assistive software. Current timers have a timer role and step-specific labels. Colour is accompanied by text for errors, camera state and timer completion.

[W3C target-size guidance](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum) and [contrast guidance](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum) explain the accessibility concerns behind target spacing and readable text. The interface uses DM Sans and Manrope with a shared text and button palette.

## Keep navigation consistent

Home, Recipes and About are separate public views. Public and kitchen navigation collapse behind a hamburger icon at widths up to 1100 CSS pixels. The menu keeps the same destinations and user search available on smaller screens.

Search cooks stays in navigation. Each result shows a display name, username and available avatar. Selecting a result opens a dedicated profile page. Search includes public profiles belonging to active accounts.

The featured recipe belongs to the account's preferences. Selecting None hides its banner. On phones, its photo sits above the text. Each metadata icon stays beside its label while separate groups can wrap.

## Explain visibility

Publishing a recipe and making a profile public are separate actions. Public profile recipes contain deliberately shared publications. Private recipes, meal plans and research records remain in the account workspace.

Private favorites and public likes have separate labels and purposes. A published recipe explains that previously saved private copies remain after sharing stops. The Following count and displayed accounts use the same visibility rules.

## Relate design to its purpose

The [usability heuristics described by Nielsen Norman Group](https://www.nngroup.com/articles/ten-usability-heuristics/) provide a framework for visible feedback, consistency, error prevention and recovery. The project applies those concerns through the controls described above. The design objective is for a cook to follow instructions, manage time and move around the cooking screen with minimal physical contact.
