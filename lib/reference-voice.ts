// Browser speech synthesis model voice. Clearly labelled in the UI as a
// synthesised model voice, never a human recording or the visitor's score.

export function canSpeak(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined";
}

let currentUtterance: SpeechSynthesisUtterance | null = null;

export function stopSpeaking(): void {
  if (!canSpeak()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
  currentUtterance = null;
}

export function speakModel(text: string, onState?: (speaking: boolean) => void): Promise<boolean> {
  if (!canSpeak()) {
    onState?.(false);
    return Promise.resolve(false);
  }
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-US";
    u.rate = 0.86;
    u.pitch = 1;
    currentUtterance = u;
    onState?.(true);
    return new Promise<boolean>((resolve) => {
      let done = false;
      const finish = (ok: boolean) => {
        if (done) return;
        done = true;
        if (currentUtterance === u) {
          currentUtterance = null;
          onState?.(false);
        }
        resolve(ok);
      };
      u.onend = () => finish(true);
      u.onerror = () => finish(false);
      // Safety timeout so the control never sticks in a speaking state.
      window.setTimeout(() => finish(false), 12000);
      window.speechSynthesis.speak(u);
    });
  } catch {
    onState?.(false);
    return Promise.resolve(false);
  }
}

/** Speak and record its spoken duration (ms) for honest timing readouts. */
export async function speakAndMeasure(text: string, onState?: (speaking: boolean) => void): Promise<number> {
  const start = performance.now();
  await speakModel(text, onState);
  return Math.round(performance.now() - start);
}
