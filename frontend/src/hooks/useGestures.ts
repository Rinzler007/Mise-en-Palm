import { useEffect, useRef, useState } from "react";
import type { Action, Settings } from "../types";
import { asset, GestureGate } from "../lib";
import { ContinuousScroll } from "../scrollGesture";
import type { GestureName } from "../lib";
const actions: Record<GestureName, Action> = {
  Open_Palm: "next",
  Closed_Fist: "previous",
  Thumb_Up: "timer",
};
const labels = {
  Open_Palm: "Open palm",
  Closed_Fist: "Closed fist",
  Thumb_Up: "Thumbs up",
};
// Start the requested camera and return its preview/status to the cooking view.
// onAction receives the command, hold duration in ms and model confidence score.
// Errors stop the camera and leave the cooking view's touch controls available.
export function useGestures(
  enabled: boolean,
  settings: Settings,
  onAction: (a: Action, latency: number, confidence: number) => void,
  onError: (message: string) => void,
  continuousScrolling = false,
) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const latest = useRef({ settings, onAction, onError, continuousScrolling });
  latest.current = { settings, onAction, onError, continuousScrolling };
  const [status, setStatus] = useState("Camera off");
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    if (!enabled) {
      setStatus("Camera off");
      setProgress(0);
      return;
    }
    let disposed = false;
    let stream: MediaStream | undefined;
    let recognizer:
      import("@mediapipe/tasks-vision").GestureRecognizer | undefined;
    let raf = 0;
    let gate = new GestureGate();
    const scroll = new ContinuousScroll();
    let lastMode = latest.current.continuousScrolling;
    async function start() {
      try {
        setStatus("Starting camera…");
        if (!navigator.mediaDevices?.getUserMedia)
          throw new Error(
            "Camera access needs localhost or a secure HTTPS connection.",
          );
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: "user",
            width: { ideal: 640 },
            height: { ideal: 480 },
          },
          audio: false,
        });
        if (disposed) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();
        const { FilesetResolver, GestureRecognizer } =
          await import("@mediapipe/tasks-vision");
        // Both runtime and model are bundled locally. No frame is uploaded here.
        const vision = await FilesetResolver.forVisionTasks(asset("mediapipe"));
        recognizer = await GestureRecognizer.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: asset("models/gesture_recognizer.task"),
            delegate: "CPU",
          },
          runningMode: "VIDEO",
          numHands: 1,
          cannedGesturesClassifierOptions: {
            categoryAllowlist: ["Open_Palm", "Closed_Fist", "Thumb_Up"],
          },
        });
        if (disposed) {
          recognizer.close();
          return;
        }
        // Inference runs synchronously on the main thread. Reuse no decoded frame
        // and space evaluations by at least 85 ms. This is a manual scheduling
        // choice; actual responsiveness still needs a physical-device test.
        let lastFrame = -1;
        let lastRun = 0;
        function tick(now: number) {
          if (disposed || !recognizer) return;
          try {
            if (
              lastMode !== latest.current.continuousScrolling ||
              document.visibilityState !== "visible"
            ) {
              scroll.reset();
              gate = new GestureGate();
              lastMode = latest.current.continuousScrolling;
            }
            if (document.visibilityState !== "visible") {
              raf = requestAnimationFrame(tick);
              return;
            }
            if (
              video &&
              video.readyState >= 2 &&
              video.currentTime !== lastFrame &&
              now - lastRun >= 85
            ) {
              lastFrame = video.currentTime;
              lastRun = now;
              const result = recognizer.recognizeForVideo(video, now);
              const top = result.gestures[0]?.[0];
              // Pass a pose to the timing gate only when its model score reaches
              // the selected threshold. A score is not an accuracy percentage.
              const name =
                top &&
                top.score >= latest.current.settings.confidence &&
                top.categoryName in actions
                  ? (top.categoryName as GestureName)
                  : null;
              if (latest.current.continuousScrolling) {
                const started = scroll.sample(
                  name,
                  now,
                  latest.current.settings.dwell,
                );
                if (started)
                  latest.current.onAction(
                    name === "Open_Palm" ? "next" : "previous",
                    scroll.holdMilliseconds,
                    top.score,
                  );
              } else scroll.reset();
              const outcome = gate.update(
                latest.current.continuousScrolling && name !== "Thumb_Up"
                  ? null
                  : name,
                now,
                latest.current.settings.dwell,
                latest.current.settings.cooldown,
              );
              const isScrollPose =
                latest.current.continuousScrolling &&
                (name === "Open_Palm" || name === "Closed_Fist");
              setProgress(isScrollPose ? scroll.progress : outcome.progress);
              setStatus(
                isScrollPose
                  ? scroll.direction
                    ? `Scrolling ${scroll.direction > 0 ? "down" : "up"} · lower hand to stop`
                    : `Hold to scroll ${name === "Open_Palm" ? "down" : "up"}…`
                  : gate.locked
                    ? "Lower your hand to reset"
                    : name
                      ? `Hold ${labels[name].toLowerCase()}…`
                      : "Ready · show a gesture",
              );
              if (outcome.fired)
                latest.current.onAction(
                  actions[outcome.fired],
                  outcome.latency,
                  top.score,
                );
            }
            if (latest.current.continuousScrolling) {
              const wasScrolling = scroll.direction !== 0;
              const distance = scroll.delta(now);
              if (wasScrolling && !scroll.direction) {
                setStatus("Scrolling stopped · show a gesture");
                setProgress(0);
              }
              if (distance)
                window.scrollBy({ top: distance, behavior: "instant" });
            }
            raf = requestAnimationFrame(tick);
          } catch (error) {
            fail(error);
          }
        }
        raf = requestAnimationFrame(tick);
      } catch (error) {
        fail(error);
      }
    }
    function fail(error: unknown) {
      scroll.reset();
      stream?.getTracks().forEach((t) => t.stop());
      setStatus("Camera unavailable");
      latest.current.onError(
        error instanceof Error ? error.message : "Could not start the camera.",
      );
    }
    void start();
    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
      recognizer?.close();
    };
  }, [enabled]);
  return { videoRef, status, progress };
}
