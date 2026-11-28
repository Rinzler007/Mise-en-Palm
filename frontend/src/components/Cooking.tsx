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
  const [camera, setCamera] = useState(false);
  const [timers, setTimers] = useState<Timer[]>([]);
  const timersRef = useRef(timers);
  timersRef.current = timers;
  const firedTimers = useRef(new Set<string>());
  const [checked, setChecked] = useState<string[]>([]);
  const [customMinutes, setCustomMinutes] = useState(5);
  const [feedback, setFeedback] = useState(
    "You’re in control. Take it one step at a time.",
  );
  const current = recipe.steps[step];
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
    (source: InputSource, minutes?: number) => {
      const duration = (minutes ?? current.minutes ?? customMinutes) * 60;
      if (timersRef.current.some((t) => t.step === step && !t.done)) {
        setFeedback("A timer is already running for this step.");
        return;
      }
      const timer: Timer = {
        id: crypto.randomUUID(),
        step,
        duration,
        remaining: duration,
        deadline: Date.now() + duration * 1000,
        running: true,
        done: false,
      };
      setTimers((t) => [...t, timer]);
      log("timer_started", {
        recipeId: recipe.id,
        step,
        source,
        details: { seconds: duration },
      });
      setFeedback(`Timer started for ${duration / 60} minutes.`);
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
      if (action === "timer") startTimer(source);
      if (action === "repeat") speak(`Step ${step + 1}. ${current.text}`);
    },
    [step, recipe, log, startTimer, current],
  );
  const voice = useVoice(
    (a) => act(a, "voice"),
    (error) => {
      onNotice(error);
      log("voice_error", { recipeId: recipe.id, details: { error } });
    },
  );
  const gesture = useGestures(
    camera && !complete,
    settings,
    (a, latency, confidence) =>
      act(a, "gesture", { latencyMs: Math.round(latency), confidence }),
    (error) => {
      setCamera(false);
      onNotice(error);
      log("camera_error", { recipeId: recipe.id, details: { error } });
    },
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
        speak(`Your timer for step ${t.step + 1} is finished.`);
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
          <aside className="cook-ingredients">
            <p className="eyebrow">ON THE MENU</p>
            <h2>{recipe.title}</h2>
            <p className="muted-text">
              {servings} servings · {recipe.minutes} minutes
            </p>
            <img src={recipe.image} alt={recipe.title} />
            <h3>Everything you need</h3>
            <p className="muted-text small">Tap an ingredient as you go.</p>
            <ul>
              {recipe.ingredients.map((i, n) => (
                <li key={n}>
                  <label className={checked.includes(i.name) ? "checked" : ""}>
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
          </aside>
          <main className="cook-main">
            <div className="step-top">
              <span className="eyebrow">LET’S MAKE SOMETHING GOOD</span>
              <span>
                Step {step + 1} of {recipe.steps.length}
              </span>
            </div>
            <div className="step-progress">
              {recipe.steps.map((_, n) => (
                <button
                  key={n}
                  aria-label={`Go to step ${n + 1}`}
                  className={n <= step ? "done" : ""}
                  onClick={() => {
                    log("step_selected", {
                      recipeId: recipe.id,
                      step: n,
                      source: "touch",
                    });
                    setStep(n);
                  }}
                />
              ))}
            </div>
            <div className="step-content">
              <div className="step-number">
                {String(step + 1).padStart(2, "0")}
              </div>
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
              <div className="timer-start">
                <Clock size={21} />
                <div>
                  <strong>
                    {current.minutes
                      ? `${current.minutes}-minute timer`
                      : "Need a moment?"}
                  </strong>
                  <span>
                    {current.minutes
                      ? "Give it time to come together."
                      : "Set a timer for this step."}
                  </span>
                </div>
                {!current.minutes && (
                  <input
                    aria-label="Timer minutes"
                    type="number"
                    min="1"
                    max="180"
                    value={customMinutes}
                    onChange={(e) =>
                      setCustomMinutes(
                        Math.max(1, Math.min(180, Number(e.target.value) || 1)),
                      )
                    }
                  />
                )}
                <button
                  className="btn secondary"
                  onClick={() => startTimer("touch")}
                >
                  <Play size={16} /> Start timer
                </button>
              </div>
            </div>
            <div className="cook-nav">
              <button
                className="btn secondary"
                disabled={step === 0}
                onClick={() => act("previous", "touch")}
              >
                <ArrowLeft size={18} /> Previous
              </button>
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
            <p className="cook-feedback" role="status">
              {feedback}
            </p>
            {timers.length > 0 && (
              <section className="active-timers" aria-label="Cooking timers">
                {timers.map((t) => (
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
                        {t.done ? "Ready!" : formatTime(t.remaining)}
                      </strong>
                    </span>
                    {!t.done && (
                      <button
                        className="icon-btn"
                        aria-label={t.running ? "Pause timer" : "Resume timer"}
                        onClick={() => toggleTimer(t)}
                      >
                        {t.running ? <Pause size={17} /> : <Play size={17} />}
                      </button>
                    )}
                    <button
                      className="icon-btn"
                      aria-label="Dismiss timer"
                      onClick={() => {
                        setTimers((ts) => ts.filter((x) => x.id !== t.id));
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
            <div className="gesture-guide">
              <div>
                <Hand size={22} />
                <span>
                  Open palm<small>Next step</small>
                </span>
                <kbd>→</kbd>
              </div>
              <div>
                <span className="fist-icon">✊</span>
                <span>
                  Closed fist<small>Previous step</small>
                </span>
                <kbd>←</kbd>
              </div>
              <div>
                <ThumbsUp size={22} />
                <span>
                  Thumbs up<small>Start timer</small>
                </span>
                <kbd>T</kbd>
              </div>
            </div>
            <p className="gesture-note">
              Hold for {(settings.dwell / 1000).toFixed(1)}s, then lower your
              hand before the next gesture.
            </p>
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
                  : "Say “next step”, “go back”, “start timer” or “repeat”."}
              </p>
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
