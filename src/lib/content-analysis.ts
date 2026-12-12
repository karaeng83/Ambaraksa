/**
 * Social Content Analysis Engine
 * Inspired by social-content-analysis-skill-main/codex/references/analysis-frameworks.md
 * Structures individual posts & aggregated discourse into actionable intelligence.
 */

import type { Mention } from '@/types/database';

export interface PostContentAnalysis {
  coreMessage: string;
  hookSignal: string;
  formatEstimate: string;
  audienceIntent: string;
  emotionalTrigger: string;
  commentThemeSignal: string;
  riskAndCaveats: string[];
  reusableIdeas: string[];
}

export function analyzeMentionContent(mention: Mention): PostContentAnalysis {
  const content = mention.content;
  const lower = content.toLowerCase();

  // Format estimation based on platform & markers
  let formatEstimate = 'Text Post / Opini';
  if (mention.platform === 'tiktok') formatEstimate = 'Short Video / Caption + Komentar';
  else if (mention.platform === 'youtube') formatEstimate = 'Video Long-Form / Komentar Publik';
  else if (mention.platform === 'instagram') formatEstimate = 'Carousel / Reels / Feed';
  else if (mention.platform === 'news') formatEstimate = 'Artikel Berita Daring';
  else if (content.includes('🧵') || content.length > 200) formatEstimate = 'Thread / Analisis Panjang';

  // Hook signal
  let hookSignal = 'Pernyataan langsung terkait isu utama';
  if (content.includes('?')) hookSignal = 'Pertanyaan retoris / memicu diskusi publik';
  else if (/(!|🚨|⚠️|BREAKING|VIRAL|PARAH)/i.test(content)) {
    hookSignal = 'Urgensi tinggi / penekanan emosional di awal kalimat';
  } else if (/(data|fakta|survei|riset|persen|%|\d{4})/i.test(lower)) {
    hookSignal = 'Bukti berbasis angka, data, atau klaim faktual';
  }

  // Audience & intent
  let audienceIntent = 'Warganet umum & pengamat isu publik';
  if (mention.platform === 'news') audienceIntent = 'Pembaca berita nasional & pengambil keputusan';
  else if (mention.is_bot_suspected) audienceIntent = 'Amplifikasi massal / pembentukan opini terkoordinasi';
  else if (mention.author_followers >= 50000) audienceIntent = 'Audiens luas / pengikut opini publik (KOL)';
  else if (/(pemerintah|kementerian|kebijakan|regulasi|dpr)/i.test(lower)) {
    audienceIntent = 'Masyarakat terdampak kebijakan & pemangku kepentingan';
  }

  // Comment theme signal
  let commentThemeSignal = 'Netral / Informatif';
  if (mention.sentiment === 'negative') {
    commentThemeSignal =
      mention.emotion === 'sarcasm'
        ? 'Sarkasme / sindiran publik'
        : mention.emotion === 'anger'
          ? 'Kritik keras & penolakan terbuka'
          : 'Keluhan / keberatan warga';
  } else if (mention.sentiment === 'positive') {
    commentThemeSignal = 'Dukungan, apresiasi, & testimoni positif';
  }

  // Risks & caveats
  const riskAndCaveats: string[] = [];
  if (mention.is_bot_suspected) {
    riskAndCaveats.push('Akun terindikasi bot/buzzer — metrik engagement berpotensi artifisial.');
  }
  if (mention.sentiment_score <= -0.45) {
    riskAndCaveats.push('Sentimen negatif kuat berpotensi memicu eskalasi krisis reputasi.');
  }
  if (mention.reach > 50000 && mention.sentiment === 'negative') {
    riskAndCaveats.push('Jangkauan (reach) tinggi dengan narasi negatif perlu respons klarifikasi cepat.');
  }
  if (riskAndCaveats.length === 0) {
    riskAndCaveats.push('Tidak ditemukan anomali koordinasi tinggi; tetap pantau konteks komentar.');
  }

  // Reusable ideas
  const reusableIdeas: string[] = [];
  if (mention.sentiment === 'negative') {
    reusableIdeas.push('Siapkan FAQ berbasis data transparan untuk menjawab keberatan spesifik di isu ini.');
    reusableIdeas.push('Ubah poin keluhan menjadi format infografis/carousel klarifikasi yang mudah dibagikan.');
  } else if (mention.sentiment === 'positive') {
    reusableIdeas.push('Amplifikasi testimoni/bukti lapangan serupa lewat kreator mikro dan short-video.');
  } else {
    reusableIdeas.push('Dorong diskusi edukatif berbasis angka agar audiens netral terdorong ke sentimen positif.');
  }

  return {
    coreMessage: content.length > 140 ? `${content.slice(0, 140)}...` : content,
    hookSignal,
    formatEstimate,
    audienceIntent,
    emotionalTrigger: `${mention.emotion} (VADER-ID score: ${mention.sentiment_score.toFixed(2)})`,
    commentThemeSignal,
    riskAndCaveats,
    reusableIdeas,
  };
}
