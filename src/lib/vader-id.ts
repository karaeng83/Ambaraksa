/**
 * VADER-ID: Indonesian + English Social Media Sentiment & Emotion Analyzer
 * Adapted from Hutto & Gilbert (2014) VADER (vaderSentiment-master)
 * with Indonesian slang, netizens' expressions, negation, boosters, and emoji lexicon.
 */

import type { SentimentType } from '@/types/database';

const B_INCR = 0.293;
const B_DECR = -0.293;
const C_INCR = 0.733;
const N_SCALAR = -0.74;

const NEGATIONS = new Set([
  'tidak', 'tak', 'bukan', 'gak', 'ga', 'nggak', 'enggak', 'gk', 'kagak',
  'belum', 'blm', 'kurang', 'jangan', 'anti', 'mustahil', 'tanpa', 'sulit',
  'not', 'no', 'never', 'none', 'neither', 'cannot', 'cant', "can't",
  'dont', "don't", 'didnt', "didn't", 'isnt', "isn't", 'wont', "won't",
]);

const BOOSTERS: Record<string, number> = {
  sangat: B_INCR,
  banget: B_INCR,
  bgt: B_INCR,
  amat: B_INCR,
  super: B_INCR,
  sekali: B_INCR,
  terlalu: B_INCR,
  benar: B_INCR,
  beneran: B_INCR,
  parah: B_INCR,
  ekstrem: B_INCR,
  luar: B_INCR,
  paling: B_INCR,
  makin: B_INCR,
  semakin: B_INCR,
  totally: B_INCR,
  very: B_INCR,
  extremely: B_INCR,
  really: B_INCR,
  agak: B_DECR,
  sedikit: B_DECR,
  dikit: B_DECR,
  lumayan: B_DECR,
  cukup: B_DECR,
  hampir: B_DECR,
  nyaris: B_DECR,
  somewhat: B_DECR,
  slightly: B_DECR,
};

// Indonesian + Social Media + English Valence Lexicon (-4.0 to +4.0)
const LEXICON: Record<string, number> = {
  // Positive ID
  bagus: 2.4,
  baik: 2.0,
  mantap: 2.8,
  mantul: 2.9,
  keren: 2.7,
  hebat: 2.8,
  luarbiasa: 3.2,
  solutif: 2.7,
  solusi: 1.9,
  transparan: 2.4,
  transparansi: 2.2,
  efektif: 2.3,
  efisien: 2.2,
  dukung: 2.3,
  mendukung: 2.3,
  setuju: 2.1,
  sepakat: 2.0,
  sukses: 2.8,
  berhasil: 2.6,
  maju: 2.1,
  kemajuan: 2.3,
  inovatif: 2.5,
  inovasi: 2.1,
  apresiasi: 2.6,
  mengapresiasi: 2.6,
  terbantu: 2.5,
  membantu: 2.2,
  nyaman: 2.4,
  aman: 2.2,
  lancar: 2.3,
  cepat: 1.9,
  murah: 1.8,
  terjangkau: 2.2,
  gratis: 2.1,
  untung: 2.0,
  menguntungkan: 2.3,
  sejahtera: 2.6,
  adil: 2.4,
  keadilan: 2.3,
  bersih: 2.0,
  jujur: 2.4,
  amanah: 2.7,
  terpercaya: 2.6,
  juara: 2.8,
  terbaik: 3.1,
  top: 2.2,
  gokil: 2.3,
  kece: 2.3,
  jos: 2.5,
  alhamdulillah: 2.4,
  syukur: 2.2,
  optimis: 2.3,
  harapan: 1.8,
  berharap: 1.5,
  positif: 2.2,
  stabil: 1.9,
  tumbuh: 1.8,
  naik: 0.9,
  meningkat: 1.6,
  ramah: 2.2,
  peduli: 2.1,
  cinta: 2.9,
  bangga: 2.7,
  salut: 2.6,
  puas: 2.5,
  memuaskan: 2.6,
  good: 1.9,
  great: 2.7,
  amazing: 3.0,
  love: 3.2,
  support: 2.0,
  excellent: 3.1,

  // Negative ID
  buruk: -2.6,
  jelek: -2.5,
  bobrok: -3.4,
  hancur: -3.2,
  rusak: -2.7,
  gagal: -2.9,
  kegagalan: -2.9,
  kecewa: -2.7,
  mengecewakan: -2.8,
  marah: -2.8,
  geram: -3.0,
  kesal: -2.4,
  sebel: -2.2,
  muak: -3.1,
  benci: -3.2,
  tolak: -2.6,
  menolak: -2.5,
  protes: -2.2,
  demo: -1.4,
  kritik: -1.3,
  mengkritik: -1.5,
  korupsi: -3.6,
  korup: -3.5,
  pungli: -3.3,
  mafia: -3.2,
  curang: -3.1,
  bohong: -3.0,
  nipu: -3.3,
  penipuan: -3.4,
  hoax: -3.1,
  hoaks: -3.1,
  fitnah: -3.0,
  buzzer: -2.2,
  propaganda: -2.4,
  gimmick: -1.9,
  pencitraan: -2.3,
  omong: -0.8,
  omdo: -2.5,
  ngaco: -2.7,
  ngawur: -2.8,
  kacau: -2.9,
  semrawut: -2.8,
  ribet: -2.2,
  susah: -2.1,
  sulit: -1.9,
  mahal: -2.1,
  cekik: -2.9,
  mencekik: -3.1,
  beban: -2.3,
  membebani: -2.6,
  rugi: -2.6,
  merugikan: -2.8,
  anjlok: -2.8,
  turun: -1.1,
  parah: -2.5,
  'parah banget': -3.1,
  macet: -2.3,
  lambat: -2.0,
  lelet: -2.3,
  lemot: -2.3,
  error: -2.2,
  down: -2.1,
  gangguan: -2.2,
  masalah: -1.9,
  krisis: -2.8,
  darurat: -2.1,
  bahaya: -2.5,
  ancaman: -2.4,
  takut: -2.2,
  khawatir: -2.0,
  cemas: -2.1,
  bingung: -1.5,
  sesat: -2.9,
  zalim: -3.3,
  dzalim: -3.3,
  tindas: -3.1,
  sengsara: -3.1,
  miskin: -2.2,
  phk: -2.8,
  pengangguran: -2.5,
  inflasi: -2.0,
  pajak: -0.9,
  'naik harga': -2.5,
  ampas: -2.9,
  zonk: -2.7,
  bad: -2.3,
  worst: -3.2,
  terrible: -3.1,
  scam: -3.3,
  fail: -2.6,
  hate: -3.1,
  angry: -2.6,
};

const EMOJI_LEXICON: Record<string, number> = {
  '🔥': 1.8,
  '👏': 2.3,
  '👍': 2.0,
  '❤️': 2.8,
  '💚': 2.5,
  '🙌': 2.4,
  '😊': 2.1,
  '🤩': 2.7,
  '💪': 2.2,
  '✅': 1.6,
  '😡': -3.0,
  '🤬': -3.4,
  '👎': -2.4,
  '😭': -2.2,
  '😢': -2.1,
  '💔': -2.6,
  '🤮': -3.1,
  '🤡': -2.5,
  '💩': -2.9,
  '⚠️': -1.4,
  '🚨': -1.6,
};

export interface VaderResult {
  compound: number;
  positive: number;
  neutral: number;
  negative: number;
  sentiment: SentimentType;
  emotion: string;
  matchedTerms: Array<{ term: string; valence: number }>;
}

function normalizeScore(score: number, alpha = 15): number {
  const norm = score / Math.sqrt(score * score + alpha);
  return Math.max(-1.0, Math.min(1.0, Number(norm.toFixed(4))));
}

function detectEmotion(compound: number, text: string): string {
  const lower = text.toLowerCase();
  if (/(🤡|pencitraan|omdo|gimmick|lucu sekali|hebat banget ya)/i.test(lower) && compound < -0.1) {
    return 'sarcasm';
  }
  if (/(marah|geram|muak|bobrok|korup|tolak|😡|🤬|hancur)/i.test(lower) && compound <= -0.25) {
    return 'anger';
  }
  if (/(kecewa|sedih|susah|mencekik|rugi|😭|😢|zonk|ampas)/i.test(lower) && compound <= -0.15) {
    return 'disappointment';
  }
  if (/(khawatir|cemas|takut|ancaman|krisis|waspada|bahaya|⚠️|🚨)/i.test(lower)) {
    return 'concern';
  }
  if (/(bangga|mantap|keren|hebat|terbaik|juara|🤩|❤️|👏|sukses)/i.test(lower) && compound >= 0.3) {
    return 'joy';
  }
  if (/(berharap|harapan|optimis|semoga|maju|solusi|solutif|dukung)/i.test(lower) && compound >= 0.1) {
    return 'hope';
  }
  if (/(aman|terpercaya|transparan|amanah|jujur|adil|setuju)/i.test(lower) && compound >= 0.15) {
    return 'trust';
  }
  if (compound >= 0.05) return 'optimism';
  if (compound <= -0.05) return 'frustration';
  return 'neutral';
}

export function analyzeVaderId(text: string): VaderResult {
  const rawTokens = text
    .replace(/([.,!?;:()[\]"])/g, ' $1 ')
    .split(/\s+/)
    .filter(Boolean);

  const sentiments: number[] = [];
  const matchedTerms: Array<{ term: string; valence: number }> = [];

  const nonPunctWords = rawTokens.filter((t) => /[a-zA-Z]/.test(t));
  const capsCount = nonPunctWords.filter((w) => w.length > 2 && w === w.toUpperCase()).length;
  const isAllCapDiff = capsCount > 0 && capsCount < nonPunctWords.length;

  for (let i = 0; i < rawTokens.length; i++) {
    const token = rawTokens[i];
    const clean = token.toLowerCase().replace(/^[@#.,!?]+|[.,!?]+$/g, '');

    // Check emoji valence directly
    let emojiValence = 0;
    for (const [emoji, score] of Object.entries(EMOJI_LEXICON)) {
      if (token.includes(emoji)) {
        emojiValence += score;
      }
    }
    if (emojiValence !== 0) {
      sentiments.push(emojiValence);
      matchedTerms.push({ term: token, valence: Number(emojiValence.toFixed(2)) });
    }

    if (!clean || BOOSTERS[clean] !== undefined) {
      sentiments.push(0);
      continue;
    }

    let valence = LEXICON[clean] ?? 0;
    if (valence === 0) {
      sentiments.push(0);
      continue;
    }

    // ALL CAPS boost (VADER C_INCR)
    if (isAllCapDiff && token.length > 2 && token === token.toUpperCase()) {
      valence += valence > 0 ? C_INCR : -C_INCR;
    }

    // Look back up to 3 words for boosters and negations
    for (let dist = 1; dist <= 3; dist++) {
      if (i - dist < 0) break;
      const prev = rawTokens[i - dist].toLowerCase().replace(/[^a-z0-9]/g, '');
      const scalarWeight = dist === 1 ? 1.0 : dist === 2 ? 0.95 : 0.9;

      if (BOOSTERS[prev] !== undefined) {
        const booster = BOOSTERS[prev] * scalarWeight;
        valence += valence > 0 ? booster : -booster;
      }

      if (NEGATIONS.has(prev)) {
        valence = valence * N_SCALAR;
      }
    }

    sentiments.push(valence);
    matchedTerms.push({ term: clean, valence: Number(valence.toFixed(2)) });
  }

  // Punctuation emphasis ('!' up to 4)
  const exclCount = Math.min(4, (text.match(/!/g) || []).length);
  const exclAmplifier = exclCount * 0.292;

  let sum = sentiments.reduce((acc, v) => acc + v, 0);
  if (sum > 0) sum += exclAmplifier;
  else if (sum < 0) sum -= exclAmplifier;

  const compound = normalizeScore(sum, 15);

  let posSum = 0;
  let negSum = 0;
  let neuCount = 0;
  for (const s of sentiments) {
    if (s > 0) posSum += s + 1;
    else if (s < 0) negSum += Math.abs(s) + 1;
    else neuCount += 1;
  }

  const total = posSum + negSum + neuCount || 1;
  const positive = Number((posSum / total).toFixed(3));
  const negative = Number((negSum / total).toFixed(3));
  const neutral = Number(Math.max(0, 1 - positive - negative).toFixed(3));

  let sentiment: SentimentType = 'neutral';
  if (compound >= 0.05) sentiment = 'positive';
  else if (compound <= -0.05) sentiment = 'negative';

  return {
    compound,
    positive,
    neutral,
    negative,
    sentiment,
    emotion: detectEmotion(compound, text),
    matchedTerms,
  };
}
