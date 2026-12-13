import { useCallback, useEffect, useRef, useState } from "react";

/** Browser speech synthesis, one short sentence per utterance so subtitles stay in step. */
const synth: SpeechSynthesis | undefined =
  typeof window !== "undefined" && "SpeechSynthesisUtterance" in window ? window.speechSynthesis : undefined;

// A sweet, soft girl's voice first. Male-sounding voices are never picked by default.
const PREFERRED = [
  /(aria|jenny|sonia|libby|maisie|neerja|ana|emma|ava|michelle|natasha|clara).*(natural|online)/i,
  /natural.*english|english.*natural/i,
  /google uk english female/i,
  /samantha|ava|allison|susan|karen|moira|tessa|serena|fiona|victoria|kathy/i,
  /google us english/i,
  /zira|heera|hazel|female/i,
];
const MALE = /\b(david|mark|james|george|guy|ryan|ravi|prabhat|thomas|daniel|alex|fred|bruce|tom|rishi|male)\b/i;
const NAME_KEY = "br-voice-name";
export const chosenVoice = () => { try { return localStorage.getItem(NAME_KEY) ?? ""; } catch { return ""; } };
export const chooseVoice = (name: string) => { try { localStorage.setItem(NAME_KEY, name); } catch { /* storage unavailable */ } };

const english = () => synth?.getVoices().filter((v) => v.lang.toLowerCase().startsWith("en")) ?? [];
function friendlyVoice(name: string): SpeechSynthesisVoice | undefined {
  const all = english();
  const picked = name && all.find((v) => v.name === name);
  if (picked) return picked;
  for (const re of PREFERRED) { const found = all.find((v) => re.test(v.name) && !MALE.test(v.name)); if (found) return found; }
  return all.find((v) => !MALE.test(v.name)) ?? all[0];
}

/** English voices installed on this device, best first. Browsers load them late, so this updates itself. */
export function useVoices() {
  const [list, setList] = useState<SpeechSynthesisVoice[]>(english);
  useEffect(() => {
    if (!synth) return;
    const update = () => setList(english());
    update();
    synth.addEventListener?.("voiceschanged", update);
    return () => synth.removeEventListener?.("voiceschanged", update);
  }, []);
  return [...list].sort((a, b) => Number(MALE.test(a.name)) - Number(MALE.test(b.name)));
}

/** Stops speaking at once. Used by Pause; Mute is a separate thing and never calls this. */
export const silence = () => synth?.cancel();

/** How long a caption stays up when nothing is being spoken. */
const readingTime = (line: string) => Math.max(1800, line.length * 60);

export type VoiceStatus = "ok" | "blocked" | "unavailable";
interface Narration { id: number; lines: string[]; at: number }

export function useNarrator(initial: string[] | null, muted: boolean, paused = false, voiceName = "") {
  const [narration, setNarration] = useState<Narration | null>(initial ? { id: 0, lines: initial, at: 0 } : null);
  const [status, setStatus] = useState<VoiceStatus>(synth ? "ok" : "unavailable");
  const ids = useRef(0);
  const refused = useRef(-1); // narration the browser would not play

  const id = narration?.id;
  const line = narration?.lines[narration.at];

  useEffect(() => {
    if (line === undefined || paused) return; // paused: nothing is spoken and no timer runs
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
      const voice = friendlyVoice(voiceName);
      if (voice) { u.voice = voice; u.lang = voice.lang; }
      u.rate = 0.95; u.pitch = 1.12; u.volume = 0.9; // soft and light, never rushed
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
  }, [id, line, muted, paused, voiceName]);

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
