"use client";

import React, { useRef, useState } from "react";
import type { ClipAnalysis, DecodedClip } from "@/lib/audio-analysis";
import { synthesiseModelWav, encodeWav } from "@/lib/audio-analysis";

export function downloadTextFile(filename: string, text: string, mime = "text/markdown;charset=utf-8") {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function playWavBlob(blob: Blob): Promise<void> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    const done = () => {
      URL.revokeObjectURL(url);
      resolve();
    };
    audio.onended = done;
    audio.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Audio playback failed in this browser."));
    };
    audio.play().catch((err) => {
      URL.revokeObjectURL(url);
      reject(err);
    });
  });
}

export async function playSynthesisedModel(text: string, speed = 1): Promise<boolean> {
  const { blob } = synthesiseModelWav(text, speed);
  await playWavBlob(blob);
  return true;
}

export function useVoiceRecorder(onRecorded: (file: File) => void, onError: (msg: string) => void) {
  const [recording, setRecording] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const start = async () => {
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
        onError("Microphone recording is not available in this browser. Choose an audio file instead.");
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const type = rec.mimeType || "audio/webm";
        const ext = type.includes("wav") ? "wav" : type.includes("mp4") || type.includes("m4a") ? "m4a" : "webm";
        const blob = new Blob(chunksRef.current, { type });
        onRecorded(new File([blob], `my-take.${ext}`, { type }));
      };
      recorderRef.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      onError("Microphone permission was declined or no microphone was found. Choose an audio file instead.");
    }
  };

  const stop = () => {
    const rec = recorderRef.current;
    if (rec && rec.state !== "inactive") rec.stop();
    setRecording(false);
  };

  return { recording, start, stop };
}

export function ProgressBar({ value, label }: { value: number; label: string }) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className="pc-progress" role="status" aria-live="polite">
      <p className="pc-progress-label">{label}</p>
      <div
        className="pc-progress-track"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={clamped}
      >
        <div className="pc-progress-fill" style={{ width: `${clamped}%` }} />
      </div>
    </div>
  );
}

function toPolyPath(values: number[], width: number, height: number, pad = 6, scale = 1): string {
  if (!values.length) return "";
  const max = Math.max(0.05, ...values) * scale;
  return values
    .map((v, i) => {
      const x = pad + (i / Math.max(1, values.length - 1)) * (width - pad * 2);
      const y = height - pad - (Math.min(1, v / max) * (height - pad * 2));
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}

function bandEnvelope(samples: Float32Array, bands: number, maxAbsDiff: boolean): number[] {
  if (!samples.length) return [];
  const size = Math.max(64, Math.floor(samples.length / bands));
  const out: number[] = [];
  for (let b = 0; b < bands; b++) {
    const start = b * size;
    const end = Math.min(samples.length, start + size);
    let crossings = 0;
    let sumSq = 0;
    let peak = 0;
    for (let i = Math.max(1, start); i < end; i++) {
      const s = samples[i];
      if ((samples[i - 1] >= 0) !== (s >= 0)) crossings++;
      sumSq += s * s;
      const a = Math.abs(s);
      if (a > peak) peak = a;
    }
    const n = Math.max(1, end - start);
    const rms = Math.sqrt(sumSq / n);
    if (maxAbsDiff) out.push(Math.min(1, (crossings / n) * 3 * rms * 4 + peak * 0.2));
    else out.push(Math.min(1, rms * 3));
  }
  return out;
}

export function WaveformCompare({
  modelEnv,
  takeEnv,
  targetWord,
  ms,
  caption,
  fileName,
}: {
  modelEnv: number[];
  takeEnv: number[];
  targetWord: string;
  ms: number;
  caption: string;
  fileName?: string;
}) {
  const width = 640;
  const height = 148;
  return (
    <figure className="pc-figure">
      <svg viewBox={`0 0 ${width} ${height}`} className="pc-wave-svg" role="img" aria-label={caption}>
        <rect x="0" y="0" width={width} height={height} rx="8" fill="#EEF2FC" />
        <line x1="6" x2={width - 6} y1={height / 2} y2={height / 2} stroke="#C5D2F2" strokeWidth="1" />
        <polygon points={`6,${height - 6} ${toPolyPath(modelEnv, width, height, 6)} ${width - 6},${height - 6}`} fill="#1844C7" opacity="0.22" />
        <polyline points={toPolyPath(modelEnv, width, height, 6)} fill="none" stroke="#1844C7" strokeWidth="2.5" />
        <polyline points={toPolyPath(takeEnv, width, height, 6, 1)} fill="none" stroke="#A85E00" strokeWidth="2.5" />
      </svg>
      <figcaption className="pc-figcap">
        <span><i className="pc-key pc-key-model" />Model target ({targetWord})</span>
        <span><i className="pc-key pc-key-take" />Your take ({Math.round(ms)} ms peak)</span>
        {fileName ? <span className="pc-filename">{fileName}</span> : null}
      </figcaption>
    </figure>
  );
}

export function BandSpectrumStrip({ clip, caption }: { clip: DecodedClip; caption: string }) {
  const bands = 48;
  const low = bandEnvelope(clip.samples, bands, true);
  const rms = bandEnvelope(clip.samples, bands, false);
  const width = 640;
  const height = 72;
  const barW = (width - 12) / bands;
  return (
    <figure className="pc-figure pc-spectrum-figure">
      <svg viewBox={`0 0 ${width} ${height}`} className="pc-spectrum-svg" role="img" aria-label={caption}>
        <rect x="0" y="0" width={width} height={height} rx="8" fill="#F5F3EC" />
        {rms.map((v, i) => {
          const h = Math.max(3, v * (height - 14));
          const tone = low[i] > 0.35 ? "#A85E00" : "#1844C7";
          return <rect key={i} x={6 + i * barW + 1} y={height - 6 - h} width={Math.max(2, barW - 3)} height={h} rx="2" fill={tone} opacity="0.82" />;
        })}
      </svg>
      <figcaption className="pc-figcap">
        <span><i className="pc-key pc-key-model" />Voiced / lower zero-crossing bands</span>
        <span><i className="pc-key pc-key-take" />Higher zero-crossing (fricative/sibilant) bands</span>
      </figcaption>
    </figure>
  );
}

export function PitchTraceSvg({ modelHz, takeHz }: { modelHz: number[]; takeHz: number[] }) {
  const width = 320;
  const height = 90;
  const modelPts = toPolyPath(modelHz.filter((f) => f > 0), width, height, 6);
  const takePts = toPolyPath(takeHz.filter((f) => f > 0), width, height, 6);
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="pc-pitch-svg" role="img" aria-label="Model and take pitch contour">
      <rect x="0" y="0" width={width} height={height} rx="6" fill="#EEF2FC" />
      {modelPts ? <polyline points={modelPts} fill="none" stroke="#1844C7" strokeWidth="2" strokeDasharray="4 3" /> : null}
      {takePts ? <polyline points={takePts} fill="none" stroke="#A85E00" strokeWidth="2.5" /> : null}
    </svg>
  );
}
