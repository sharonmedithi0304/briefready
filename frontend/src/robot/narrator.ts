import { useCallback, useEffect, useRef, useState } from "react";

/** Browser speech synthesis, one short sentence per utterance so subtitles stay in step. */
const synth: SpeechSynthesis | undefined =
  typeof window !== "undefined" && "SpeechSynthesisUtterance" in window ? window.speechSynthesis : undefined;

const PREFERRED = [/(aria|jenny|neerja).*natural/i, /natural.*english|english.*natural/i, /google uk english female/i, /samantha/i, /google us english/i, /zira|heera|female/i];

const MALE = /\b(david|mark|james|george|guy|ryan|ravi|prabhat|thomas|daniel|alex|fred|bruce|tom|rishi|male)\b/i;
const NAME_KEY = "br-voice-name";
export const chosenVoice = () => { try { return localStorage.getItem(NAME_KEY) ?? ""; } catch { return ""; } };
export const chooseVoice = (name: string) => { try { localStorage.setItem(NAME_KEY, name); } catch { /* storage unavailable */ } };

const english = () => synth?.getVoices().filter((v) => v.lang.toLowerCase().startsWith("en")) ?? [];

/** The voice picked in the Voice box, otherwise the usual friendly one. */
function friendlyVoice(picked: string): SpeechSynthesisVoice | undefined {
  const all = english();
  const chosen = picked && all.find((v) => v.name === picked);
  if (chosen) return chosen;
  for (const name of PREFERRED) { const found = all.find((v) => name.test(v.name)); if (found) return found; }
  return all[0];
}

/** English voices installed on this device, female first. Browsers load them late, so this updates itself. */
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

export function useNarrator(initial: string[], muted: boolean, paused = false, voiceName = "") {
  const [narration, setNarration] = useState<Narration | null>(() => (initial.length ? { id: 0, lines: initial, at: 0 } : null));
  const [status, setStatus] = useState<VoiceStatus>(synth ? "ok" : "unavailable");
  const ids = useRef(0);
  const refused = useRef(-1); // narration the browser would not play
  // Tracks where playback stopped mid-sentence so Pause -> Play resumes from that word.
  const offsetRef = useRef<{ id: number; at: number; charIndex: number }>({ id: -1, at: -1, charIndex: 0 });

  const id = narration?.id;
  const at = narration?.at;
  const line = narration?.lines[narration.at];

  useEffect(() => {
    if (line === undefined || id === undefined || at === undefined || paused) return; // paused: keep saved offset & wait
    if (offsetRef.current.id !== id || offsetRef.current.at !== at) {
      offsetRef.current = { id, at, charIndex: 0 };
    }
    const startOffset = Math.max(0, Math.min(offsetRef.current.charIndex, line.length));
    const remaining = line.slice(startOffset);

    let live = true;
    const timers: number[] = [];
    const later = (fn: () => void, ms: number) => timers.push(window.setTimeout(() => live && fn(), ms));
    let finished = false;
    const next = () => {
      if (finished) return;
      finished = true;
      offsetRef.current = { id, at: at + 1, charIndex: 0 };
      setNarration((n) => (n && n.id === id ? { ...n, at: n.at + 1 } : n));
    };

    if (!remaining.trim()) {
      later(next, 20);
      return () => { live = false; timers.forEach(clearTimeout); };
    }

    let started = false;
    let sawBoundary = false;
    let startTime = 0;

    const silently = () => {
      startTime = performance.now();
      started = true;
      later(next, readingTime(remaining));
    };
    const refuse = () => { refused.current = id; setStatus("blocked"); synth?.cancel(); silently(); };

    if (!synth || muted || refused.current === id) { silently(); }
    else {
      let gaveUp = false;
      const u = new SpeechSynthesisUtterance(remaining);
      const voice = friendlyVoice(voiceName);
      if (voice) { u.voice = voice; u.lang = voice.lang; }
      u.rate = 1.03; u.pitch = 1.18;
      u.onstart = () => { started = true; startTime = performance.now(); if (live) setStatus("ok"); };
      u.onboundary = (e) => {
        if (!live || typeof e.charIndex !== "number") return;
        sawBoundary = true;
        offsetRef.current = { id, at, charIndex: Math.min(line.length, startOffset + e.charIndex) };
      };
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
        later(() => { if (!gaveUp) next(); }, readingTime(remaining) * 2 + 6000); // in case "end" never fires
      }, 80);
    }
    return () => {
      live = false;
      // Fallback progress estimate when a browser voice does not emit word boundary events.
      if (!finished && started && !sawBoundary && startTime > 0) {
        const elapsed = performance.now() - startTime;
        const estDelta = Math.floor((elapsed / readingTime(remaining)) * remaining.length);
        let estPos = Math.min(line.length, startOffset + Math.max(0, estDelta));
        while (estPos > startOffset && estPos < line.length && line[estPos - 1] !== " ") {
          estPos--;
        }
        offsetRef.current = { id, at, charIndex: estPos };
      }
      timers.forEach(clearTimeout);
      synth?.cancel();
    };
  }, [id, at, line, muted, paused, voiceName]);

  useEffect(() => {
    const stop = () => synth?.cancel();
    addEventListener("pagehide", stop);
    return () => removeEventListener("pagehide", stop);
  }, []);

  /** Replaces whatever is being said, so two narrations never overlap. */
  const say = useCallback((lines: string[]) => {
    const nextId = ++ids.current;
    offsetRef.current = { id: nextId, at: 0, charIndex: 0 };
    setStatus((s) => (s === "blocked" ? "ok" : s));
    setNarration({ id: nextId, lines, at: 0 });
  }, []);
  /** Adds to the current narration without cutting its sentence off. */
  const add = useCallback((lines: string[]) => {
    setNarration((n) => {
      if (n) return { ...n, lines: [...n.lines, ...lines] };
      const nextId = ++ids.current;
      offsetRef.current = { id: nextId, at: 0, charIndex: 0 };
      return { id: nextId, lines, at: 0 };
    });
  }, []);
  const stop = useCallback(() => {
    offsetRef.current = { id: -1, at: -1, charIndex: 0 };
    setNarration(null);
  }, []);

  return { narration, talking: line !== undefined, status, say, add, stop };
}
