import { GoogleGenAI, Type } from '@google/genai';
import { analyzeVaderId } from './vader-id';
import type { SentimentType } from '@/types/database';

export type IngestEmotion = 'marah' | 'senang' | 'kecewa' | 'informatif' | 'sarkasme';

export interface GeminiAnalyzedItem {
  index: number;
  sentiment: SentimentType;
  sentiment_score: number;
  emotion: IngestEmotion;
  target_users: string[];
  topic_cluster: string;
  entity_opd: string | null;
  entity_official: string | null;
  region_kabupaten: string | null;
  is_crisis_potential: boolean;
  crisis_analysis: string | null;
}

export interface EnrichmentOptions {
  opdMasterList?: string[];
  regionMasterList?: string[];
}

const DEFAULT_OPD_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\bdiskominfo(?:ss)?\b/i, label: 'DiskominfoSS' },
  { pattern: /\bsekretariat\s+dprd\b|\bsetwan\b/i, label: 'Sekretariat DPRD' },
  { pattern: /\bbapperida\b|\bbappeda\b/i, label: 'Bapperida' },
  { pattern: /\b(?:dinas\s+perhubungan|dishub|kemenhub)\b/i, label: 'Dinas Perhubungan' },
  { pattern: /\b(?:dinas\s+pupr|pupr|dinas\s+pekerjaan\s+umum)\b/i, label: 'Dinas PUPR' },
  { pattern: /\b(?:dinas\s+kesehatan|dinkes|bpjs)\b/i, label: 'Dinas Kesehatan' },
  { pattern: /\b(?:bapenda|dispenda|dinas\s+pendapatan)\b/i, label: 'Bapenda' },
  { pattern: /\b(?:bpbd|basarnas)\b/i, label: 'BPBD' },
  { pattern: /\b(?:dinas\s+pendidikan|disdik)\b/i, label: 'Dinas Pendidikan' },
  { pattern: /\b(?:dinas\s+sosial|dinsos)\b/i, label: 'Dinas Sosial' },
  { pattern: /\b(?:satpol\s+pp|pol\s+pp)\b/i, label: 'Satpol PP' },
  { pattern: /\b(?:ombudsman|kpk|bpk)\b/i, label: 'Ombudsman / Pengawas' },
];

const DEFAULT_OFFICIAL_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\bsri\s+sultan\b|\bgubernur\b/i, label: 'Gubernur / Kepala Daerah' },
  { pattern: /\bwakil\s+gubernur\b|\bwagub\b/i, label: 'Wakil Gubernur' },
  { pattern: /\bsekda\b|\bsekretaris\s+daerah\b/i, label: 'Sekretaris Daerah' },
  { pattern: /\bketua\s+dprd\b/i, label: 'Ketua DPRD' },
  { pattern: /\bkepala\s+diskominfo(?:ss)?\b/i, label: 'Kepala DiskominfoSS' },
  { pattern: /\bkepala\s+dinas\s+perhubungan\b|\bkadishub\b/i, label: 'Kepala Dinas Perhubungan' },
  { pattern: /\bkepala\s+bapperida\b|\bkepala\s+bappeda\b/i, label: 'Kepala Bapperida' },
  { pattern: /\bwalikota\b|\bwali\s+kota\b/i, label: 'Wali Kota' },
  { pattern: /\bbupati\b/i, label: 'Bupati' },
  { pattern: /\bmenteri\b|\bmenhub\b|\bmenkeu\b|\bmenkomdigi\b/i, label: 'Menteri Terkait' },
];

const DEFAULT_KABUPATEN_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\b(?:kota\s+)?yogyakarta\b|\bjogja\b/i, label: 'Kota Yogyakarta' },
  { pattern: /\bsleman\b/i, label: 'Kabupaten Sleman' },
  { pattern: /\bbantul\b/i, label: 'Kabupaten Bantul' },
  { pattern: /\bkulon\s*progo\b/i, label: 'Kabupaten Kulon Progo' },
  { pattern: /\bgunungkidul\b|\bgunung\s+kidul\b/i, label: 'Kabupaten Gunungkidul' },
  { pattern: /\bjakarta\b|\bjabodetabek\b/i, label: 'DKI Jakarta' },
  { pattern: /\bbandung\b/i, label: 'Kota Bandung' },
  { pattern: /\bsurabaya\b/i, label: 'Kota Surabaya' },
  { pattern: /\bsemarang\b/i, label: 'Kota Semarang' },
  { pattern: /\bpalembang\b/i, label: 'Kota Palembang' },
  { pattern: /\bmedan\b/i, label: 'Kota Medan' },
  { pattern: /\bmakassar\b/i, label: 'Kota Makassar' },
];

export function extractMentionHandles(text: string): string[] {
  const matches = text.match(/@([a-zA-Z0-9_.]{2,32})/g) || [];
  return Array.from(new Set(matches.map((m) => m.slice(1).toLowerCase())));
}

function mapVaderEmotionToIndonesian(emotion: string, sentiment: SentimentType): IngestEmotion {
  if (emotion === 'anger') return 'marah';
  if (emotion === 'sarcasm') return 'sarkasme';
  if (emotion === 'disappointment' || emotion === 'frustration' || emotion === 'concern') {
    return 'kecewa';
  }
  if (emotion === 'joy' || emotion === 'hope' || emotion === 'trust' || emotion === 'optimism') {
    return 'senang';
  }
  if (sentiment === 'negative') return 'kecewa';
  if (sentiment === 'positive') return 'senang';
  return 'informatif';
}

function normalizeNullableString(val?: string | null): string | null {
  if (!val) return null;
  const trimmed = val.trim();
  if (!trimmed || /^(null|none|n\/a|-|tidak ada)$/i.test(trimmed)) return null;
  return trimmed;
}

export function extractIndonesianEnrichment(
  text: string,
  sentiment: SentimentType,
  compound: number,
  options?: EnrichmentOptions
): {
  topic_cluster: string;
  entity_opd: string | null;
  entity_official: string | null;
  region_kabupaten: string | null;
  is_crisis_potential: boolean;
  crisis_analysis: string | null;
} {
  const lower = text.toLowerCase();

  // 1. OPD Detection (check project master list first, then defaults)
  let entity_opd: string | null = null;
  if (options?.opdMasterList?.length) {
    for (const opd of options.opdMasterList) {
      if (opd && lower.includes(opd.toLowerCase())) {
        entity_opd = opd;
        break;
      }
    }
  }
  if (!entity_opd) {
    for (const { pattern, label } of DEFAULT_OPD_PATTERNS) {
      if (pattern.test(text)) {
        entity_opd = label;
        break;
      }
    }
  }

  // 2. Official Detection
  let entity_official: string | null = null;
  for (const { pattern, label } of DEFAULT_OFFICIAL_PATTERNS) {
    if (pattern.test(text)) {
      entity_official = label;
      break;
    }
  }

  // 3. Kabupaten/Kota Detection
  let region_kabupaten: string | null = null;
  if (options?.regionMasterList?.length) {
    for (const reg of options.regionMasterList) {
      if (reg && lower.includes(reg.toLowerCase())) {
        region_kabupaten = reg;
        break;
      }
    }
  }
  if (!region_kabupaten) {
    for (const { pattern, label } of DEFAULT_KABUPATEN_PATTERNS) {
      if (pattern.test(text)) {
        region_kabupaten = label;
        break;
      }
    }
  }

  // 4. Topic Cluster (1 concise sentence / cluster label)
  let topic_cluster = 'Diskusi umum layanan publik & kebijakan daerah';
  if (/transportasi|bus|krl|transjakarta|halte|macet|komuter/i.test(lower)) {
    topic_cluster = 'Evaluasi integrasi tarif & layanan transportasi publik';
  } else if (/subsidi|ev|kendaraan listrik|spklu|motor listrik/i.test(lower)) {
    topic_cluster = 'Implementasi subsidi kendaraan listrik & infrastruktur SPKLU';
  } else if (/pajak|umkm|tarif|biaya admin|pungli/i.test(lower)) {
    topic_cluster = 'Polemik kebijakan pajak digital & beban pelaku UMKM';
  } else if (/server|down|error|antrean|aplikasi|digital|qris/i.test(lower)) {
    topic_cluster = 'Keandalan sistem digital & gangguan antrean layanan publik';
  } else if (/banjir|longsor|bencana|darurat|demo|unjuk rasa|protes|korupsi|kriminal/i.test(lower)) {
    topic_cluster = 'Isu darurat publik, unjuk rasa & pengawasan tata kelola';
  } else if (/dprd|rapat|anggaran|apbn|apbd|regulasi/i.test(lower)) {
    topic_cluster = 'Pembahasan anggaran, regulasi & pengawasan legislatif';
  } else {
    const cleanSnippet = text
      .replace(/https?:\/\/\S+/g, '')
      .replace(/[#@]\S+/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (cleanSnippet.length > 12) {
      topic_cluster =
        cleanSnippet.length > 68 ? `${cleanSnippet.slice(0, 65)}...` : cleanSnippet;
    }
  }

  // 5. Crisis Detection
  const crisisTrigger =
    /(demo|unjuk rasa|protes keras|tolak|korupsi|korup|pungli|bobrok|hancur|mencekik|banjir|bencana|kriminal|darurat|server down|error terus|phk|krisis)/i.test(
      lower
    );
  const is_crisis_potential =
    (sentiment === 'negative' && compound <= -0.35) ||
    (crisisTrigger && sentiment !== 'positive');

  let crisis_analysis: string | null = null;
  if (is_crisis_potential) {
    const opdTarget = entity_opd || 'instansi teknis terkait';
    const regionCtx = region_kabupaten ? ` di wilayah ${region_kabupaten}` : '';
    crisis_analysis = `Narasi negatif terkait "${topic_cluster}"${regionCtx} berpotensi menurunkan kepercayaan publik terhadap ${opdTarget} apabila tidak segera ditangani. Pemerintah daerah disarankan merilis klarifikasi berbasis data operasional secara terbuka dalam 1x24 jam, membuka kanal aduan cepat, dan menggandeng juru bicara resmi untuk meredam eskalasi opini.`;
  }

  return {
    topic_cluster,
    entity_opd,
    entity_official,
    region_kabupaten,
    is_crisis_potential,
    crisis_analysis,
  };
}

function analyzeChunkWithVaderFallback(
  texts: string[],
  offset: number,
  options?: EnrichmentOptions
): GeminiAnalyzedItem[] {
  return texts.map((text, idx) => {
    const v = analyzeVaderId(text);
    const enriched = extractIndonesianEnrichment(text, v.sentiment, v.compound, options);
    return {
      index: offset + idx,
      sentiment: v.sentiment,
      sentiment_score: v.compound,
      emotion: mapVaderEmotionToIndonesian(v.emotion, v.sentiment),
      target_users: extractMentionHandles(text),
      ...enriched,
    };
  });
}

async function processGeminiChunk(
  ai: GoogleGenAI,
  slice: string[],
  offset: number,
  options?: EnrichmentOptions
): Promise<GeminiAnalyzedItem[]> {
  const numberedInput = slice.map((t, idx) => ({ index: offset + idx, text: t }));
  const opdHint = options?.opdMasterList?.length
    ? `Daftar master OPD referensi: ${options.opdMasterList.join(', ')}.`
    : 'Contoh OPD: DiskominfoSS, Sekretariat DPRD, Bapperida, Dinas Perhubungan, Dinas PUPR, Dinas Kesehatan, Bapenda, BPBD.';

  const prompt = `Anda adalah analis intelijen media sosial & pemerintahan Indonesia. Analisis setiap teks berikut dan kembalikan array JSON terstruktur.
Aturan:
- sentiment: "positive", "neutral", atau "negative".
- sentiment_score: angka float antara -1.0 sampai 1.0.
- emotion: pilih tepat satu dari: "marah", "senang", "kecewa", "informatif", "sarkasme".
- target_users: daftar username (tanpa simbol @) yang disebut/di-mention dalam teks jika ada.
- topic_cluster: ringkasan topik berita/postingan dalam 1 kalimat pendek (maks 10 kata) agar artikel serupa terkelompok otomatis.
- entity_opd: nama OPD/Dinas/Biro yang disebut dalam teks, atau string kosong "" jika tidak ada. ${opdHint}
- entity_official: nama/jabatan pejabat publik yang dikutip/disebut, atau string kosong "" jika tidak ada.
- region_kabupaten: nama kabupaten/kota yang disebut dalam teks, atau string kosong "" jika tidak ada.
- is_crisis_potential: boolean true jika memuat keluhan publik berat, bencana, kriminalitas menonjol, demonstrasi, atau kritik tajam terhadap pemerintah; selain itu false.
- crisis_analysis: jika is_crisis_potential=true, tulis 1 paragraf singkat analisis dampak reputasi dan rekomendasi mitigasi pemerintah daerah; jika false isi "".

Data teks:
${JSON.stringify(numberedInput)}`;

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: prompt,
    config: {
      temperature: 0.1,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            index: { type: Type.INTEGER },
            sentiment: {
              type: Type.STRING,
              enum: ['positive', 'neutral', 'negative'],
            },
            sentiment_score: { type: Type.NUMBER },
            emotion: {
              type: Type.STRING,
              enum: ['marah', 'senang', 'kecewa', 'informatif', 'sarkasme'],
            },
            target_users: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            topic_cluster: { type: Type.STRING },
            entity_opd: { type: Type.STRING },
            entity_official: { type: Type.STRING },
            region_kabupaten: { type: Type.STRING },
            is_crisis_potential: { type: Type.BOOLEAN },
            crisis_analysis: { type: Type.STRING },
          },
          required: [
            'index',
            'sentiment',
            'sentiment_score',
            'emotion',
            'target_users',
            'topic_cluster',
            'entity_opd',
            'entity_official',
            'region_kabupaten',
            'is_crisis_potential',
            'crisis_analysis',
          ],
        },
      },
    },
  });

  const rawText = response.text;
  if (!rawText) throw new Error('Gemini API mengembalikan respons kosong');

  const parsed = JSON.parse(rawText) as GeminiAnalyzedItem[];
  const chunkOut: GeminiAnalyzedItem[] = [];

  for (let i = 0; i < slice.length; i++) {
    const globalIndex = offset + i;
    const found = parsed.find((p) => p.index === globalIndex) || parsed[i];
    const regexTargets = extractMentionHandles(slice[i]);

    if (found) {
      const mergedTargets = Array.from(
        new Set([
          ...regexTargets,
          ...(found.target_users || []).map((u) => u.replace(/^@/, '').toLowerCase()),
        ])
      ).filter(Boolean);

      const fallbackExtra = extractIndonesianEnrichment(
        slice[i],
        found.sentiment,
        Number(found.sentiment_score) || 0,
        options
      );

      const isCrisis = Boolean(found.is_crisis_potential);
      const crisisText = isCrisis
        ? normalizeNullableString(found.crisis_analysis) || fallbackExtra.crisis_analysis
        : null;

      chunkOut.push({
        index: globalIndex,
        sentiment: found.sentiment,
        sentiment_score: Math.max(-1, Math.min(1, Number(found.sentiment_score) || 0)),
        emotion: found.emotion,
        target_users: mergedTargets,
        topic_cluster:
          normalizeNullableString(found.topic_cluster) || fallbackExtra.topic_cluster,
        entity_opd: normalizeNullableString(found.entity_opd) ?? fallbackExtra.entity_opd,
        entity_official:
          normalizeNullableString(found.entity_official) ?? fallbackExtra.entity_official,
        region_kabupaten:
          normalizeNullableString(found.region_kabupaten) ?? fallbackExtra.region_kabupaten,
        is_crisis_potential: isCrisis,
        crisis_analysis: crisisText,
      });
    } else {
      chunkOut.push(analyzeChunkWithVaderFallback([slice[i]], globalIndex, options)[0]);
    }
  }

  return chunkOut;
}

/**
 * Calls @google/genai (gemini-2.5-flash) in chunks of max 30 texts per request,
 * running up to 3 chunks in parallel via Promise.allSettled to prevent timeouts/rate limits.
 * Any failed chunk gracefully falls back to VADER-ID + Indonesian enrichment heuristics.
 */
export async function analyzeBatchWithGemini(
  texts: string[],
  options?: EnrichmentOptions
): Promise<{
  results: GeminiAnalyzedItem[];
  engine: 'gemini-2.5-flash' | 'vader-id-fallback' | 'hybrid-gemini-vader';
  warning?: string;
}> {
  if (texts.length === 0) {
    return { results: [], engine: 'vader-id-fallback' };
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.includes('your-gemini')) {
    return {
      results: analyzeChunkWithVaderFallback(texts, 0, options),
      engine: 'vader-id-fallback',
      warning: 'GEMINI_API_KEY belum diset; menggunakan mesin lokal VADER-ID.',
    };
  }

  const CHUNK_SIZE = 30;
  const MAX_PARALLEL = 3;
  const ai = new GoogleGenAI({ apiKey });

  const chunks: Array<{ offset: number; slice: string[] }> = [];
  for (let offset = 0; offset < texts.length; offset += CHUNK_SIZE) {
    chunks.push({ offset, slice: texts.slice(offset, offset + CHUNK_SIZE) });
  }

  const allResults: GeminiAnalyzedItem[] = new Array(texts.length);
  let succeededChunks = 0;
  let failedChunks = 0;
  let firstError: string | undefined;

  for (let waveStart = 0; waveStart < chunks.length; waveStart += MAX_PARALLEL) {
    const wave = chunks.slice(waveStart, waveStart + MAX_PARALLEL);
    const settled = await Promise.allSettled(
      wave.map((c) => processGeminiChunk(ai, c.slice, c.offset, options))
    );

    settled.forEach((outcome, idxInWave) => {
      const chunk = wave[idxInWave];
      if (outcome.status === 'fulfilled') {
        succeededChunks++;
        for (const item of outcome.value) {
          allResults[item.index] = item;
        }
      } else {
        failedChunks++;
        if (!firstError) {
          firstError =
            outcome.reason instanceof Error ? outcome.reason.message : 'Gemini chunk gagal';
        }
        const fallbackItems = analyzeChunkWithVaderFallback(chunk.slice, chunk.offset, options);
        for (const item of fallbackItems) {
          allResults[item.index] = item;
        }
      }
    });
  }

  const engine =
    succeededChunks === chunks.length
      ? 'gemini-2.5-flash'
      : succeededChunks > 0
        ? 'hybrid-gemini-vader'
        : 'vader-id-fallback';

  return {
    results: allResults,
    engine,
    warning: failedChunks > 0 ? firstError : undefined,
  };
}
