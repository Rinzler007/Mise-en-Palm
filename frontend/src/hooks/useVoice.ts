import { useEffect, useRef, useState } from "react";
import type { Action } from "../types";
type Recognition = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult:
    | ((e: {
        results: { isFinal: boolean; 0: { transcript: string } }[];
        resultIndex: number;
      }) => void)
    | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type SpeechWindow = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};
// Replace any current utterance with the requested step or timer announcement.
// Unsupported browsers keep the visible instructions and touch controls.
export function speak(text: string) {
  if ("speechSynthesis" in window) {
    speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.95;
    speechSynthesis.speak(utterance);
  }
}
// Listen only after the user enables voice. The browser supplies recognition
// and may process audio remotely. Only final, explicitly supported phrases act.
export function useVoice(
  onAction: (action: Action) => void,
  onError: (error: string) => void,
) {
  const [enabled, setEnabled] = useState(false);
  const [heard, setHeard] = useState("");
  const latest = useRef({ onAction, onError });
  latest.current = { onAction, onError };
  const supported = !!(
    (window as SpeechWindow).SpeechRecognition ||
    (window as SpeechWindow).webkitSpeechRecognition
  );
  useEffect(() => {
    if (!enabled) return;
    const Ctor =
      (window as SpeechWindow).SpeechRecognition ||
      (window as SpeechWindow).webkitSpeechRecognition;
    if (!Ctor) return;
    const recognition = new Ctor();
    let stopped = false;
    let restart: ReturnType<typeof setTimeout>;
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.lang = "en-US";
    recognition.onresult = (e) => {
      for (let n = e.resultIndex; n < e.results.length; n++) {
        if (!e.results[n].isFinal) continue;
        const text = e.results[n][0].transcript.toLowerCase().trim();
        setHeard(text);
        // Ignore results during our own speech to reduce self-triggering. Delayed
        // echoes after playback ends remain a real-device evaluation concern.
        if (window.speechSynthesis?.speaking) continue;
        const action = /^(next( step)?|go forward)$/.test(text)
          ? "next"
          : /^(previous( step)?|go back|back)$/.test(text)
            ? "previous"
            : /^(start( the)? timer|timer)$/.test(text)
              ? "timer"
              : /^(repeat( step)?|read( the)? step)$/.test(text)
                ? "repeat"
                : null;
        if (action) latest.current.onAction(action);
      }
    };
    recognition.onerror = (e) => {
      if (e.error === "no-speech" || e.error === "aborted") return;
      stopped = true;
      setEnabled(false);
      latest.current.onError(
        `Voice input: ${e.error}. Touch and keyboard controls are still available.`,
      );
    };
    recognition.onend = () => {
      if (!stopped)
        restart = setTimeout(() => {
          try {
            recognition.start();
          } catch {
            setEnabled(false);
          }
        }, 250);
    };
    try {
      recognition.start();
    } catch {
      setEnabled(false);
      latest.current.onError("Could not start voice input.");
    }
    return () => {
      stopped = true;
      clearTimeout(restart);
      recognition.onend = null;
      recognition.abort();
    };
  }, [enabled]);
  return { enabled, setEnabled, supported, heard };
}
