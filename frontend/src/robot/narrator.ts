import { useCallback, useEffect, useRef, useState } from "react";

/** Browser speech synthesis, one short sentence per utterance so subtitles stay in step. */
const synth: SpeechSynthesis | undefined =
  typeof window !== "undefined" && "SpeechSynthesisUtterance" in window ? window.speechSynthesis : undefined;

// Softest first. The "Natural" ones ship with Microsoft Edge.
const PREFERRED = [/(ava|emma|aria|jenny|sonia|libby|neerja).*natural/i, /natural.*english|english.*natural/i, /samantha|karen|moira/i, /google us english/i, /google uk english female/i, /zira|heera|female/i];

const englishVoices = () => synth?.getVoices().filter((v) => v.lang.toLowerCase().startsWith("en")) ?? [];
export const chosenVoice = () => { try { return localStorage.getItem("br-voice-name") ?? ""; } catch { return ""; } };
export const chooseVoice = (name: string) => { try { localStorage.setItem("br-voice-name", name); } catch { /* storage unavailable */ } };

/** The device's English voices. Browsers often deliver the list a moment after the page loads. */
export function useVoices() {
  const [voices, setVoices] = useState(englishVoices);
  useEffect(() => {
    const load = () => setVoices(englishVoices());
    load();
    synth?.addEventListener?.("voiceschanged", load);
    return () => synth?.removeEventListener?.("voiceschanged", load);
  }, []);
  return voices;
}

function friendlyVoice(): SpeechSynthesisVoice | undefined {
  const english = englishVoices();
  const chosen = english.find((v) => v.name === chosenVoice());
  if (chosen) return chosen;
  for (const name of PREFERRED) { const found = english.find((v) => name.test(v.name)); if (found) return found; }
  return english[0];
}

/** Some browser voices stop part-way through a long utterance, so long lines are spoken in short pieces. */
function pieces(line: string, max = 110): string[] {
  const out: string[] = [];
  let rest = line;
  while (rest.length > max) {
    const head = rest.slice(0, max);
    const comma = Math.max(...[". ", "? ", "! ", ", ", ": ", "; "].map((m) => head.lastIndexOf(m)));
    const at = comma > 30 ? comma + 1 : head.lastIndexOf(" ") > 0 ? head.lastIndexOf(" ") : max;
    out.push(rest.slice(0, at).trim());
    rest = rest.slice(at).trim();
  }
  return rest ? [...out, rest] : out;
}

/** Utterances in flight. Holding them stops the browser discarding one before it finishes. */
const speaking: SpeechSynthesisUtterance[] = [];

/** How long a caption stays up when nothing is being spoken. */
const readingTime = (line: string) => Math.max(1800, line.length * 60);

export type VoiceStatus = "ok" | "blocked" | "unavailable";
interface Narration { id: number; lines: string[]; at: number }

export function useNarrator(initial: string[], muted: boolean) {
  const [narration, setNarration] = useState<Narration | null>({ id: 0, lines: initial, at: 0 });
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
      let gaveUp = false, started = false;
      const voice = friendlyVoice();
      const parts = pieces(line);
      speaking.length = 0;
      parts.forEach((part, i) => {
        const u = new SpeechSynthesisUtterance(part);
        if (voice) { u.voice = voice; u.lang = voice.lang; }
        // Close to the voice's natural pitch: pushing it up is what made it sound harsh.
        u.rate = 0.9; u.pitch = 1; u.volume = 0.7;
        u.onstart = () => { started = true; if (live) setStatus("ok"); };
        u.onend = () => { if (live && !gaveUp && i === parts.length - 1) next(); };
        u.onerror = (e) => {
          if (!live || gaveUp || e.error === "canceled" || e.error === "interrupted") return;
          gaveUp = true;
          if (e.error === "not-allowed") refuse();
          else { setStatus("unavailable"); silently(); }
        };
        speaking.push(u);
      });
      // The short delay avoids a browser quirk where speak() straight after cancel() is dropped.
      later(() => {
        synth.cancel();
        speaking.forEach((u) => synth.speak(u));
        // Some browsers stay silent instead of reporting that autoplay was blocked.
        later(() => { if (!started && !gaveUp) { gaveUp = true; refuse(); } }, 3000);
        later(() => { if (!gaveUp) next(); }, readingTime(line) * 2 + 6000); // in case "end" never fires
      }, 80);
      // A synthesiser that has quietly paused itself is nudged awake.
      const awake = window.setInterval(() => synth.resume?.(), 4000);
      timers.push(awake);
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
