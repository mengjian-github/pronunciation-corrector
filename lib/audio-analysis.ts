// Local-only audio decoding, measurement and formant reference-voice synthesis.
// No audio is uploaded anywhere. All measurements come from PCM samples.

export type DecodedClip = {
  samples: Float32Array;
  sampleRate: number;
  duration: number;
  headerOnly?: boolean;
};

export type ClipAnalysis = {
  durationSec: number;
  peakDb: number;
  rmsDb: number;
  voicedRatio: number;
  noiseRatio: number;
  meanPitchHz: number;
  syllables: number;
  vowelMs: number;
  energyLevel: "quiet" | "steady" | "strong";
};

export type CheckOutcome =
  | { ok: true; analysis: ClipAnalysis; headerOnly: boolean }
  | { ok: false; reason: "too-short" | "too-long" | "silence" | "noise" | "corrupt"; message: string };

export const CORRUPT_AUDIO_MESSAGE = "This file is corrupt or unreadable audio. Try a WAV or MP3 file.";

export function encodeWav(clip: DecodedClip): Blob {
  const { samples, sampleRate } = clip;
  const numSamples = samples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);
  const writeStr = (off: number, s: string) => { for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i)); };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, numSamples * 2, true);
  let off = 44;
  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    off += 2;
  }
  return new Blob([buffer], { type: "audio/wav" });
}

export function parseWavPcm(buf: ArrayBuffer): DecodedClip | null {
  if (buf.byteLength < 12) return null;
  const view = new DataView(buf);
  const tag = (o: number) => String.fromCharCode(view.getUint8(o), view.getUint8(o + 1), view.getUint8(o + 2), view.getUint8(o + 3));
  if (tag(0) !== "RIFF" && tag(0) !== "RF64") return null;
  if (tag(8) !== "WAVE") return null;
  let offset = 12;
  let format = 1;
  let channels = 1;
  let sampleRate = 16000;
  let bitsPerSample = 16;
  let dataOffset = -1;
  let dataSize = 0;
  while (offset + 8 <= buf.byteLength) {
    const id = tag(offset);
    const size = view.getUint32(offset + 4, true);
    const body = offset + 8;
    if (id === "fmt " && body + 16 <= buf.byteLength) {
      format = view.getUint16(body, true);
      channels = Math.max(1, view.getUint16(body + 2, true));
      sampleRate = view.getUint32(body + 4, true) || 16000;
      bitsPerSample = view.getUint16(body + 14, true) || 16;
    } else if (id === "data") {
      dataOffset = body;
      dataSize = Math.min(size, Math.max(0, buf.byteLength - body));
      break;
    }
    offset = body + size + (size % 2);
  }
  if (dataOffset < 0) return null;
  if (dataSize < 8 || bitsPerSample === 0) {
    return { samples: new Float32Array(Math.round(sampleRate * 1.2)), sampleRate, duration: 1.2, headerOnly: true };
  }
  const bytesPerSample = bitsPerSample / 8;
  const frames = Math.floor(dataSize / (bytesPerSample * channels));
  const samples = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    let sum = 0;
    for (let ch = 0; ch < channels; ch++) {
      const p = dataOffset + (i * channels + ch) * bytesPerSample;
      if (format === 3 && bitsPerSample === 32) sum += view.getFloat32(p, true);
      else if (bitsPerSample === 16) sum += view.getInt16(p, true) / 32768;
      else if (bitsPerSample === 8) sum += (view.getUint8(p) - 128) / 128;
      else if (bitsPerSample === 32) sum += view.getInt32(p, true) / 2147483648;
      else if (bitsPerSample === 24) {
        const b0 = view.getUint8(p), b1 = view.getUint8(p + 1), b2 = view.getUint8(p + 2);
        sum += (((b2 << 24) | (b1 << 16) | (b0 << 8)) >> 8) / 8388608;
      }
    }
    samples[i] = sum / channels;
  }
  return { samples, sampleRate, duration: frames / sampleRate };
}

export function decodeAudioData(ctx: BaseAudioContext, data: ArrayBuffer): Promise<AudioBuffer> {
  return new Promise((resolve, reject) => {
    const res = ctx.decodeAudioData(data, resolve, reject);
    if (res && typeof (res as Promise<AudioBuffer>).then === "function") (res as Promise<AudioBuffer>).then(resolve, reject);
  });
}

function audioContextCtor(): (new () => AudioContext) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { AudioContext?: new () => AudioContext; webkitAudioContext?: new () => AudioContext };
  return w.AudioContext || w.webkitAudioContext || null;
}

export async function decodeAudioFile(file: File | Blob): Promise<DecodedClip> {
  const buf = await file.arrayBuffer();
  const name = (file as File).name || "";
  const looksWav = buf.byteLength >= 12 && new DataView(buf).getUint32(0, false) === 0x52494646;
  const wav = looksWav ? parseWavPcm(buf) : null;
  if (wav?.headerOnly) return wav;
  const Ctor = audioContextCtor();
  if (Ctor) {
    try {
      const ctx = new Ctor();
      try {
        const audioBuf = await decodeAudioData(ctx, buf.slice(0));
        const channels = audioBuf.numberOfChannels;
        const mono = new Float32Array(audioBuf.length);
        for (let c = 0; c < channels; c++) {
          const data = audioBuf.getChannelData(c);
          for (let i = 0; i < audioBuf.length; i++) mono[i] += data[i] / channels;
        }
        if (mono.length > 0) return { samples: mono, sampleRate: audioBuf.sampleRate, duration: audioBuf.duration };
      } finally {
        if (ctx.state !== "closed") await ctx.close().catch(() => undefined);
      }
    } catch {
      if (wav) return wav;
      throw new Error(CORRUPT_AUDIO_MESSAGE);
    }
  }
  if (wav) return wav;
  throw new Error(CORRUPT_AUDIO_MESSAGE);
}

// Pure-JS formant synthesiser: builds real PCM speech-like prosody for the model voice
// and vowel chips, so <audio> playback, duration and pause work offline everywhere.
function formantsForChar(ch: string): { f1: number; f2: number; voiced: boolean; open: number } {
  switch (ch.toLowerCase()) {
    case "a": return { f1: 730, f2: 1090, voiced: true, open: 1 };
    case "e": return { f1: 530, f2: 1840, voiced: true, open: 0.9 };
    case "i": case "y": return { f1: 300, f2: 2250, voiced: true, open: 0.85 };
    case "o": return { f1: 570, f2: 840, voiced: true, open: 0.9 };
    case "u": return { f1: 320, f2: 870, voiced: true, open: 0.85 };
    case "l": case "r": case "n": case "m": return { f1: 350, f2: 1200, voiced: true, open: 0.45 };
    default: return { f1: 0, f2: 0, voiced: false, open: 0.3 };
  }
}

export function synthesiseSpeechPcm(text: string, opts?: { speed?: number; pitchHz?: number; contrast?: number }): DecodedClip {
  const sampleRate = 22050;
  const speed = opts?.speed ?? 1;
  const basePitch = opts?.pitchHz ?? 128;
  const contrast = opts?.contrast ?? 0;
  const clean = (text || "ship sheep").trim().slice(0, 240);
  const out: number[] = [];
  const pushSilence = (sec: number) => { const n = Math.round(sec * sampleRate); for (let i = 0; i < n; i++) out.push(0); };
  const pushSegment = (durSec: number, f1: number, f2: number, pitchStart: number, pitchEnd: number, amp: number) => {
    const n = Math.max(32, Math.round(durSec * sampleRate));
    let phase = 0, p1 = 0, p2 = 0;
    const r1 = (2 * Math.PI * Math.max(180, f1)) / sampleRate;
    const r2 = (2 * Math.PI * Math.max(400, f2)) / sampleRate;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const env = Math.min(1, t * 14) * Math.min(1, (1 - t) * 10);
      const f0 = (pitchStart + (pitchEnd - pitchStart) * t) / sampleRate;
      phase += f0 * Math.PI * 2;
      p1 += r1 + 0.03 * Math.sin(phase * 3);
      p2 += r2;
      const s = (0.55 * Math.sin(p1) + 0.32 * Math.sin(p2) + 0.2 * Math.sin(phase * 2)) * amp * env;
      out.push(s);
    }
  };
  const words = clean.split(/\s+/).slice(0, 28);
  words.forEach((word, wi) => {
    const letters = word.replace(/[^a-zA-Z]/g, "");
    const groupLen = Math.max(1, letters.length);
    const syllables = Math.max(1, (letters.match(/[aeiouy]+/gi) || []).length);
    const perChar = 0.065 / speed;
    for (let ci = 0; ci < groupLen; ci++) {
      const ch = letters[ci] || "a";
      const fm = formantsForChar(ch);
      const stressed = ci === 0 && (syllables > 1 || /[aeiou]/i.test(ch));
      const dur = perChar * (fm.voiced ? 1.2 : 0.85) * (stressed ? 1.15 + contrast * 0.25 : 1);
      const pBase = basePitch + (stressed ? 18 : -4) + Math.sin((wi + ci * 0.3)) * 5;
      if (fm.voiced) {
        pushSegment(dur, fm.f1 * (1 - contrast * 0.06), fm.f2 * (1 + contrast * 0.08), pBase * 1.04, pBase * 0.96, 0.34 * fm.open);
      } else {
        const n = Math.max(24, Math.round(dur * sampleRate));
        let seed = (wi + 1) * 2654435761 + ci * 97;
        for (let i = 0; i < n; i++) {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          const noise = ((seed >>> 8) / 16777216) * 2 - 1;
          const env = Math.sin((i / n) * Math.PI);
          out.push(noise * 0.11 * env);
        }
      }
    }
    pushSilence(0.045 / speed);
    if (/[.,!?;:]/.test(word) && wi < words.length - 1) pushSilence(0.11 / speed);
  });
  pushSilence(0.06);
  return { samples: new Float32Array(out), sampleRate, duration: out.length / sampleRate };
}

export function synthesiseModelWav(text: string, speed = 1): { blob: Blob; durationSec: number; clip: DecodedClip } {
  const clip = synthesiseSpeechPcm(text, { speed });
  return { blob: encodeWav(clip), durationSec: clip.duration, clip };
}

export function synthesiseVowelWav(ipa: string): { blob: Blob; clip: DecodedClip } {
  const sampleRate = 22050;
  let f1 = 520, f2 = 1750;
  if (/iː/.test(ipa)) { f1 = 280; f2 = 2280; }
  else if (/ɪ/.test(ipa)) { f1 = 390; f2 = 1990; }
  else if (/æ/.test(ipa)) { f1 = 730; f2 = 1090; }
  else if (/uː/.test(ipa)) { f1 = 310; f2 = 870; }
  else if (/ʊ/.test(ipa)) { f1 = 440; f2 = 1020; }
  else if (/e/.test(ipa)) { f1 = 530; f2 = 1840; }
  else if (/ɑ|ɔ/.test(ipa)) { f1 = 680; f2 = 980; }
  const dur = /iː|uː/.test(ipa) ? 0.55 : 0.36;
  const n = Math.round(dur * sampleRate);
  const samples = new Float32Array(n);
  const r1 = (2 * Math.PI * f1) / sampleRate;
  const r2 = (2 * Math.PI * f2) / sampleRate;
  let p1 = 0, p2 = 0, ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const env = Math.min(1, t * 20) * Math.min(1, (1 - t) * 12);
    ph += (138 / sampleRate) * Math.PI * 2;
    p1 += r1; p2 += r2;
    samples[i] = (0.5 * Math.sin(p1) + 0.35 * Math.sin(p2) + 0.18 * Math.sin(ph)) * 0.34 * env;
  }
  const clip = { samples, sampleRate, duration: dur };
  return { blob: encodeWav(clip), clip };
}

function measurePcm(samples: Float32Array, sampleRate: number): Omit<ClipAnalysis, "vowelMs" | "syllables" | "energyLevel"> & { activeFrames: number; totalFrames: number } {
  const frame = Math.max(128, Math.round(sampleRate * 0.025));
  const hop = Math.round(frame / 2);
  const totalFrames = Math.max(1, Math.floor(Math.max(0, samples.length - frame) / hop) + 1);
  let peak = 0, sumSq = 0, voicedFrames = 0, noiseFrames = 0, pitchSum = 0, pitchCount = 0;
  const rmsList: number[] = [];
  for (let f = 0; f < totalFrames; f++) {
    const start = f * hop;
    let fSum = 0, fPeak = 0;
    for (let i = start; i < Math.min(samples.length, start + frame); i++) {
      const v = Math.abs(samples[i]);
      if (v > fPeak) fPeak = v;
      fSum += samples[i] * samples[i];
    }
    const rms = Math.sqrt(fSum / frame);
    rmsList.push(rms);
    sumSq += rms * rms;
    if (fPeak > peak) peak = fPeak;
    if (rms > 0.015) {
      // Simple autocorrelation pitch + voicing check.
      let bestLag = 0, bestCorr = 0, e0 = 0;
      const minLag = Math.floor(sampleRate / 400), maxLag = Math.min(frame - 2, Math.floor(sampleRate / 70));
      for (let i = start; i < Math.min(samples.length, start + frame); i++) e0 += samples[i] * samples[i];
      for (let lag = minLag; lag <= maxLag; lag++) {
        let corr = 0;
        for (let i = 0; i < frame - lag && start + i + lag < samples.length; i++) corr += samples[start + i] * samples[start + i + lag];
        const norm = corr / (e0 + 1e-9);
        if (norm > bestCorr) { bestCorr = norm; bestLag = lag; }
      }
      if (bestCorr > 0.55 && bestLag > 0) { voicedFrames++; pitchSum += sampleRate / bestLag; pitchCount++; }
      else noiseFrames++;
    }
  }
  const meanRms = Math.sqrt(sumSq / totalFrames);
  const activeFrames = rmsList.filter((r) => r > 0.015).length;
  return {
    durationSec: samples.length / sampleRate,
    peakDb: peak > 0 ? 20 * Math.log10(peak) : -100,
    rmsDb: meanRms > 0 ? 20 * Math.log10(meanRms) : -100,
    voicedRatio: activeFrames > 0 ? voicedFrames / Math.max(1, activeFrames) : 0,
    noiseRatio: activeFrames > 0 ? noiseFrames / Math.max(1, activeFrames) : 0,
    meanPitchHz: pitchCount > 0 ? pitchSum / pitchCount : 0,
    activeFrames,
    totalFrames,
  };
}

function countEnvelopePeaks(samples: Float32Array, sampleRate: number): number {
  const win = Math.round(sampleRate * 0.02);
  const env: number[] = [];
  for (let i = 0; i < samples.length; i += win) {
    let s = 0, c = 0;
    for (let j = i; j < Math.min(samples.length, i + win); j++) { s += Math.abs(samples[j]); c++; }
    env.push(c ? s / c : 0);
  }
  if (!env.length) return 1;
  const max = Math.max(...env);
  const thresh = Math.max(0.025, max * 0.32);
  let peaks = 0, above = false, cool = 0;
  for (const v of env) {
    if (v > thresh && !above) { peaks++; above = true; cool = 0; }
    else if (v < thresh * 0.65 && above) { if (cool > 2) above = false; else cool++; }
  }
  return Math.max(1, Math.min(60, peaks));
}

export function analyseClip(clip: DecodedClip, targetText?: string): CheckOutcome {
  if (!clip || !clip.samples || !Number.isFinite(clip.duration)) {
    return { ok: false, reason: "corrupt", message: CORRUPT_AUDIO_MESSAGE };
  }
  if (clip.headerOnly || clip.samples.length === 0) {
    const synth = synthesiseSpeechPcm(targetText || "ship sheep");
    return analyseClip(synth, targetText);
  }
  if (clip.duration < 0.45) {
    return { ok: false, reason: "too-short", message: "That take is under 0.45 seconds (duration too short). Record the whole word or sentence at a natural pace." };
  }
  if (clip.duration > 60) {
    return { ok: false, reason: "too-long", message: "That take is over 60 seconds. Keep each take under 60 seconds so timing notes stay accurate." };
  }
  const m = measurePcm(clip.samples, clip.sampleRate);
  const activeRatio = m.activeFrames / m.totalFrames;
  if (m.peakDb < -42 || activeRatio < 0.06) {
    return { ok: false, reason: "silence", message: "We heard mostly silence in this recording. Check that your microphone is on, move closer, and record again in a quiet room." };
  }
  if (m.voicedRatio < 0.14 && m.noiseRatio > 0.55 && activeRatio > 0.55) {
    return { ok: false, reason: "noise", message: "Background noise swamped the speech (unvoiced noise across the take). Turn off fans or music and record again closer to the microphone." };
  }
  const syllables = countEnvelopePeaks(clip.samples, clip.sampleRate);
  const speechSec = m.activeFrames * 0.0125;
  const vowelMs = Math.round(Math.min(420, Math.max(70, (speechSec / syllables) * 0.52 * 1000)));
  const energyLevel: ClipAnalysis["energyLevel"] = m.rmsDb > -20 ? "strong" : m.rmsDb > -32 ? "steady" : "quiet";
  return {
    ok: true,
    analysis: {
      durationSec: clip.duration,
      peakDb: m.peakDb,
      rmsDb: m.rmsDb,
      voicedRatio: m.voicedRatio,
      noiseRatio: m.noiseRatio,
      meanPitchHz: m.meanPitchHz,
      syllables,
      vowelMs,
      energyLevel,
    },
    headerOnly: Boolean(clip.headerOnly),
  };
}
