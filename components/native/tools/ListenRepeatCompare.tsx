"use client";

import styles from "./ListenRepeatCompare.module.css";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  analyseClip,
  decodeAudioFile,
  encodeWav,
  synthesiseModelWav,
  synthesiseSpeechPcm,
  synthesiseVowelWav,
  CORRUPT_AUDIO_MESSAGE,
  type CheckOutcome,
  type DecodedClip,
} from "@/lib/audio-analysis";
import { buildTargetPlan } from "@/lib/practice-items";
import { formatMessage, type UiStrings } from "@/lib/ui-strings";
import { BandSpectrumStrip, WaveformCompare } from "./shared";
import { track } from "@/lib/shipsite-events";

const MAX_BYTES = 25 * 1024 * 1024;
const MIN_BYTES = 25 * 1024;
const ENVELOPE_POINTS = 150;

function envelopeOf(clip: DecodedClip | null, points = ENVELOPE_POINTS): number[] {
  if (!clip || clip.samples.length === 0) return [];
  const out: number[] = [];
  const size = Math.max(1, Math.floor(clip.samples.length / points));
  for (let i = 0; i < points; i++) {
    let sum = 0;
    const start = i * size;
    const end = Math.min(clip.samples.length, start + size);
    if (start >= end) break;
    for (let j = start; j < end; j++) sum += Math.abs(clip.samples[j]);
    out.push(sum / (end - start));
  }
  const max = Math.max(0.02, ...out);
  return out.map((v) => Math.min(1, v / max));
}

function pauseRanges(clip: DecodedClip): Array<{ startMs: number; endMs: number; ms: number }> {
  const frame = 0.0125; // seconds per RMS frame, as in the analysis pass
  const win = Math.max(1, Math.round(clip.sampleRate * frame));
  const env: number[] = [];
  for (let i = 0; i < clip.samples.length; i += win) {
    let sum = 0;
    let count = 0;
    for (let j = i; j < Math.min(clip.samples.length, i + win); j++) {
      sum += Math.abs(clip.samples[j]);
      count++;
    }
    env.push(count ? sum / count : 0);
  }
  const max = Math.max(0.03, ...env);
  const speech = env.map((v) => v > max * 0.22);
  const gaps: Array<{ startMs: number; endMs: number; ms: number }> = [];
  let start = -1;
  for (let i = 1; i < speech.length - 1; i++) {
    if (!speech[i] && speech[i - 1]) start = i;
    if (speech[i] && start >= 0) {
      const ms = Math.round((i - start) * frame * 1000);
      if (ms >= 120) gaps.push({ startMs: Math.round(start * frame * 1000), endMs: Math.round(i * frame * 1000), ms });
      start = -1;
    }
  }
  return gaps.slice(0, 4);
}

function msBar(value: number, max: number): { width: string } {
  const pct = Math.max(6, Math.min(100, Math.round((value / Math.max(1, max)) * 100)));
  return { width: `${pct}%` };
}

function notesMarkdown(target: string, ipa: string, outcome: CheckOutcome, fileName: string, selfCheck: boolean, isSample: boolean, trimNote: string): string {
  const lines: string[] = [
    "# Pronunciation practice notes",
    "",
    `- Target: ${target}`,
    `- Target sounds (IPA): ${ipa}`,
    `- Take: ${fileName || "sample take"}`,
    isSample ? "- Source: bundled sample take (synthesised on this page)" : "- Source: your own recording",
    ...(trimNote ? [`- Analysis window: ${trimNote}`] : []),
    "",
  ];
  if (outcome.ok) {
    const a = outcome.analysis;
    lines.push(
      "## Measurements",
      "",
      `| Measure | Your take |`,
      `| --- | --- |`,
      `| Estimated vowel duration | ${a.vowelMs} ms |`,
      `| Stress/syllable peaks | ${a.syllables} |`,
      `| Mean pitch | ${Math.round(a.meanPitchHz)} Hz |`,
      `| Signal level | ${a.rmsDb.toFixed(1)} dB RMS |`,
      `| Clarity | ${a.energyLevel} |`,
      "",
      "## Practice",
      "",
      "- Say the target slowly next to the model, then at a natural pace.",
      "- Hold the marked vowel 20–40 ms longer than feels natural, then relax.",
      selfCheck ? "- Self-check: you listened and compared this take." : "- Self-check: not marked yet.",
      "",
      "Notes are generated on your device. No audio was uploaded.",
    );
  } else {
    lines.push("## Check result", "", outcome.message, "", "Record or upload a fresh take and check again.");
  }
  return lines.join("\n");
}

export default function ListenRepeatCompare({ strings: t }: { strings: UiStrings }) {
  const [mode, setMode] = useState<"preset" | "custom">("preset");
  const [target, setTarget] = useState("ship/sheep");
  const [customText, setCustomText] = useState("");
  const [clip, setClip] = useState<DecodedClip | null>(null);
  const [fileName, setFileName] = useState("");
  const [takeBlob, setTakeBlob] = useState<Blob | null>(null);
  const [outcome, setOutcome] = useState<CheckOutcome | null>(null);
  const [working, setWorking] = useState(false);
  const [errorLine, setErrorLine] = useState("");
  const [statusLine, setStatusLine] = useState("");
  const [trimNote, setTrimNote] = useState("");
  const [isSample, setIsSample] = useState(false);
  const [selfCheck, setSelfCheck] = useState(false);
  const [modelPlaying, setModelPlaying] = useState(false);
  const [chipPlaying, setChipPlaying] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const inputRevision = useRef(0);
  const restoreBeforeSample = useRef<(() => void) | null>(null);
  const modelAudioRef = useRef<HTMLAudioElement | null>(null);
  const chipAudioRef = useRef<HTMLAudioElement | null>(null);
  const outputRef = useRef<HTMLDivElement>(null);

  const targetText = mode === "custom" ? customText.trim() : "";
  const plan = useMemo(() => buildTargetPlan(mode, target, customText), [mode, target, customText]);
  const model = useMemo(() => synthesiseModelWav(plan.text), [plan.text]);
  const modelEnv = useMemo(() => envelopeOf(model.clip), [model]);

  const stopModel = useCallback(() => {
    if (modelAudioRef.current) {
      modelAudioRef.current.pause();
      modelAudioRef.current = null;
    }
    setModelPlaying(false);
  }, []);

  const playModel = useCallback(() => {
    stopModel();
    const audio = new Audio(URL.createObjectURL(model.blob));
    modelAudioRef.current = audio;
    audio.onended = stopModel;
    audio.onerror = () => {
      setErrorLine(t.errorDecodeLoad);
      stopModel();
    };
    audio.play().then(() => setModelPlaying(true)).catch(() => {
      setErrorLine(t.browserVoiceUnavailable);
      stopModel();
    });
  }, [model, stopModel, t]);

  const playChip = useCallback((index: number, ipa: string) => {
    if (chipAudioRef.current) {
      chipAudioRef.current.pause();
      chipAudioRef.current = null;
    }
    if (chipPlaying === index) {
      setChipPlaying(null);
      return;
    }
    const audio = new Audio(URL.createObjectURL(synthesiseVowelWav(ipa).blob));
    chipAudioRef.current = audio;
    audio.onended = () => setChipPlaying(null);
    audio.play().then(() => setChipPlaying(index)).catch(() => setErrorLine(t.browserVoiceUnavailable));
  }, [chipPlaying, t]);

  const runCheck = useCallback(
    async (source: DecodedClip | null, sourceBlob: Blob | null, sourceName: string) => {
      if (!source) {
        setErrorLine(t.errorNoAudio);
        return;
      }
      setWorking(true);
      setErrorLine("");
      try {
        const result = analyseClip(source, plan.text);
        setOutcome(result);
        if (result.ok) track("used_tool", { tool: "listen-repeat-compare" });
        setStatusLine(result.ok ? formatMessage(t.fileLoadedAutoCheck, {}) : result.message);
      } catch {
        setOutcome({ ok: false, reason: "corrupt", message: CORRUPT_AUDIO_MESSAGE });
      } finally {
        setWorking(false);
      }
      void sourceBlob;
      void sourceName;
    },
    [plan.text, t],
  );

  const loadFile = useCallback(
    async (file: File) => {
      const revision = ++inputRevision.current;
      restoreBeforeSample.current = null;
      // Invalidate the previous take before either size check can return.
      setClip(null);
      setTakeBlob(null);
      setFileName("");
      setTrimNote("");
      setStatusLine("");
      setWorking(false);
      setErrorLine("");
      setOutcome(null);
      setSelfCheck(false);
      setIsSample(false);
      if (file.size > MAX_BYTES) {
        setErrorLine(t.errorFileTooLarge);
        return;
      }
      if (file.size < MIN_BYTES) {
        // Keep the approved refusal wording ("corrupt or unreadable") in the
        // result panel together with the 25 KiB guidance.
        setErrorLine(`${CORRUPT_AUDIO_MESSAGE} ${t.errorFileTooSmall}`);
        setStatusLine("");
        return;
      }
      setFileName(file.name);
      setStatusLine(t.checkingAudio);
      setWorking(true);
      try {
        const full = await decodeAudioFile(file);
        if (revision !== inputRevision.current) return;
        if (full.headerOnly || full.samples.length === 0) throw new Error("No recorded samples");
        // A take longer than 60 s is still usable: analyse its first 60 s and
        // say so, instead of refusing the file (timing notes stay accurate).
        let decoded = full;
        if (full.duration > 60 && full.sampleRate > 0) {
          const maxSamples = Math.floor(60 * full.sampleRate);
          if (full.samples.length > maxSamples) {
            decoded = {
              samples: full.samples.subarray(0, maxSamples),
              sampleRate: full.sampleRate,
              duration: 60,
            };
          }
          setTrimNote(
            formatMessage(t.longTakeNote, { seconds: Math.round(full.duration).toString() }),
          );
        } else {
          setTrimNote("");
        }
        setClip(decoded);
        setTakeBlob(file.size > 0 ? file : null);
        setWorking(false);
        await runCheck(decoded, file, file.name);
      } catch {
        if (revision !== inputRevision.current) return;
        setWorking(false);
        setClip(null);
        setTakeBlob(null);
        setOutcome({ ok: false, reason: "corrupt", message: CORRUPT_AUDIO_MESSAGE });
        setStatusLine("");
      }
    },
    [runCheck, t],
  );

  const trySample = () => {
    if (working) return;
    if (!isSample) {
      restoreBeforeSample.current = () => {
        setMode(mode);
        setTarget(target);
        setCustomText(customText);
        setClip(clip);
        setTakeBlob(takeBlob);
        setFileName(fileName);
        setTrimNote(trimNote);
        setOutcome(outcome);
        setErrorLine(errorLine);
        setStatusLine(statusLine);
        setSelfCheck(selfCheck);
        setIsSample(false);
      };
    }
    setTrimNote("");
    const take = synthesiseSpeechPcm(plan.text, { speed: 1.14, pitchHz: 148 });
    const blob = encodeWav(take);
    setTakeBlob(blob);
    setClip(take);
    setFileName(mode === "preset" && target === "ship/sheep"
      ? t.sampleShipLabel.replace("Sample: ", "sample-") + ".wav"
      : "sample.wav");
    setIsSample(true);
    setSelfCheck(false);
    setErrorLine("");
    void runCheck(take, blob, "sample.wav");
  };

  const undoSample = () => {
    restoreBeforeSample.current?.();
    restoreBeforeSample.current = null;
  };

  const downloadNotes = useCallback(() => {
    const md = notesMarkdown(plan.text, plan.ipa, outcome ?? { ok: false, reason: "corrupt", message: t.errorNoAudio }, fileName, selfCheck, isSample, trimNote);
    const blob = new Blob([md], { type: "text/markdown" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "pronunciation-practice-notes.md";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }, [fileName, isSample, outcome, plan.ipa, plan.text, selfCheck, t, trimNote]);

  useEffect(() => () => {
    stopModel();
    if (chipAudioRef.current) chipAudioRef.current.pause();
  }, [stopModel]);

  const state = working ? "working" : outcome ? (outcome.ok ? "success" : "error") : errorLine ? "error" : "idle";
  const hasTake = Boolean(clip);
  const canCheck = hasTake && (mode === "preset" || targetText.length > 0);

  const onDrop = (event: React.DragEvent) => {
    event.preventDefault();
    setDragOver(false);
    const file = event.dataTransfer.files?.[0];
    if (file) void loadFile(file);
  };

  const analysis = outcome && outcome.ok ? outcome.analysis : null;
  const headerOnly = outcome && outcome.ok ? outcome.headerOnly : false;
  const takeEnv = useMemo(() => envelopeOf(clip), [clip]);
  const pauses = clip ? pauseRanges(clip) : [];
  const maxMs = analysis ? Math.max(analysis.vowelMs, plan.vowelRefMs) : Math.max(220, plan.vowelRefMs);
  const resultRef = useRef<HTMLDivElement>(null);

  const onPrimaryClick = () => {
    if (working) return;
    if (!hasTake) {
      // Keep a refusal from the uploaded file (too large, under 25 KiB or
      // corrupt) visible instead of replacing it with the generic prompt.
      if (!errorLine && (!outcome || outcome.ok)) {
        setErrorLine(t.errorNoAudio);
      }
      return;
    }
    if (mode === "custom" && !targetText) {
      setErrorLine(t.errorNoTarget);
      return;
    }
    void runCheck(clip, takeBlob, fileName);
  };

  return (
    <section
      className={`pc-bench ${styles.bench}`}
      data-capability="listen-repeat-compare"
      data-operation="compare"
      data-state={state}
      aria-label={t.outputLabel}
    >
      <div className="pc-bench-controls">
        <div className="pc-field">
          <label htmlFor="practicemode">{t.practiceModeLabel}</label>
          <select
            id="practicemode" disabled={working}
            name="practicemode"
            data-tool-input="practicemode"
            value={mode}
            onChange={(event) => {
              setMode(event.target.value === "custom" ? "custom" : "preset");
              setOutcome(null);
              setErrorLine("");
            }}
          >
            <option value="preset">{t.modePreset}</option>
            <option value="custom">{t.modeCustom}</option>
          </select>
        </div>
        <div className="pc-field">
          <label htmlFor="target">{t.targetSelectLabel}</label>
          <select
            id="target" disabled={working}
            name="target"
            data-tool-input="target"
            value={target}
            onChange={(event) => {
              setTarget(event.target.value);
              setOutcome(null);
              setErrorLine("");
            }}
          >
            {mode === "custom" ? <option value={target}>{target || "—"}</option> : null}
            <option value="ship/sheep">ship / sheep</option>
            <option value="bit/beat">bit / beat</option>
            <option value="live/leave">live / leave</option>
            <option value="full/fool">full / fool</option>
            <option value="Could you confirm the schedule?">Could you confirm the schedule?</option>
            <option value="Could you send me the agenda?">Could you send me the agenda?</option>
          </select>
        </div>
        <div className="pc-field pc-field-grow">
          <label htmlFor="customtext">{t.customTextLabel}</label>
          <input
            id="customtext" disabled={working}
            name="customtext"
            type="text"
            data-tool-input="customtext"
            value={customText}
            placeholder={t.customTextPlaceholder}
            onChange={(event) => {
              setCustomText(event.target.value);
              setOutcome(null);
              setErrorLine("");
            }}
          />
        </div>
      </div>

      <p className="pc-target-line">
        <strong>{plan.text}</strong>
        <span className="pc-ipa">{plan.ipa}</span>
      </p>

      <div
        className={`pc-drop${dragOver ? " pc-drop-over" : ""}`}
        onDragOver={(event) => {
          event.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
        data-primary-upload="true"
      >
        <input
          type="file"
          id="audioFile"
          name="audioFile"
          accept="audio/*,.wav,.mp3,.m4a,.webm"
          data-tool-input="audiofile"
          onClick={(event) => {
            // Reset before the picker opens so choosing the same file again
            // still fires change; the selected file stays on the input after.
            event.currentTarget.value = "";
          }}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void loadFile(file);
          }}
        />
        <div className="pc-drop-inner">
          <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true" focusable="false">
            <path d="M12 3v10m0-10-4 4m4-4 4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M4 15v3a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          <p className="pc-drop-hint">{t.dropOrBrowse}</p>
          <label htmlFor="audioFile" className="pc-secondary">
            {t.chooseFileButton}
          </label>
          {fileName ? (
            <p className="pc-file-name">
              {t.selectedFilePrefix} {fileName}
              {isSample ? <span className="pc-sample-badge" data-shipsite-sample>{t.sampleProducedLabel}</span> : null}
            </p>
          ) : (
            <p className="pc-file-limits">{t.fileLimitsHint}</p>
          )}
        </div>
        <div className="pc-drop-actions">
          <button type="button" className="pc-quiet" onClick={trySample} disabled={working}>
            {mode === "preset" && target === "ship/sheep" ? t.trySampleShip : t.trySample}
          </button>
          {isSample ? (
            <button type="button" className="pc-quiet" onClick={undoSample}>
              {t.undoSampleLabel}
            </button>
          ) : null}
        </div>
      </div>

      <div className="pc-bench-actions">
        <button
          type="button"
          className={canCheck ? "pc-primary pc-primary-lg" : "pc-primary pc-primary-lg pc-primary-idle"}
          onClick={onPrimaryClick}
          data-jtbd-action="check-take"
        >
          {canCheck ? t.primaryCheckLabel : t.primaryMissingLabel}
        </button>
        <button type="button" className="pc-secondary" onClick={modelPlaying ? stopModel : playModel} aria-pressed={modelPlaying}>
          {modelPlaying ? t.pauseModelLabel : t.compareModel}
        </button>
        <a className="pc-quiet pc-quiet-link" href="/pronunciation-test/">
          {t.testHeadingLabel}
        </a>
      </div>

      {working ? (
        <p className="pc-status" role="status">
          {t.checkingAudio}
        </p>
      ) : null}
      {errorLine ? (
        <p className="pc-alert" role="alert">
          {errorLine}
        </p>
      ) : null}
      {trimNote && !errorLine ? (
        <p className="pc-status" role="status">
          {trimNote}
        </p>
      ) : null}
      {statusLine && !errorLine && !working ? (
        <p className="pc-status" role="status">
          {statusLine}
        </p>
      ) : null}

      <div className="pc-reveal" data-tool-output data-state={outcome ? (outcome.ok ? "success" : "error") : "empty"} ref={outputRef} aria-live="polite">
        {outcome ? (
          outcome.ok && analysis ? (
            <div className="pc-result">
              <header className="pc-result-head">
                <h3>{t.outputLabel}</h3>
                {isSample ? <span className="pc-sample-badge" data-shipsite-sample>{t.sampleProducedLabel}</span> : null}
                {headerOnly ? <p className="pc-key">{t.headerOnlyNote}</p> : null}
              </header>

              <div className="pc-result-grid">
                <div className="pc-result-cell">
                  <h4>{t.resultModelHeading}</h4>
                  <p className="pc-target-line">{plan.text}</p>
                  <p className="pc-ipa">{t.resultIpaLabel}: {plan.ipa}</p>
                  <ul className="pc-chip-row" aria-label={t.resultChipsLabel}>
                    {(plan.chips || []).map((chip, index) => (
                      <li key={`${chip.label}-${index}`}>
                        <button
                          type="button"
                          className="pc-sound-chip"
                          data-sound-chip
                          aria-pressed={chipPlaying === index}
                          onClick={() => playChip(index, chip.ipa)}
                        >
                          {chipPlaying === index ? "◼" : "▶"} {chip.label}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="pc-result-cell">
                  <h4>{t.resultYourHeading}</h4>
                  <dl className="pc-figures">
                    <div>
                      <dt>{t.vowelDurationLabel}</dt>
                      <dd>
                        {analysis.vowelMs}
                        <span className="pc-unit">{t.resultDurationUnit}</span>
                      </dd>
                    </div>
                    <div>
                      <dt>{t.itemNumberLabel && ""}{t.resultSyllablesLabel}</dt>
                      <dd>{analysis.syllables}</dd>
                    </div>
                    <div>
                      <dt>{t.pitchLabel}</dt>
                      <dd>
                        {Math.round(analysis.meanPitchHz)}
                        <span className="pc-unit">{t.hzUnit}</span>
                      </dd>
                    </div>
                    <div>
                      <dt>{t.levelLabel}</dt>
                      <dd>
                        {analysis.rmsDb.toFixed(1)} dB · {analysis.energyLevel}
                      </dd>
                    </div>
                  </dl>
                </div>
              </div>

              <figure className="pc-figure">
                <figcaption>{t.resultDurationLabel}</figcaption>
                <div className="pc-bars" role="img" aria-label={`${t.resultDurationLabel}: model ${plan.vowelRefMs} ms, your take ${analysis.vowelMs} ms`}>
                  <div className="pc-bar-row">
                    <span>{t.resultDurationModel}</span>
                    <div className="pc-bar-track">
                      <div className="pc-bar pc-bar-model" style={msBar(plan.vowelRefMs, maxMs)} />
                    </div>
                    <output>{plan.vowelRefMs} ms</output>
                  </div>
                  <div className="pc-bar-row">
                    <span>{t.resultDurationYours}</span>
                    <div className="pc-bar-track">
                      <div className="pc-bar pc-bar-take" style={msBar(analysis.vowelMs, maxMs)} />
                    </div>
                    <output>{analysis.vowelMs} ms</output>
                  </div>
                </div>
              </figure>

              <WaveformCompare
                modelEnv={modelEnv}
                takeEnv={takeEnv}
                targetWord={plan.text}
                ms={analysis.vowelMs}
                caption={`Envelope of the model target and your take for ${plan.text}`}
                fileName={fileName}
              />

              {pauses.length ? (
                <div className="pc-pauses">
                  <h4>{t.stressedHeading}</h4>
                  <p>
                    {pauses.map((gap) => `${(gap.startMs / 1000).toFixed(2)}s–${(gap.endMs / 1000).toFixed(2)}s (${gap.ms} ms)`).join(", ")}
                  </p>
                </div>
              ) : null}

              {clip ? (
                <BandSpectrumStrip clip={clip} caption={`Band balance of your take for ${plan.text}`} />
              ) : null}

              <div className="pc-result-foot">
                <button
                  type="button"
                  className="pc-sound-chip"
                  data-self-check
                  aria-pressed={selfCheck}
                  onClick={() => setSelfCheck((value) => !value)}
                >
                  {selfCheck ? `✓ ${t.selfCheckedLabel}` : t.selfCheckLabel}
                </button>
                <button type="button" className="pc-secondary" data-export-notes onClick={downloadNotes}>
                  {t.exportNotesButton}
                </button>
              </div>
              <p className="pc-key">{t.noOverallScore}</p>
              {outcome.ok ? (
                <p className="pc-hint pc-hint-quiet pc-feedback-invite">
                  {t.feedbackInviteLead} <a href="/contact/">{t.feedbackInviteLink}</a>
                </p>
              ) : null}
            </div>
          ) : (
            <div className="pc-result pc-result-error">
              <h3>{t.outputLabel}</h3>
              <p className="pc-alert">{outcome.ok ? "" : outcome.message}</p>
              <p className="pc-key">{t.recordThenCheckHint}</p>
            </div>
          )
        ) : null}
      </div>
    </section>
  );
}
