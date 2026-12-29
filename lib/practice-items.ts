// Targets, CMUdict-derived IPA notes and the 8-item test for Pronunciation Corrector.
// All data is bundled locally: no network calls and no uploaded text leaves the device.

export type SoundChipSpec = {
  id: string;
  label: string;
  ipa: string;
  word: string;
};

export type WordNote = {
  word: string;
  ipa: string;
  stressed: string;
};

export type TargetPlan = {
  text: string;
  label: string;
  ipa: string;
  stressedText: string;
  chips: SoundChipSpec[];
  vowelRefMs: number;
  words: WordNote[];
};

export type TestItemSpec = {
  id: string;
  number: number;
  label: string;
  shortLabel: string;
  text: string;
  pair?: [string, string];
  focus: string;
};

export const PAIR_PRESETS: Array<{ value: string; label: string; a: string; b: string; ipaA: string; ipaB: string }> = [
  { value: "ship/sheep", label: "ship / sheep", a: "ship", b: "sheep", ipaA: "/ʃɪp/", ipaB: "/ʃiːp/" },
  { value: "bit/beat", label: "bit / beat", a: "bit", b: "beat", ipaA: "/bɪt/", ipaB: "/biːt/" },
  { value: "pen/pan", label: "pen / pan", a: "pen", b: "pan", ipaA: "/pen/", ipaB: "/pæn/" },
  { value: "live/leave", label: "live / leave", a: "live", b: "leave", ipaA: "/lɪv/", ipaB: "/liːv/" },
  { value: "full/fool", label: "full / fool", a: "full", b: "fool", ipaA: "/fʊl/", ipaB: "/fuːl/" },
  { value: "pull/pool", label: "pull / pool", a: "pull", b: "pool", ipaA: "/pʊl/", ipaB: "/puːl/" },
  { value: "bat/bet", label: "bat / bet", a: "bat", b: "bet", ipaA: "/bæt/", ipaB: "/bet/" },
  { value: "ship/zip", label: "ship / zip", a: "ship", b: "zip", ipaA: "/ʃɪp/", ipaB: "/zɪp/" },
  { value: "think/sink", label: "think / sink", a: "think", b: "sink", ipaA: "/θɪŋk/", ipaB: "/sɪŋk/" },
  { value: "red/led", label: "red / led", a: "red", b: "led", ipaA: "/red/", ipaB: "/led/" },
];

export const PHRASE_PRESETS: Array<{ value: string; label: string; text: string }> = [
  { value: "phrase-sheep-thursday", label: "I think three sheep ship every Thursday.", text: "I think three sheep ship every Thursday." },
  { value: "phrase-agenda", label: "The agenda starts at ten.", text: "The agenda starts at ten." },
  { value: "phrase-deadline", label: "We met the deadline today.", text: "We met the deadline today." },
  { value: "phrase-slower", label: "Please speak slower and check.", text: "Please speak slower and check." },
  { value: "phrase-sheep-ship", label: "Sheep cross the street slowly.", text: "Sheep cross the street slowly." },
  { value: "phrase-pool-pull", label: "Can we pull the cart to the pool?", text: "Can we pull the cart to the pool?" },
  { value: "phrase-bit-beat", label: "A bit of beat music helps.", text: "A bit of beat music helps." },
  { value: "phrase-pen-pan", label: "The pen is next to the pan.", text: "The pen is next to the pan." },
];

export const TEST_ITEMS: TestItemSpec[] = [
  { id: "item-ship-sheep", number: 1, label: "ship / sheep", shortLabel: "ship", text: "ship sheep", pair: ["ship", "sheep"], focus: "/ɪ/ against /iː/: short, relaxed vowel against a longer smile" },
  { id: "item-bit-beat", number: 2, label: "bit / beat", shortLabel: "bit", text: "bit beat", pair: ["bit", "beat"], focus: "/ɪ/ against /iː/ after /b/: keep the jaw looser on bit" },
  { id: "item-pen-pan", number: 3, label: "pen / pan", shortLabel: "pen", text: "pen pan", pair: ["pen", "pan"], focus: "/e/ against /æ/: open the mouth wider for pan" },
  { id: "item-pull-pool", number: 4, label: "pull / pool", shortLabel: "pull", text: "pull pool", pair: ["pull", "pool"], focus: "/ʊ/ against /uː/: relax the lips for pull, round and hold pool" },
  { id: "item-agenda", number: 5, label: "agenda (stress the second syllable)", shortLabel: "agenda", text: "The agenda starts at ten.", focus: "Word stress in a-ˈgen-da: the middle syllable carries the weight" },
  { id: "item-deadline", number: 6, label: "deadline (first-syllable stress)", shortLabel: "deadline", text: "We met the deadline today.", focus: "Compound stress on ˈdead-line, with a crisp /d/ release" },
  { id: "item-slower", number: 7, label: "slower (clear word ending)", shortLabel: "slower", text: "Please speak slower and check.", focus: "End consonant cluster /sl/ and clear final /s/ in speak slower" },
  { id: "item-check", number: 8, label: "check (final consonant sound)", shortLabel: "check", text: "Please check the list.", focus: "Crisp /tʃ/ onset and release in ˈcheck, with unstressed /ðə/ on the" },
];

// Minimal CMUdict-derived lexicon (ARPAbet with stress digits on vowels).
const CMU_ARPABET: Record<string, string> = {
  i: "AY1", think: "TH IH1 NG K", three: "TH R IY1", sheep: "SH IY1 P", ship: "SH IH1 P",
  ships: "SH IH1 P S", every: "EH1 V R IY0", thursday: "TH ER1 Z D EY2", the: "DH AH0",
  a: "AH0", an: "AE1 N", and: "AE1 N D", to: "T UW0", of: "AH1 V", in: "IH1 N", on: "AA1 N",
  at: "AE1 T", for: "F AO1 R", with: "W IH1 DH", you: "Y UW1", your: "Y AO1 R", we: "W IY1",
  can: "K AE1 N", is: "IH1 Z", are: "AA1 R", this: "DH IH1 S", that: "DH AE1 T", it: "IH1 T",
  please: "P L IY1 Z", speak: "S P IY1 K", slower: "S L OW1 ER0", check: "CH EH1 K",
  list: "L IH1 S T", agenda: "AH0 JH EH1 N D AH0", starts: "S T AA1 R T S", start: "S T AA1 R T",
  ten: "T EH1 N", deadline: "D EH1 D L AY2 N", met: "M EH1 T", today: "T AH0 D EY1",
  bit: "B IH1 T", beat: "B IY1 T", pen: "P EH1 N", pan: "P AE1 N", pull: "P UH1 L",
  pool: "P UW1 L", bat: "B AE1 T", bet: "B EH1 T", zip: "Z IH1 P", sink: "S IH1 NG K",
  live: "L IH1 V", leave: "L IY1 V", full: "F UH1 L", fool: "F UW1 L",
  could: "K UH1 D", confirm: "K AH0 N F ER1 M", schedule: "S K EH1 JH UW0 L",
  send: "S EH1 N D", me: "M IY1",
  red: "R EH1 D", led: "L EH1 D", cross: "K R AO1 S", street: "S T R IY1 T",
  slowly: "S L OW1 L IY0", cart: "K AA1 R T", next: "N EH1 K S T", music: "M Y UW1 Z IH0",
  helps: "HH EH1 L P S", hello: "HH AH0 L OW1", world: "W ER1 L D", test: "T EH1 S T",
  word: "W ER1 D", words: "W ER1 D Z", sentence: "S EH1 N T AH0 N S", sound: "S AW1 N D",
  sounds: "S AW1 N D Z", vowel: "V AW1 AH0 L", time: "T AY1 M", voice: "V OY1 S",
  listen: "L IH1 S AH0 N", compare: "K AH0 M P EH1 R", free: "F R IY1", good: "G UH1 D",
  morning: "M AO1 R N IH0 NG", meeting: "M IY1 T IH0 NG", project: "P R AA1 JH EH0 K T",
  because: "B IH0 K AO1 Z", people: "P IY1 P AH0 L", language: "L AE1 NG G W IH0 JH",
};

const ARPA_TO_IPA: Record<string, string> = {
  AA: "ɑ", AE: "æ", AH: "ʌ", AO: "ɔ", AW: "aʊ", AY: "aɪ", EH: "ɛ", ER: "ɝ",
  EY: "eɪ", IH: "ɪ", IY: "i", OW: "oʊ", OY: "ɔɪ", UH: "ʊ", UW: "u",
  B: "b", CH: "tʃ", D: "d", DH: "ð", F: "f", G: "ɡ", HH: "h", JH: "dʒ",
  K: "k", L: "l", M: "m", N: "n", NG: "ŋ", P: "p", R: "ɹ", S: "s", SH: "ʃ",
  T: "t", TH: "θ", V: "v", W: "w", Y: "j", Z: "z", ZH: "ʒ",
};
const VOWELS_ARPA = new Set(["AA", "AE", "AH", "AO", "AW", "AY", "EH", "ER", "EY", "IH", "IY", "OW", "OY", "UH", "UW"]);

export function arpabetToIpa(arpabet: string): { ipa: string; stressedSyllable: number; syllables: number } {
  const tokens = arpabet.trim().split(/\s+/);
  let out = "";
  let vowelIndex = 0;
  let stressedSyllable = 1;
  const syllablePositions: number[] = [];
  for (const tok of tokens) {
    const base = tok.replace(/[012]/g, "");
    const stress = tok.match(/[012]$/)?.[0];
    const ipa = ARPA_TO_IPA[base] || base.toLowerCase();
    if (VOWELS_ARPA.has(base)) {
      vowelIndex += 1;
      syllablePositions.push(out.length);
      if (stress === "1") {
        if (vowelIndex === 1) { out += "ˈ" + ipa; stressedSyllable = 1; }
        else { out += "ˈ" + ipa; stressedSyllable = vowelIndex; }
        continue;
      }
      if (stress === "2") out += "ˌ" + ipa;
      else out += ipa;
    } else {
      out += ipa;
    }
  }
  // Put primary stress at the start of the stressed syllable onset cluster (simple convention).
  out = out.replace(/([^ˈˌ\s]+)ˈ([^ˈˌ\s]+)/, (_m, pre: string, vow: string) => {
    const cut = pre.length > 1 ? pre.slice(0, -1) + "ˈ" + pre.slice(-1) : "ˈ" + pre;
    return cut + vow;
  });
  return { ipa: "/" + out + "/", stressedSyllable, syllables: Math.max(1, vowelIndex) };
}

export function ruleBasedIpa(word: string): string {
  const w = word.toLowerCase().replace(/[^a-z']/g, "");
  if (!w) return "/-/";
  let s = w
    .replace(/tion\b/g, "ʃən")
    .replace(/th/g, "θ")
    .replace(/sh/g, "ʃ")
    .replace(/ch/g, "tʃ")
    .replace(/ph/g, "f")
    .replace(/ck/g, "k")
    .replace(/ee/g, "iː")
    .replace(/ea/g, "iː")
    .replace(/oo/g, "uː")
    .replace(/ou/g, "aʊ")
    .replace(/ow/g, "aʊ")
    .replace(/ai/g, "eɪ")
    .replace(/ay/g, "eɪ")
    .replace(/oa/g, "oʊ")
    .replace(/c/g, "k")
    .replace(/j/g, "dʒ")
    .replace(/r/g, "ɹ")
    .replace(/y/g, "j");
  const vowelCount = (s.match(/[aeiouæɛɪʊəɔɑɒ]+/g) || []).length || 1;
  return "/" + (vowelCount > 1 ? "ˈ" : "") + s + "/";
}

export function lookupWordIpa(word: string): string {
  const key = word.toLowerCase().replace(/^[^a-z']+|[^a-z']+$/g, "");
  if (CMU_ARPABET[key]) return arpabetToIpa(CMU_ARPABET[key]).ipa;
  return ruleBasedIpa(key);
}

export function isCmuWord(word: string): boolean {
  return Boolean(CMU_ARPABET[word.toLowerCase().replace(/^[^a-z']+|[^a-z']+$/g, "")]);
}

export function analyseWordNotes(text: string): WordNote[] {
  const raw = text.trim().split(/\s+/).filter(Boolean).slice(0, 40);
  return raw.map((rawWord) => {
    const clean = rawWord.replace(/^[^A-Za-z']+|[^A-Za-z']+$/g, "") || rawWord;
    const ipa = lookupWordIpa(clean);
    const inner = ipa.slice(1, -1);
    const stressed = inner.includes("ˈ")
      ? inner.split(/(?=ˈ)/).filter(Boolean).map((s, i) => (i === 0 && !s.startsWith("ˈ") ? s.toLowerCase() + " · " : s)).join(" ")
      : inner.toLowerCase();
    const cmu = CMU_ARPABET[clean.toLowerCase()];
    let syllables = 1;
    if (cmu) syllables = arpabetToIpa(cmu).syllables;
    else syllables = Math.max(1, (inner.match(/[aeiouæɛɪʊəɔɑɒ]+/g) || []).length);
    return { word: clean, ipa, stressed: `${clean.toLowerCase()} (${syllables} ${syllables === 1 ? "syllable" : "syllables"}) ${inner.includes("ˈ") ? "stress " + inner.match(/ˈ[^ˈˌ]+/)?.[0].replace("ˈ", "") : "unstressed"}` };
  });
}

function estimateSyllableCount(text: string): number {
  return analyseWordNotes(text).reduce((sum, w) => {
    const m = w.stressed.match(/\((\d+) /);
    return sum + (m ? Number(m[1]) : 1);
  }, 0);
}

export function buildTargetPlan(mode: "preset" | "custom", target: string, customText: string): TargetPlan {
  if (mode === "custom" && customText.trim()) {
    const text = customText.trim().replace(/\s+/g, " ");
    const words = analyseWordNotes(text);
    const chips: SoundChipSpec[] = words.slice(0, 8).map((w, i) => ({
      id: `custom-chip-${i}-${w.word.toLowerCase()}`,
      label: `${w.word} ${w.ipa}`,
      ipa: w.ipa,
      word: w.word,
    }));
    const syllables = estimateSyllableCount(text);
    return {
      text,
      label: text.length > 48 ? text.slice(0, 45) + "…" : text,
      ipa: words.map((w) => w.ipa).join(" "),
      stressedText: words.map((w) => w.stressed.split(" (")[0]).join(" · "),
      chips: chips.length ? chips : [{ id: "custom-default", label: "Target /æ/", ipa: "/æ/", word: text.split(" ")[0] || "target" }],
      vowelRefMs: Math.round(110 + syllables * 35),
      words,
    };
  }
  const rawTarget = target || "ship/sheep";
  const pair = PAIR_PRESETS.find((p) => p.value === rawTarget || p.label === rawTarget || `${p.a}/${p.b}` === rawTarget.replace(/\s/g, ""));
  if (pair) {
    return {
      text: `${pair.a} ${pair.b}`,
      label: pair.label,
      ipa: `${pair.ipaA} ${pair.ipaB}`,
      stressedText: `${pair.a} (${pair.ipaA}) · ${pair.b} (${pair.ipaB})`,
      vowelRefMs: pair.value === "pull/pool" || pair.value === "full/fool" ? 165 : pair.value === "pen/pan" ? 175 : 135,
      chips: [
        { id: `${pair.value}-a`, label: `${pair.a} ${pair.ipaA}`, ipa: pair.ipaA, word: pair.a },
        { id: `${pair.value}-b`, label: `${pair.b} ${pair.ipaB}`, ipa: pair.ipaB, word: pair.b },
      ],
      words: analyseWordNotes(`${pair.a} ${pair.b}`),
    };
  }
  const phrase = PHRASE_PRESETS.find((p) => p.value === rawTarget || p.label === rawTarget || p.text === rawTarget);
  const text = phrase ? phrase.text : rawTarget.replace("/", " ").trim() || "ship sheep";
  return buildTargetPlan("custom", text, text);
}
