import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  CameraOff,
  Check,
  ChevronLeft,
  Clock,
  Hand,
  Mic,
  MicOff,
  Pause,
  Play,
  RotateCcw,
  ThumbsUp,
  MousePointer2,
  Volume2,
  X,
} from "lucide-react";
import type {
  Action,
  InputSource,
  Recipe,
  ResearchEvent,
  Settings,
} from "../types";
import { ingredientQuantity, formatTime } from "../lib";
import { useGestures } from "../hooks/useGestures";
import { speak, useVoice } from "../hooks/useVoice";
type Timer = {
  id: string;
  step: number;
  duration: number;
  remaining: number;
  deadline: number;
  running: boolean;
  done: boolean;
};
export default function Cooking({
  recipe,
  servings,
  settings,
  log,
  onClose,
  onNotice,
}: {
  recipe: Recipe;
  servings: number;
  settings: Settings;
  log: (type: string, data?: Partial<ResearchEvent>) => void;
  onClose: () => void;
  onNotice: (text: string) => void;
}) {
  const headerRef = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    headerRef.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [recipe.id]);
  const [step, setStep] = useState(0);
  const [complete, setComplete] = useState(false);
  const [confirmFinish, setConfirmFinish] = useState(false);
  const finishRequestedAt = useRef(0);
  useEffect(() => {
    if (!confirmFinish) return;
    const timeout = setTimeout(() => {
      setConfirmFinish(false);
      finishRequestedAt.current = 0;
      setFeedback("Finish confirmation expired. Cooking continues.");
    }, 20000);
    return () => clearTimeout(timeout);
  }, [confirmFinish]);
  const [camera, setCamera] = useState(false);
  const [timers, setTimers] = useState<Timer[]>([]);
  const timersRef = useRef(timers);
  timersRef.current = timers;
  const firedTimers = useRef(new Set<string>());
  const [ingredientsOpen, setIngredientsOpen] = useState(false);
  const [checked, setChecked] = useState<string[]>([]);
  const stepMinutes = useRef<Record<number, string>>({});
  const [timerEditor, setTimerEditor] = useState(false);
  const [addingTime, setAddingTime] = useState(false);
  const [timerChoice, setTimerChoice] = useState(0);
  const pointDistance = useRef(0);
  function chooseMinutes(value: string) {
    if (!addingTime) stepMinutes.current[step] = value;
    setCustomMinutes(value);
  }
  const [customMinutes, setCustomMinutes] = useState(
    String(recipe.steps[0]?.minutes ?? 5),
  );
  useEffect(() => {
    setCustomMinutes(
      stepMinutes.current[step] ?? String(recipe.steps[step]?.minutes ?? 5),
    );
    setTimerEditor(false);
    setAddingTime(false);
    setTimerChoice(0);
    pointDistance.current = 0;
  }, [step, recipe.id]);
  const [feedback, setFeedback] = useState(
    "You’re in control. Take it one step at a time.",
  );
  const current = recipe.steps[step];
  function closeTimerEditor() {
    setTimerEditor(false);
    if (addingTime)
      setCustomMinutes(
        stepMinutes.current[step] ?? String(current.minutes ?? 5),
      );
    setAddingTime(false);
  }
  const logRef = useRef(log);
  logRef.current = log;
  useEffect(() => {
    logRef.current("cooking_started", {
      recipeId: recipe.id,
      details: {
        dwell: settings.dwell,
        cooldown: settings.cooldown,
        confidence: settings.confidence,
        servings,
      },
    });
    return () => {
      logRef.current("cooking_ended", { recipeId: recipe.id });
      window.speechSynthesis?.cancel();
    };
  }, []);
  useEffect(() => {
    let lock: WakeLockSentinel | undefined;
    let stopped = false;
    async function request() {
      if ("wakeLock" in navigator && document.visibilityState === "visible") {
        try {
          const acquired = await navigator.wakeLock.request("screen");
          if (stopped) {
            await acquired.release();
            return;
          }
          lock = acquired;
        } catch {
          // Cooking remains usable when a wake lock is unavailable.
        }
      }
    }
    void request();
    const visible = () => void request();
    document.addEventListener("visibilitychange", visible);
    return () => {
      stopped = true;
      void lock?.release();
      document.removeEventListener("visibilitychange", visible);
    };
  }, []);
  useEffect(() => {
    if (settings.readSteps && !complete)
      speak(`Step ${step + 1}. ${current.text}`);
  }, [step, settings.readSteps, complete, current.text]);
  const startTimer = useCallback(
    (source: InputSource, minutes?: number, add = false) => {
      const selectedMinutes = minutes ?? Number(customMinutes);
      if (
        !Number.isFinite(selectedMinutes) ||
        selectedMinutes < 1 ||
        selectedMinutes > 1440
      ) {
        setFeedback("Choose a timer from 1 to 1440 minutes.");
        return;
      }
      const existing = timersRef.current.find((t) => t.step === step);
      const remaining =
        add && existing && !existing.done
          ? existing.running
            ? Math.max(0, Math.ceil((existing.deadline - Date.now()) / 1000))
            : existing.remaining
          : 0;
      const duration = Math.round(selectedMinutes * 60) + remaining;
      if (!add && timersRef.current.some((t) => t.step === step && !t.done)) {
        setFeedback("A timer is already running for this step.");
        return;
      }
      const timer: Timer = {
        id: crypto.randomUUID(),
        step,
        duration: add && existing ? existing.duration : duration,
        remaining: duration,
        deadline: Date.now() + duration * 1000,
        running: true,
        done: false,
      };
      setTimers((t) => [...t.filter((old) => old.step !== step), timer]);
      if (!add) chooseMinutes(String(selectedMinutes));
      else
        setCustomMinutes(
          stepMinutes.current[step] ?? String(current.minutes ?? 5),
        );
      setTimerEditor(false);
      setAddingTime(false);
      log("timer_started", {
        recipeId: recipe.id,
        step,
        source,
        details: { seconds: duration },
      });
      setFeedback(
        `Timer started for ${duration / 60} ${duration === 60 ? "minute" : "minutes"}.`,
      );
    },
    [step, current.minutes, customMinutes, recipe.id, log],
  );
  const act = useCallback(
    (
      action: Action,
      source: InputSource,
      details: Record<string, unknown> = {},
    ) => {
      log("command", {
        recipeId: recipe.id,
        step,
        source,
        details: { action, ...details },
      });
      if (timerEditor && action === "previous" && source === "gesture") {
        closeTimerEditor();
        setFeedback("Timer adjustment closed.");
        return;
      }
      if (["next", "previous", "go_step"].includes(action)) {
        setConfirmFinish(false);
        finishRequestedAt.current = 0;
      }
      if (action === "next") {
        if (step < recipe.steps.length - 1) {
          setStep((s) => s + 1);
          setFeedback("Next step. You’ve got this.");
        } else
          setFeedback(
            "This is the final step. Choose Finish cooking when you’re ready.",
          );
      }
      if (action === "previous") {
        setStep((s) => Math.max(0, s - 1));
        setFeedback(step > 0 ? "Back one step." : "You’re on the first step.");
      }
      if (action === "timer") {
        const explicit =
          typeof details.minutes === "number" ? details.minutes : undefined;
        const existing = timersRef.current.find((t) => t.step === step);
        if (explicit !== undefined) startTimer(source, explicit, addingTime);
        else if (timerEditor) startTimer(source, undefined, addingTime);
        else if (existing?.done) {
          if (timerChoice === 0) {
            setTimers((ts) => ts.filter((t) => t.id !== existing.id));
            setFeedback("Timer dismissed.");
          }
          if (timerChoice === 1) startTimer(source, existing.duration / 60);
          if (timerChoice === 2) {
            setAddingTime(true);
            setCustomMinutes("5");
            setTimerEditor(true);
            pointDistance.current = 0;
          }
        } else if (existing) {
          if (source !== "gesture") {
            setFeedback(
              "A timer already exists. Use pause, resume, restart or add time.",
            );
            return;
          }
          setTimers((ts) =>
            ts.map((t) =>
              t.id === existing.id
                ? {
                    ...t,
                    remaining: t.running
                      ? Math.max(0, Math.ceil((t.deadline - Date.now()) / 1000))
                      : t.remaining,
                    running: !t.running,
                    deadline: Date.now() + t.remaining * 1000,
                  }
                : t,
            ),
          );
          setFeedback(existing.running ? "Timer paused." : "Timer resumed.");
        } else {
          setAddingTime(false);
          setTimerEditor(true);
          pointDistance.current = 0;
          setFeedback(
            "Point and move your hand up or down to choose minutes. Thumbs up starts the timer.",
          );
        }
      }
      if (action === "restart_timer") {
        const existing = timersRef.current.find((t) => t.step === step);
        if (existing) {
          const seconds = existing.duration;
          setTimers((ts) =>
            ts.map((t) =>
              t.id === existing.id
                ? {
                    ...t,
                    id: crypto.randomUUID(),
                    remaining: seconds,
                    deadline: Date.now() + seconds * 1000,
                    running: true,
                    done: false,
                  }
                : t,
            ),
          );
          setTimerEditor(false);
          setFeedback(`Timer restarted for ${seconds / 60} minutes.`);
        } else setFeedback("No timer on this step.");
      }
      if (action === "add_time") {
        if (typeof details.minutes === "number")
          startTimer(source, details.minutes, true);
        else {
          setAddingTime(true);
          setCustomMinutes("5");
          setTimerEditor(true);
          pointDistance.current = 0;
          setFeedback("Choose extra minutes, then give a thumbs up.");
        }
      }
      if (action === "scroll_top" || action === "scroll_bottom") {
        window.scrollTo({
          top:
            action === "scroll_top" ? 0 : document.documentElement.scrollHeight,
          behavior: "smooth",
        });
      } else if (action === "scroll_up" || action === "scroll_down") {
        window.scrollBy({
          top: (action === "scroll_down" ? 1 : -1) * window.innerHeight * 0.65,
          behavior: "smooth",
        });
      }
      if (action === "go_step" && typeof details.step === "number") {
        if (details.step <= recipe.steps.length) {
          setStep(details.step - 1);
          setFeedback(`Step ${details.step}.`);
        } else setFeedback(`This recipe has ${recipe.steps.length} steps.`);
      }
      if (action === "cancel_timer" && timerEditor) {
        setTimerEditor(false);
        setAddingTime(false);
      }
      if (["pause_timer", "resume_timer", "cancel_timer"].includes(action)) {
        const timer = timersRef.current.find(
          (t) => t.step === step && (action === "cancel_timer" || !t.done),
        );
        if (!timer) setFeedback("No active timer on this step.");
        else {
          const remaining = timer.running
            ? Math.max(0, Math.ceil((timer.deadline - Date.now()) / 1000))
            : timer.remaining;
          setTimers((ts) =>
            action === "cancel_timer"
              ? ts.filter((t) => t.id !== timer.id)
              : ts.map((t) =>
                  t.id === timer.id
                    ? {
                        ...t,
                        remaining,
                        running: action === "resume_timer",
                        deadline: Date.now() + remaining * 1000,
                      }
                    : t,
                ),
          );
          setFeedback(
            action === "cancel_timer"
              ? "Timer cancelled."
              : action === "pause_timer"
                ? "Timer paused."
                : "Timer resumed.",
          );
        }
      }
      if (action === "finish") {
        finishRequestedAt.current = Date.now();
        setConfirmFinish(true);
        setFeedback(
          "Say “confirm finish” to finish cooking and stop timers, or “keep cooking” to continue.",
        );
        speak(
          "Confirm finish to finish cooking and stop timers, or keep cooking to continue.",
        );
      }
      if (action === "keep_cooking") {
        setConfirmFinish(false);
        finishRequestedAt.current = 0;
        setFeedback("Keep cooking. Timers are unchanged.");
      }
      if (
        action === "confirm_finish" &&
        finishRequestedAt.current &&
        Date.now() - finishRequestedAt.current < 20000
      ) {
        setTimers([]);
        setCamera(false);
        setComplete(true);
        log("cooking_completed", { recipeId: recipe.id, step, source });
        setConfirmFinish(false);
        finishRequestedAt.current = 0;
      }
      if (action === "show_ingredients") setIngredientsOpen(true);
      if (action === "hide_ingredients") setIngredientsOpen(false);
      if (action === "repeat") speak(`Step ${step + 1}. ${current.text}`);
    },
    [
      step,
      recipe,
      log,
      startTimer,
      current,
      timerEditor,
      addingTime,
      timerChoice,
    ],
  );
  const voice = useVoice(
    (command) =>
      act(command.action, "voice", {
        minutes: command.minutes,
        step: command.step,
      }),
    (error) => {
      onNotice(error);
      log("voice_error", { recipeId: recipe.id, details: { error } });
    },
  );
  useEffect(() => {
    if (complete) voice.setEnabled(false);
  }, [complete]);
  const gesture = useGestures(
    camera && !complete,
    settings,
    (a, latency, confidence, continuous) => {
      if (continuous) {
        if (
          timerEditor ||
          timersRef.current.some((t) => t.step === step && t.done)
        )
          return;
        setFeedback(
          "Move your pointing hand up or down to scroll. Lower it to stop.",
        );
        log("command", {
          recipeId: recipe.id,
          step,
          source: "gesture",
          details: { action: a, latencyMs: Math.round(latency), confidence },
        });
      } else act(a, "gesture", { latencyMs: Math.round(latency), confidence });
    },
    (error) => {
      setCamera(false);
      onNotice(error);
      log("camera_error", { recipeId: recipe.id, details: { error } });
    },
    timerEditor || timers.some((t) => t.step === step && t.done)
      ? (distance) => {
          pointDistance.current += distance;
          const increments = Math.trunc(pointDistance.current / 48);
          if (!increments) return;
          pointDistance.current -= increments * 48;
          if (timerEditor)
            setCustomMinutes((value) => {
              const next = String(
                Math.max(1, Math.min(1440, (Number(value) || 1) - increments)),
              );
              if (!addingTime) stepMinutes.current[step] = next;
              return next;
            });
          else
            setTimerChoice((choice) =>
              Math.max(0, Math.min(2, choice + increments)),
            );
        }
      : undefined,
  );
  useEffect(() => {
    const listener = (e: KeyboardEvent) => {
      if (
        complete ||
        ["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(
          (e.target as HTMLElement).tagName,
        ) ||
        e.repeat
      )
        return;
      const actions: Record<string, Action> = {
        ArrowRight: "next",
        ArrowLeft: "previous",
        t: "timer",
        r: "repeat",
      };
      if (actions[e.key]) {
        e.preventDefault();
        act(actions[e.key], "keyboard");
      }
    };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [act, complete]);
  useEffect(() => {
    const interval = setInterval(
      () =>
        setTimers((ts) =>
          ts.map((t) => {
            if (!t.running) return t;
            const remaining = Math.max(
              0,
              Math.ceil((t.deadline - Date.now()) / 1000),
            );
            return {
              ...t,
              remaining,
              running: remaining > 0,
              done: remaining === 0,
            };
          }),
        ),
      250,
    );
    return () => clearInterval(interval);
  }, []);
  useEffect(() => {
    for (const t of timers) {
      if (t.done && !firedTimers.current.has(t.id)) {
        firedTimers.current.add(t.id);
        speak(
          `Your timer for step ${t.step + 1} is finished. Return to that step to dismiss, restart or add time.`,
        );
        setTimerChoice(0);
        setFeedback(`Timer for step ${t.step + 1} is finished.`);
        log("timer_finished", { recipeId: recipe.id, step: t.step });
      }
    }
  }, [timers, recipe.id, log]);
  function toggleTimer(timer: Timer) {
    setTimers((ts) =>
      ts.map((t) =>
        t.id === timer.id
          ? {
              ...t,
              running: !t.running,
              deadline: Date.now() + t.remaining * 1000,
            }
          : t,
      ),
    );
    log(timer.running ? "timer_paused" : "timer_resumed", {
      recipeId: recipe.id,
      step: timer.step,
      source: "touch",
    });
  }
  function exit() {
    if (
      timers.some((t) => !t.done) &&
      !window.confirm("Leave cooking? Active timers will stop.")
    )
      return;
    onClose();
  }
  return (
    <div className="cooking">
      <header className="cook-header" ref={headerRef} tabIndex={-1}>
        <button className="btn text" onClick={exit}>
          <ChevronLeft size={19} /> Recipe library
        </button>
        <div className="cook-brand">mise en palm</div>
        <span className="cook-header-spacer" aria-hidden="true" />
      </header>
      {complete ? (
        <div className="finished">
          <p className="eyebrow">MADE WITH A LITTLE LOVE</p>
          <h1>Look what you made.</h1>
          <p>{recipe.title}. Ready to enjoy.</p>
          <button className="btn primary" onClick={exit}>
            Back to your kitchen <ArrowRight size={18} />
          </button>
        </div>
      ) : (
        <div className="cook-layout">
          <main className="cook-main">
            <div className="cook-recipe-summary">
              <img src={recipe.image} alt="" />
              <div>
                <h2>{recipe.title}</h2>
                <p>
                  {servings} servings · {recipe.minutes} minutes
                </p>
              </div>
            </div>
            <details
              className="cook-ingredients"
              open={ingredientsOpen}
              onToggle={(event) => setIngredientsOpen(event.currentTarget.open)}
            >
              <summary>
                Ingredients{" "}
                <span>
                  {checked.length} of {recipe.ingredients.length} checked
                </span>
              </summary>
              <ul>
                {recipe.ingredients.map((i, n) => (
                  <li key={n}>
                    <label
                      className={checked.includes(i.name) ? "checked" : ""}
                    >
                      <input
                        type="checkbox"
                        checked={checked.includes(i.name)}
                        onChange={() =>
                          setChecked((c) =>
                            c.includes(i.name)
                              ? c.filter((x) => x !== i.name)
                              : [...c, i.name],
                          )
                        }
                      />
                      <span>
                        <strong>
                          {ingredientQuantity(i, servings / recipe.servings)}
                        </strong>{" "}
                        {i.name}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </details>
            <div className="step-top">
              <span className="eyebrow">LET’S MAKE SOMETHING GOOD</span>
              <span>
                Step {step + 1} of {recipe.steps.length}
              </span>
            </div>
            <div
              className="cook-progress"
              role="progressbar"
              aria-label="Recipe progress"
              aria-valuemin={0}
              aria-valuemax={recipe.steps.length}
              aria-valuenow={step + 1}
            >
              <span
                style={{
                  width: `${((step + 1) / recipe.steps.length) * 100}%`,
                }}
              />
            </div>
            <details className="cook-step-picker">
              <summary>Choose a step</summary>
              <label className="sr-only" htmlFor="cooking-step-picker">
                Go to step
              </label>
              <select
                id="cooking-step-picker"
                value={step}
                onChange={(e) => {
                  setStep(Number(e.target.value));
                  log("step_selected", {
                    recipeId: recipe.id,
                    step: Number(e.target.value),
                    source: "touch",
                  });
                }}
              >
                {recipe.steps.map((instruction, index) => (
                  <option value={index} key={index}>
                    {index + 1}. {instruction.text}
                  </option>
                ))}
              </select>
            </details>
            <div className="step-content">
              {current.section && (
                <p className="recipe-section-label">{current.section}</p>
              )}
              <h1 aria-live="polite" aria-atomic="true">
                {current.text}
              </h1>
              <button
                className="btn text read-step"
                onClick={() => act("repeat", "touch")}
              >
                <Volume2 size={19} /> Read this step
              </button>
            </div>
            <div className="cook-nav">
              <button
                className="btn secondary"
                disabled={step === 0}
                onClick={() => act("previous", "touch")}
              >
                <ArrowLeft size={18} /> Previous
              </button>
              <div className="cook-timer-control">
                {timerEditor ? (
                  <div
                    className="timer-editor"
                    role="group"
                    aria-label={addingTime ? "Add time" : "Set step timer"}
                  >
                    <label htmlFor="cooking-timer-minutes">
                      {addingTime ? "Extra minutes" : `Step ${step + 1} timer`}
                    </label>
                    <div className="timer-input-row">
                      <button
                        className="icon-btn"
                        aria-label="Decrease timer minutes"
                        onClick={() =>
                          chooseMinutes(
                            String(
                              Math.max(1, (Number(customMinutes) || 1) - 1),
                            ),
                          )
                        }
                      >
                        −
                      </button>
                      <input
                        id="cooking-timer-minutes"
                        aria-label="Timer minutes"
                        type="number"
                        min="1"
                        max="1440"
                        value={customMinutes}
                        onChange={(e) => {
                          if (addingTime) setCustomMinutes(e.target.value);
                          else chooseMinutes(e.target.value);
                        }}
                      />
                      <span>min</span>
                      <button
                        className="icon-btn"
                        aria-label="Increase timer minutes"
                        onClick={() =>
                          chooseMinutes(
                            String(
                              Math.min(1440, (Number(customMinutes) || 1) + 1),
                            ),
                          )
                        }
                      >
                        +
                      </button>
                    </div>
                    <div className="timer-editor-actions">
                      <button
                        className="btn primary"
                        onClick={() => act("timer", "touch")}
                      >
                        {addingTime ? "Add time" : "Start timer"}
                      </button>
                      <button
                        className="btn secondary"
                        onClick={closeTimerEditor}
                      >
                        Cancel
                      </button>
                    </div>
                    <small>
                      Point up or down to adjust. Thumbs up to confirm.
                    </small>
                  </div>
                ) : (
                  !timers.some((t) => t.step === step) && (
                    <button
                      className="btn secondary"
                      onClick={() => act("timer", "touch")}
                    >
                      <Clock size={18} /> Set timer · {customMinutes} min
                    </button>
                  )
                )}
                {!timerEditor && timers.some((t) => t.step === step) && (
                  <section
                    className="active-timers"
                    aria-label="Cooking timers"
                  >
                    {timers
                      .filter((t) => t.step === step)
                      .map((t) => (
                        <div
                          className={`active-timer ${t.done ? "timer-done" : ""}`}
                          key={t.id}
                        >
                          <Clock size={19} />
                          <span>
                            Step {t.step + 1}
                            <strong
                              role="timer"
                              aria-label={`Step ${t.step + 1} timer`}
                            >
                              {t.done ? "Time up" : formatTime(t.remaining)}
                            </strong>
                          </span>
                          {t.done && (
                            <div className="timer-completion-actions">
                              {(
                                ["Dismiss", "Restart", "Add time"] as const
                              ).map((label, index) => (
                                <button
                                  key={label}
                                  className={`btn secondary ${timerChoice === index ? "gesture-selected" : ""}`}
                                  aria-pressed={timerChoice === index}
                                  onClick={() =>
                                    act(
                                      index === 0
                                        ? "cancel_timer"
                                        : index === 1
                                          ? "restart_timer"
                                          : "add_time",
                                      "touch",
                                    )
                                  }
                                >
                                  {label}
                                </button>
                              ))}
                              <small>
                                Point up or down to choose. Thumbs up to
                                confirm.
                              </small>
                            </div>
                          )}
                          {!t.done && (
                            <button
                              className="icon-btn"
                              aria-label={
                                t.running ? "Pause timer" : "Resume timer"
                              }
                              onClick={() => toggleTimer(t)}
                            >
                              {t.running ? (
                                <Pause size={17} />
                              ) : (
                                <Play size={17} />
                              )}
                            </button>
                          )}
                          <button
                            className="icon-btn"
                            aria-label="Dismiss timer"
                            onClick={() => {
                              setTimers((ts) =>
                                ts.filter((x) => x.id !== t.id),
                              );
                              log("timer_dismissed", {
                                recipeId: recipe.id,
                                step: t.step,
                              });
                            }}
                          >
                            <X size={17} />
                          </button>
                        </div>
                      ))}
                  </section>
                )}
              </div>
              {step === recipe.steps.length - 1 ? (
                <button
                  className="btn primary"
                  onClick={() => {
                    if (
                      timers.some((t) => !t.done) &&
                      !window.confirm(
                        "Finish cooking? Any active timers will stop.",
                      )
                    )
                      return;
                    setTimers([]);
                    voice.setEnabled(false);
                    setCamera(false);
                    setComplete(true);
                    log("cooking_completed", {
                      recipeId: recipe.id,
                      step,
                      source: "touch",
                    });
                  }}
                >
                  <Check size={19} /> Finish cooking
                </button>
              ) : (
                <button
                  className="btn primary"
                  onClick={() => act("next", "touch")}
                >
                  Next step <ArrowRight size={18} />
                </button>
              )}
            </div>
            {timers.some((t) => t.step !== step && !t.done) && (
              <p className="background-timer-note">
                An earlier step has an active timer. It will alert you when
                finished. Return to that step to pause or cancel it.
              </p>
            )}
            {confirmFinish && (
              <div className="finish-confirmation">
                <p>Finish cooking and stop timers?</p>
                <button
                  className="btn secondary"
                  onClick={() => act("keep_cooking", "touch")}
                >
                  Keep cooking
                </button>
                <button
                  className="btn primary"
                  onClick={() => act("confirm_finish", "touch")}
                >
                  Confirm finish
                </button>
              </div>
            )}
            <p className="cook-feedback" role="status">
              {feedback}
            </p>
          </main>
          <aside className="hands-free">
            <div className="panel-label">
              <Hand size={18} />
              <h3>A helping hand</h3>
            </div>
            <p>Messy hands? Keep cooking without touching the screen.</p>
            <div className="camera-box">
              <video
                ref={gesture.videoRef}
                autoPlay
                muted
                playsInline
                className={!camera ? "hidden" : ""}
              />
              {!camera && (
                <>
                  <div className="camera-art">
                    <Hand size={44} strokeWidth={1.2} />
                  </div>
                  <strong>Your kitchen. Your privacy.</strong>
                  <span>Video is processed on this device.</span>
                </>
              )}
              <div className={`camera-state ${camera ? "live" : ""}`}>
                {camera ? (
                  <>{gesture.status}</>
                ) : (
                  <>
                    <CameraOff size={14} /> Camera off
                  </>
                )}
              </div>
            </div>
            <button
              className={`btn ${camera ? "secondary" : "primary"} full`}
              onClick={() => {
                setCamera((c) => !c);
                log(camera ? "camera_disabled" : "camera_enabled", {
                  recipeId: recipe.id,
                });
              }}
            >
              {camera ? <CameraOff size={17} /> : <Camera size={17} />}{" "}
              {camera ? "Turn camera off" : "Enable gestures"}
            </button>
            <div
              className="dwell-track"
              role="progressbar"
              aria-label="Gesture hold progress"
              aria-valuenow={Math.round(gesture.progress * 100)}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <span style={{ width: `${gesture.progress * 100}%` }} />
            </div>
            <details className="cook-gesture-help">
              <summary>Gesture guide</summary>
              <div className="gesture-guide">
                <div>
                  <MousePointer2 size={22} />
                  <span>
                    Point with 1 finger
                    <small>
                      {timerEditor
                        ? "Move hand to adjust minutes"
                        : timers.some((t) => t.step === step && t.done)
                          ? "Move hand to choose timer action"
                          : "Move hand up or down to scroll"}
                    </small>
                  </span>
                  <kbd>↕</kbd>
                </div>
                <div>
                  <Hand size={22} />
                  <span>
                    Open palm
                    <small>Next step</small>
                  </span>
                  <kbd>→</kbd>
                </div>
                <div>
                  <span className="fist-icon">✊</span>
                  <span>
                    Closed fist
                    <small>Previous step</small>
                  </span>
                  <kbd>←</kbd>
                </div>
                <div>
                  <ThumbsUp size={22} />
                  <span>
                    Thumbs up
                    <small>
                      {timerEditor
                        ? "Confirm timer"
                        : timers.some((t) => t.step === step && t.done)
                          ? "Confirm timer action"
                          : timers.some((t) => t.step === step)
                            ? "Pause or resume timer"
                            : "Set timer"}
                    </small>
                  </span>
                  <kbd>T</kbd>
                </div>
              </div>
              <p className="gesture-note">
                {timerEditor
                  ? "Point and move your hand up to increase minutes or down to decrease. Thumbs up confirms. A closed fist closes the adjustment."
                  : timers.some((t) => t.step === step && t.done)
                    ? "Point and move your hand up or down to select Dismiss, Restart or Add time. Thumbs up confirms the highlighted action."
                    : `Hold for ${(settings.dwell / 1000).toFixed(1)}s. Keep 1 finger extended and move your hand vertically to scroll. Return to its starting height or lower your hand to stop. Release between step changes and timer gestures.`}
              </p>
            </details>
            <div className="voice-panel">
              <button
                className={`btn secondary full ${voice.enabled ? "listening" : ""}`}
                disabled={!voice.supported}
                onClick={() => {
                  voice.setEnabled((e) => !e);
                  log(voice.enabled ? "voice_disabled" : "voice_enabled", {
                    recipeId: recipe.id,
                  });
                }}
              >
                {voice.enabled ? <MicOff size={17} /> : <Mic size={17} />}{" "}
                {voice.enabled
                  ? "Stop listening"
                  : voice.supported
                    ? "Enable voice"
                    : "Voice not supported"}
              </button>
              <p>
                {voice.enabled
                  ? voice.heard
                    ? `Heard: “${voice.heard}”`
                    : "Listening for a command…"
                  : "Say “next step”, “scroll down” or “set a timer for 20 minutes”."}
              </p>
              <details className="voice-help">
                <summary>Voice commands</summary>
                <ul>
                  <li>Next step / previous step / go to step 4</li>
                  <li>
                    Scroll up / scroll down / scroll to top / scroll to bottom
                  </li>
                  <li>Set a timer for 20 minutes / set a timer for 1 hour</li>
                  <li>
                    Pause timer / resume timer / dismiss timer / restart timer
                  </li>
                  <li>Add time / add 5 minutes</li>
                  <li>Read the step / show ingredients / hide ingredients</li>
                  <li>Finish cooking / confirm finish / keep cooking</li>
                </ul>
              </details>
              <small>
                Voice recognition may use your browser’s speech service.
              </small>
            </div>
            <button
              className="btn text small"
              onClick={() => {
                log("breakdown_reported", {
                  recipeId: recipe.id,
                  step,
                  details: { kind: "false_activation" },
                });
                onNotice(
                  "Marked as an accidental activation in your research log.",
                );
              }}
            >
              <RotateCcw size={14} /> Mark accidental activation
            </button>
          </aside>
        </div>
      )}
    </div>
  );
}
