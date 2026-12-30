"use client";

import { useCallback, useMemo, useRef, useState } from "react";

import {
  decodeAudioFile,
  analyseClip,
  encodeWav,
  synthesiseModelWav,
  CORRUPT_AUDIO_MESSAGE,
  type DecodedClip,
} from "@/lib/audio-analysis";
import { analyseWordNotes } from "@/lib/practice-items";
import {
  downloadTextFile,
  useVoiceRecorder,
  ProgressBar,
} from "@/components/native/tools/shared";
import { track } from "@/lib/shipsite-events";

// The custom-take-checker engine, mounted on /pronunciation-checker/.
// Contract hooks: #sentence, #audioFile, [data-tool-output] with data-state,
// [data-export-notes]. Everything decodes and measures on the visitor's own
// device; nothing uploads.

export type CheckerStrings = {
  checkerInputLabel: string;
  checkerInputPlaceholder: string;
  checkerNextStepReady: string;
  checkerNextStepMissing: string;
  uploadLabel: string;
  chooseAudioFile: string;
  dropAudioHint: string;
  fileLimitsHint: string;
  replaceAudioLabel: string;
  selectedFileLabel: string;
  clearTargetNote: string;
  record: string;
  stopRecording: string;
  errorMicDenied: string;
  errorMicFailed: string;
  errorNoTarget: string;
  errorNoAudio: string;
  errorTooShort: string;
  errorTooLong: string;
  errorSilence: string;
  errorNoise: string;
  errorCorrupt: string;
  checkingAudio: string;
  progressDecode: string;
  progressPitch: string;
  resultModelHeading: string;
  resultYourHeading: string;
  resultIpaLabel: string;
  resultDurationLabel: string;
  resultDurationUnit: string;
  resultMatchLabel: string;
  selfCheckLabel: string;
  exportNotesButton: string;
  exportNotesHint: string;
  feedbackInviteLead: string;
  feedbackInviteLink: string;
  exportNotesFilename: string;
  perWordNotesLabel: string;
  stressedSentenceLabel: string;
  weakWordsLabel: string;
  trySample: string;
  clearInput: string;
  playTakeLabel: string;
  pauseTakeLabel: string;
  headerOnlyNote: string;
  downloadAudioLabel: string;
  compareYourTake: string;
  micIdleHint: string;
  undoLast: string;
  undoSampleLabel: string;
};

const MAX_CHARS = 200;

function envelopePath(clip: DecodedClip, width: number, height: number): string {
  const data = clip.samples;
  const step = Math.max(1, Math.floor(data.length / (width * 2)));
  const bars: number[] = [];
  for (let i = 0; i < data.length; i += step) {
    let peak = 0;
    for (let j = i; j < Math.min(i + step, data.length); j++) {
      const v = Math.abs(data[j]);
      if (v > peak) peak = v;
    }
    bars.push(peak);
  }
  const max = Math.max(...bars, 0.05);
  const bw = width / bars.length;
  let d = "";
  bars.forEach((b, i) => {
    const h = Math.max(1, (b / max) * height);
    d += `M${(i * bw).toFixed(1)},${(height - h).toFixed(1)}V${height}`;
  });
  return d;
}

function Waveform({
  clip,
  caption,
  label,
}: {
  clip: DecodedClip | null;
  caption: string;
  label: string;
}) {
  return (
    <figure className="pc-wave">
      <figcaption>{caption}</figcaption>
      <svg
        role="img"
        aria-label={label}
        viewBox="0 0 600 72"
        className="pc-wave-svg"
        preserveAspectRatio="none"
      >
        {clip ? (
          <path d={envelopePath(clip, 600, 72)} className="pc-wave-path" />
        ) : null}
      </svg>
    </figure>
  );
}

function reasonMessage(outcome: { ok: false; reason: string; message: string }, t: CheckerStrings) {
  switch (outcome.reason) {
    case "too-short":
      return t.errorTooShort;
    case "too-long":
      return t.errorTooLong;
    case "silence":
      return t.errorSilence;
    case "noise":
      return t.errorNoise;
    case "corrupt":
      return t.errorCorrupt;
    default:
      return outcome.message;
  }
}
export default function PronunciationChecker({ t }: { t: CheckerStrings }) {
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [clip, setClip] = useState<DecodedClip | null>(null);
  const [outcome, setOutcome] = useState<
    | { ok: true; analysis: Record<string, unknown>; headerOnly?: boolean; words: ReturnType<typeof analyseWordNotes> }
    | { ok: false; reason: string; message: string }
    | null
  >(null);
  const [stage, setStage] = useState<null | string>(null);
  const [selfCheck, setSelfCheck] = useState(false);
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const outputRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const textOk = text.trim().length > 0 && text.trim().length <= MAX_CHARS;
  const ready = textOk && !!clip;

  const handleError = useCallback(
    (message: string) => {
      setStage(null);
      setOutcome({ ok: false, reason: "corrupt", message });
      requestAnimationFrame(() => outputRef.current?.scrollIntoView({ block: "nearest" }));
    },
    []
  );

  const { recording, start: startRecording, stop: stopRecording } = useVoiceRecorder(
    useCallback(
      async (file: File) => {
        setFileName(file.name || "recording.wav");
        await loadFile(file);
      },
      // eslint-disable-next-line react-hooks/exhaustive-deps
      []
    ),
    handleError
  );

  const loadFile = useCallback(async (file: File) => {
    setOutcome(null);
    setStage(t.progressDecode);
    try {
      const decoded = await decodeAudioFile(file);
      setClip(decoded);
      if (audioRef.current) URL.revokeObjectURL(audioRef.current.src);
      const url = URL.createObjectURL(file);
      audioRef.current = new Audio(url);
      setStage(null);
    } catch (error) {
      setClip(null);
      setStage(null);
      const message = error instanceof Error && error.message === CORRUPT_AUDIO_MESSAGE
        ? t.errorCorrupt
        : t.errorCorrupt;
      setOutcome({ ok: false, reason: "corrupt", message });
    }
  }, [t]);

  const runCheck = useCallback(() => {
    if (!ready) {
      setOutcome({
        ok: false,
        reason: textOk ? "corrupt" : "silence",
        message: clip ? t.errorNoTarget : t.errorNoAudio,
      });
      return;
    }
    setStage(t.checkingAudio);
    try {
      const result = analyseClip(clip as DecodedClip, text.trim());
      if (!result.ok) {
        setOutcome({ ok: false, reason: result.reason, message: reasonMessage(result, t) });
      } else {
        setOutcome({ ...result, words: analyseWordNotes(text.trim()) });
        setSelfCheck(false);
        track("used_tool", { tool: "pronunciation-checker" });
      }
      setStage(null);
      requestAnimationFrame(() => outputRef.current?.scrollIntoView({ block: "nearest" }));
    } catch {
      setOutcome({ ok: false, reason: "corrupt", message: t.errorCorrupt });
      setStage(null);
    }
  }, [clip, text, ready, textOk, t]);

  const onPickFile = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (file) void loadFile(file);
    },
    [loadFile]
  );

  const playTake = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause();
      setPlaying(false);
    } else {
      audio.currentTime = 0;
      void audio.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
      audio.onended = () => setPlaying(false);
    }
  }, [playing]);

  const trySample = useCallback(async () => {
    const sentence = "Could you send me the agenda?";
    setText(sentence);
    setStage(t.progressDecode);
    try {
      const { blob } = synthesiseModelWav(sentence, 1.1);
      const file = new File([blob], "sample-take.wav", { type: "audio/wav" });
      await loadFile(file);
      runCheckRef.current();
    } catch {
      handleError(t.errorCorrupt);
    }
  }, [t, loadFile, handleError]);

  const runCheckRef = useRef(runCheck);
  runCheckRef.current = runCheck;

  const clearTake = useCallback(() => {
    setClip(null);
    setFileName(null);
    setOutcome(null);
    if (audioRef.current) URL.revokeObjectURL(audioRef.current.src);
    audioRef.current = null;
    if (inputRef.current) inputRef.current.value = "";
  }, []);

  const exportNotes = useCallback(() => {
    if (!outcome || !outcome.ok) return;
    const lines: string[] = [
      "# Pronunciation check notes",
      "",
      `Sentence: ${text.trim()}`,
      `Self-check: ${selfCheck ? "checked" : "not checked"}`,
      "",
    ];
    for (const word of outcome.words) {
      lines.push(`- ${word.word}: ${word.ipa}${word.stressed ? " (stressed)" : ""}`);
    }
    downloadTextFile(t.exportNotesFilename, lines.join("\n"), "text/markdown");
  }, [outcome, text, selfCheck, t]);

  const analysis = outcome && outcome.ok ? outcome.analysis : null;
  const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;

  return (
    <section
      className="pc-bench"
      data-capability="pronunciation-check"
      data-operation="custom-take-checker"
      data-state={stage ? "working" : outcome ? (outcome.ok ? "success" : "error") : ready ? "ready" : "empty"}
    >
      <div className="pc-field">
        <label htmlFor="sentence">{t.checkerInputLabel}</label>
        <textarea
          id="sentence"
          className="pc-input"
          rows={2}
          maxLength={MAX_CHARS}
          placeholder={t.checkerInputPlaceholder}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setOutcome(null);
          }}
        />
        <p className="pc-hint">
          {text.trim().length}/{MAX_CHARS}
          {wordCount > 20 ? ` · ${t.clearTargetNote}` : ""}
        </p>
      </div>

      <div className="pc-upload">
        <label htmlFor="audioFile">{t.uploadLabel}</label>
        <input
          ref={inputRef}
          id="audioFile"
          type="file"
          accept="audio/wav,audio/mpeg,.wav,.mp3"
          className="pc-file-input"
          onChange={onPickFile}
        />
        <p className="pc-hint">{fileName ? `${t.selectedFileLabel}: ${fileName}` : t.dropAudioHint}</p>
        <p className="pc-hint pc-hint-quiet">{t.fileLimitsHint}</p>
        {fileName ? (
          <button type="button" className="ss-secondary pc-mini-btn" onClick={clearTake}>
            {t.clearInput}
          </button>
        ) : null}
      </div>

      <div className="pc-action-row">
        <button
          type="button"
          className="ss-primary pc-primary-btn"
          aria-disabled={!ready}
          onClick={runCheck}
        >
          {ready ? t.checkerNextStepReady : t.checkerNextStepMissing}
        </button>
        <button type="button" className="ss-secondary pc-mini-btn" onClick={recording ? stopRecording : startRecording}>
          {recording ? t.stopRecording : t.record}
        </button>
        <button type="button" className="ss-secondary pc-mini-btn" onClick={trySample}>
          {t.trySample}
        </button>
      </div>

      {recording ? <p className="pc-hint" role="status">{t.micIdleHint}</p> : null}
      {stage ? (
        <div className="pc-progress" role="status">
          <ProgressBar value={stage === t.checkingAudio ? 60 : 30} label={stage} />
        </div>
      ) : null}

      <div
        className="pc-reveal"
        data-tool-output
        data-state={outcome ? (outcome.ok ? "success" : "error") : "empty"}
        aria-live="polite"
        ref={outputRef}
      >
        {outcome && !outcome.ok ? (
          <p className="pc-error" role="alert">{outcome.message}</p>
        ) : null}
        {outcome && outcome.ok && analysis ? (
          <div className="pc-result">
            <div className="pc-wave-pair">
              <Waveform clip={null} caption={t.resultModelHeading} label={t.resultModelHeading} />
              <Waveform clip={clip} caption={t.resultYourHeading} label={t.compareYourTake} />
            </div>
            <dl className="pc-readout">
              <div>
                <dt>{t.resultDurationLabel}</dt>
                <dd>
                  {String((analysis as { durationSec?: number }).durationSec ?? "—")}
                  {" "}
                  {t.resultDurationUnit.replace("s", "s")}
                </dd>
              </div>
              <div>
                <dt>{t.resultIpaLabel}</dt>
                <dd>{outcome.words.map((w) => w.word).join(" · ")}</dd>
              </div>
              <div>
                <dt>{t.resultMatchLabel}</dt>
                <dd>{(analysis as { syllables?: number }).syllables ?? "—"}</dd>
              </div>
            </dl>
            <p className="pc-hint">{t.perWordNotesLabel}: {outcome.words.filter((w) => w.stressed).map((w) => w.word).join(", ") || "—"}</p>
            {(outcome as { headerOnly?: boolean }).headerOnly ? (
              <p className="pc-hint pc-hint-quiet">{t.headerOnlyNote}</p>
            ) : null}
            <div className="pc-result-actions">
              <button type="button" className="ss-secondary pc-mini-btn" onClick={playTake}>
                {playing ? t.pauseTakeLabel : t.playTakeLabel}
              </button>
              <button type="button" className="ss-secondary pc-mini-btn" onClick={exportNotes} data-export-notes>
                {t.exportNotesButton}
              </button>
              <label className="pc-selfcheck">
                <input
                  type="checkbox"
                  data-self-check
                  checked={selfCheck}
                  onChange={(e) => setSelfCheck(e.target.checked)}
                />
                {t.selfCheckLabel}
              </label>
            </div>
            <p className="pc-hint pc-hint-quiet">{t.exportNotesHint}</p>
            <p className="pc-hint pc-hint-quiet pc-feedback-invite">
              {t.feedbackInviteLead} <a href="/contact/">{t.feedbackInviteLink}</a>
            </p>
          </div>
        ) : null}
      </div>
    </section>
  );
}
