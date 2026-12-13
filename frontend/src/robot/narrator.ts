import { useCallback, useEffect, useRef, useState } from "react";

/** Browser speech synthesis, one short sentence per utterance so subtitles stay in step. */
const synth: SpeechSynthesis | undefined =
  typeof window !== "undefined" && "SpeechSynthesisUtterance" in window ? window.speechSynthesis : undefined;

// Soft, warm voices first. The robot never picks a deep or harsh one.
const PREFERRED = [/(aria|jenny|sonia|libby|neerja|emma|ava).*(natural|online)/i, /natural.*english|english.*natural/i, /google uk english female/i, /samantha|karen|moira|tessa|serena|allison|ava|susan/i, /google us english/i, /zira|heera|female/i];

function friendlyVoice(): SpeechSynthesisVoice | undefined {
  const english = synth?.getVoices().filter((v) => v.lang.toLowerCase().startsWith("en")) ?? [];
  for (const name of PREFERRED) { const found = english.find((v) => name.test(v.name)); if (found) return found; }
  return english[0];
}

/** How long a caption stays up when nothing is being spoken. */
const readingTime = (line: string) => Math.max(1800, line.length * 60);

export type VoiceStatus = "ok" | "blocked" | "unavailable";
interface Narration { id: number; lines: string[]; at: number }

export function useNarrator(initial: string[] | null, muted: boolean) {
  const [narration, setNarration] = useState<Narration | null>(initial ? { id: 0, lines: initial, at: 0 } : null);
  const [status, setStatus] = useState<VoiceStatus>(synth ? "ok" : "unavailable");
  const ids = useRef(0);
  const refused = useRef(-1); // narration the browser would not play

  const id = narration?.id;
  const line = narration?.lines[narration.at];

  useEffect(() => {
    if (line === undefined) return;
    let live = true;
    const timers: number[] = [];
    const later = (fn: () => void, ms: number) => timers.push(window.setTimeout(() => live && fn(), ms));
    let finished = false;
    const next = () => {
      if (finished) return;
      finished = true;
      setNarration((n) => (n && n.id === id ? { ...n, at: n.at + 1 } : n));
    };
    const silently = () => later(next, readingTime(line));
    const refuse = () => { refused.current = id!; setStatus("blocked"); synth?.cancel(); silently(); };

    if (!synth || muted || refused.current === id) { silently(); }
    else {
      let gaveUp = false;
      const u = new SpeechSynthesisUtterance(line);
      const voice = friendlyVoice();
      if (voice) { u.voice = voice; u.lang = voice.lang; }
      u.rate = 0.93; u.pitch = 1.04; u.volume = 0.85; // slower and gentler, no squeaky pitch
      let started = false;
      u.onstart = () => { started = true; if (live) setStatus("ok"); };
      u.onend = () => { if (live && !gaveUp) next(); };
      u.onerror = (e) => {
        if (!live || gaveUp || e.error === "canceled" || e.error === "interrupted") return;
        gaveUp = true;
        if (e.error === "not-allowed") refuse();
        else { setStatus("unavailable"); silently(); }
      };
      // The short delay avoids a browser quirk where speak() straight after cancel() is dropped.
      later(() => {
        synth.cancel();
        synth.speak(u);
        // Some browsers stay silent instead of reporting that autoplay was blocked.
        later(() => { if (!started && !gaveUp) { gaveUp = true; refuse(); } }, 3000);
        later(() => { if (!gaveUp) next(); }, readingTime(line) * 2 + 6000); // in case "end" never fires
      }, 80);
    }
    return () => { live = false; timers.forEach(clearTimeout); synth?.cancel(); };
  }, [id, line, muted]);

  useEffect(() => {
    const stop = () => synth?.cancel();
    addEventListener("pagehide", stop);
    return () => removeEventListener("pagehide", stop);
  }, []);

  /** Replaces whatever is being said, so two narrations never overlap. */
  const say = useCallback((lines: string[]) => {
    setStatus((s) => (s === "blocked" ? "ok" : s));
    setNarration({ id: ++ids.current, lines, at: 0 });
  }, []);
  /** Adds to the current narration without cutting its sentence off. */
  const add = useCallback((lines: string[]) => {
    setNarration((n) => (n ? { ...n, lines: [...n.lines, ...lines] } : { id: ++ids.current, lines, at: 0 }));
  }, []);
  const stop = useCallback(() => setNarration(null), []);

  return { narration, talking: line !== undefined, status, say, add, stop };
}
