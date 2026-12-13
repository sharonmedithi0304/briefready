import { useEffect, useRef, useState } from "react";

type Rec = { continuous: boolean; interimResults: boolean; lang: string; start: () => void; stop: () => void; onresult: ((e: any) => void) | null; onerror: ((e: any) => void) | null; onend: (() => void) | null };
const Ctor: (new () => Rec) | undefined = typeof window !== "undefined" ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition : undefined;

/** Dictate a client message into the textbox. Never submits; the person reviews and edits the words first. */
export default function Mic({ value, onChange, max = 5000 }: { value: string; onChange: (t: string) => void; max?: number }) {
  const [on, setOn] = useState(false), [note, setNote] = useState("");
  const rec = useRef<Rec | null>(null), base = useRef(""), latest = useRef(value);
  latest.current = value;
  useEffect(() => () => { try { rec.current?.stop(); } catch { /* already stopped */ } }, []);
  // Lets the robot stay silent, so its voice is not typed into the request.
  useEffect(() => { dispatchEvent(new CustomEvent("br-mic", { detail: on })); }, [on]);
  if (!Ctor) return null;

  const toggle = () => {
    if (on) { try { rec.current?.stop(); } catch { /* noop */ } return; }
    setNote("");
    try {
      const r = new Ctor(); r.continuous = true; r.interimResults = true; r.lang = "en-IN";
      base.current = latest.current.trim();
      r.onresult = (e: any) => {
        const append = (acc: string, chunk: string) => {
          const clean = chunk.trim();
          if (!clean) return acc;
          return acc ? `${acc} ${clean}` : clean;
        };
        let fin = "", tmp = "";
        for (let i = 0; i < e.results.length; i++) {
          const t = String(e.results[i][0].transcript || "");
          if (e.results[i].isFinal) fin = append(fin, t);
          else tmp = append(tmp, t);
        }
        const merged = [base.current, fin, tmp].filter(Boolean).join(" ")
          .replace(/(\d)(thousand|hundred|lakhs?|crores?|million|pages?|screens?)/gi, "$1 $2")
          .replace(/\s{2,}/g, " ")
          .trim();
        onChange(merged.slice(0, max));
      };
      r.onerror = (e: any) => { setNote(e.error === "not-allowed" || e.error === "service-not-allowed" ? "Mic blocked. Paste the request or pick a sample." : e.error === "no-speech" ? "Didn't catch that. Try again." : "Voice input isn't available here."); };
      r.onend = () => setOn(false);
      rec.current = r; r.start(); setOn(true);
    } catch { setNote("Voice input isn't available here."); setOn(false); }
  };

  return (
    <>
      <button type="button" className={`mic ${on ? "live" : ""}`} onClick={toggle} aria-pressed={on} aria-label={on ? "Stop dictation" : "Speak the client message"} title={on ? "Stop" : "Speak the client message"}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
      </button>
      {(on || note) && <span className="mic-note" role="status">{on ? "Listening… speak the client message, then press the mic again. Uses your browser's speech service." : note}</span>}
    </>
  );
}
