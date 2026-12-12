import type {
  Interaction,
  InteractionType,
  Mention,
  NationalBenchmark,
  PlatformType,
  Project,
  TargetAccount,
} from '@/types/database';
import { extractIndonesianEnrichment } from './gemini-ingest';
import { buildCompleteNationalBenchmarks } from './indonesia-benchmarks-master';
import { analyzeVaderId } from './vader-id';

// Deterministic UUID helper so both Supabase and Demo mode get valid RFC-4122 UUIDs
function makeUuid(prefix: string, index: number): string {
  const hex = index.toString(16).padStart(12, '0');
  return `${prefix}-0000-4000-8000-${hex}`;
}

interface AuthorTemplate {
  username: string;
  name: string;
  followers: number;
  isBot: boolean;
  defaultPlatform: PlatformType;
}

const AUTHORS: AuthorTemplate[] = [
  // Media & News Portals
  { username: 'kompascom', name: 'Kompas.com', followers: 8900000, isBot: false, defaultPlatform: 'news' },
  { username: 'tempodotco', name: 'Tempo.co', followers: 5200000, isBot: false, defaultPlatform: 'news' },
  { username: 'detikfinance', name: 'Detik Finance', followers: 3400000, isBot: false, defaultPlatform: 'news' },
  { username: 'cnbcindonesia', name: 'CNBC Indonesia', followers: 2800000, isBot: false, defaultPlatform: 'news' },
  { username: 'narasinewsroom', name: 'Narasi Newsroom', followers: 1950000, isBot: false, defaultPlatform: 'youtube' },

  // Policy Influencers & KOLs
  { username: 'analis_kebijakan', name: 'Dr. Hendra Wijaya', followers: 185000, isBot: false, defaultPlatform: 'x' },
  { username: 'ekonom_muda', name: 'Nadia Kusuma, M.Ec', followers: 142000, isBot: false, defaultPlatform: 'x' },
  { username: 'jakarta_commuter', name: 'Forum Komuter Nusantara', followers: 264000, isBot: false, defaultPlatform: 'instagram' },
  { username: 'techpolicy_id', name: 'Raka Pratama (Tech Policy)', followers: 98000, isBot: false, defaultPlatform: 'youtube' },
  { username: 'suara_konsumen', name: 'Aliansi Konsumen ID', followers: 112000, isBot: false, defaultPlatform: 'instagram' },
  { username: 'urban_mobility_id', name: 'Bima Mobility Review', followers: 76000, isBot: false, defaultPlatform: 'tiktok' },

  // Organic Netizens
  { username: 'budi_santoso92', name: 'Budi Santoso', followers: 1420, isBot: false, defaultPlatform: 'x' },
  { username: 'sari_puspita', name: 'Sari Puspita', followers: 2890, isBot: false, defaultPlatform: 'instagram' },
  { username: 'dimas_prasetyo', name: 'Dimas Prasetyo', followers: 840, isBot: false, defaultPlatform: 'tiktok' },
  { username: 'rina_marlina', name: 'Rina Marlina', followers: 3120, isBot: false, defaultPlatform: 'x' },
  { username: 'rizky_ramadhan', name: 'Rizky Ramadhan', followers: 1650, isBot: false, defaultPlatform: 'youtube' },
  { username: 'dewi_lestari_id', name: 'Dewi Lestari', followers: 4300, isBot: false, defaultPlatform: 'instagram' },
  { username: 'andi_maulana', name: 'Andi Maulana', followers: 910, isBot: false, defaultPlatform: 'x' },
  { username: 'putri_anggraini', name: 'Putri Anggraini', followers: 5200, isBot: false, defaultPlatform: 'tiktok' },
  { username: 'fajar_nugroho', name: 'Fajar Nugroho', followers: 1180, isBot: false, defaultPlatform: 'x' },
  { username: 'citra_wahyuni', name: 'Citra Wahyuni', followers: 2340, isBot: false, defaultPlatform: 'instagram' },

  // Suspected Buzzer / Coordinated Bot Cluster
  { username: 'suara_rakyat8821', name: 'Suara Rakyat Nusantara', followers: 128, isBot: true, defaultPlatform: 'x' },
  { username: 'fakta_indo4410', name: 'Fakta Publik 24Jam', followers: 94, isBot: true, defaultPlatform: 'x' },
  { username: 'netizen_kritis9912', name: 'Kritis Aktual', followers: 162, isBot: true, defaultPlatform: 'tiktok' },
  { username: 'info_viral7731', name: 'Info Viral Terkini', followers: 210, isBot: true, defaultPlatform: 'x' },
  { username: 'pantau_indo5523', name: 'Pantau Kebijakan ID', followers: 83, isBot: true, defaultPlatform: 'x' },
  { username: 'suara_publik6190', name: 'Suara Publik Resmi', followers: 145, isBot: true, defaultPlatform: 'instagram' },
];

interface PostTemplate {
  content: string;
  platform?: PlatformType;
  authorIndex: number;
  forceBot?: boolean;
}

const POSITIVE_POSTS: PostTemplate[] = [
  {
    authorIndex: 0,
    platform: 'news',
    content: 'Dinas Perhubungan & Gubernur laporkan integrasi tarif #TransportasiPublik di Kota Yogyakarta dan Kabupaten Sleman berhasil meningkatkan penumpang 28%. Solusi efektif tekan kemacetan.',
  },
  {
    authorIndex: 5,
    platform: 'x',
    content: 'Apresiasi langkah transparansi anggaran Bapperida & DiskominfoSS terkait #SubsidiEV dan #TransportasiPublik yang kini bisa dipantau publik real-time. Kebijakan solutif dan adil! 👏',
  },
  {
    authorIndex: 7,
    platform: 'instagram',
    content: 'Sejak sistem pembayaran QRIS terintegrasi di halte Kabupaten Bantul dan Kota Yogyakarta, perjalanan kerja jadi makin cepat, murah, dan nyaman banget! Mantap #TransportasiPublik 🚆💚',
  },
  {
    authorIndex: 10,
    platform: 'tiktok',
    content: 'Review jujur naik bus listrik koridor Sleman - Yogyakarta: adem, tepat waktu, tarif terjangkau! Ini kemajuan nyata Dinas Perhubungan buat warga 🔥👍 #SubsidiEV #TransportasiPublik',
  },
  {
    authorIndex: 12,
    platform: 'facebook',
    content: 'Alhamdulillah pengurusan izin usaha digital lewat portal DiskominfoSS di Kabupaten Sleman sekarang lancar dan transparan tanpa pungli. Sangat membantu UMKM lokal 💪 #EkonomiDigital',
  },
  {
    authorIndex: 8,
    platform: 'youtube',
    content: 'Bedah tuntas paparan Kepala Bapperida soal dampak insentif kendaraan listrik dan digitalisasi layanan publik: efisiensi logistik naik signifikan dan menguntungkan usaha kecil.',
  },
  {
    authorIndex: 14,
    platform: 'facebook',
    content: 'Setuju banget sama skema baru tarif terintegrasi di Kabupaten Kulon Progo, lumayan menghemat ongkos harian pelajar dan pekerja. Apresiasi buat Gubernur & Sekda 🙌',
  },
  {
    authorIndex: 16,
    platform: 'instagram',
    content: 'Keren sih aplikasi layanan publik DiskominfoSS versi terbaru, tampilannya bersih, cepat, dan aman. Terbukti makin terpercaya buat urus administrasi warga Kabupaten Bantul 😊',
  },
  {
    authorIndex: 6,
    platform: 'x',
    content: 'Data makro Bapperida & Kepala Dinas Perhubungan menunjukkan akselerasi #EkonomiDigital dorong pertumbuhan transaksi UMKM 19% YoY di Kota Surabaya dan Yogyakarta.',
  },
  {
    authorIndex: 19,
    platform: 'tiktok',
    content: 'Salut buat petugas Dinas Kesehatan dan Dishub di posko terpadu Gunungkidul yang ramah dan sigap bantu lansia. Fasilitas makin bagus dan nyaman banget ❤️ #LayananPublik',
  },
  {
    authorIndex: 2,
    platform: 'news',
    content: 'Sekretariat DPRD bersama Pemerintah Daerah perluas jangkauan SPKLU di Kabupaten Sleman, Bantul, dan Kota Bandung guna dukung percepatan #SubsidiEV yang lebih merata.',
  },
  {
    authorIndex: 11,
    platform: 'x',
    content: 'Awalnya ragu, tapi setelah coba layanan pengaduan DiskominfoSS ternyata responnya cepat dan tuntas 24 jam. Terbaik! 👍 #LayananPublik',
  },
];

const NEUTRAL_POSTS: PostTemplate[] = [
  {
    authorIndex: 1,
    platform: 'news',
    content: 'DPR dijadwalkan menggelar rapat dengar pendapat terkait evaluasi skema #SubsidiEV dan penyesuaian tarif #PajakDigital pada pekan depan.',
  },
  {
    authorIndex: 3,
    platform: 'news',
    content: 'Simak rincian lengkap syarat penerima insentif motor listrik dan skema pajak layanan digital yang berlaku mulai bulan ini di Indonesia.',
  },
  {
    authorIndex: 4,
    platform: 'youtube',
    content: 'Diskusi panel: Menimbang efektivitas #TransportasiPublik vs insentif kendaraan pribadi listrik dalam jangka panjang di kota besar.',
  },
  {
    authorIndex: 5,
    platform: 'x',
    content: 'Ada dua sisi dari wacana #PajakDigital: potensi penerimaan negara meningkat, namun pelaku platform perlu kejelasan aturan teknis pelaksanaannya.',
  },
  {
    authorIndex: 13,
    platform: 'tiktok',
    content: 'Ada yang sudah coba daftar subsidi motor listrik gelombang terbaru? Syarat NIK KTP-nya masih sama atau ada pembaruan sistem ya? #SubsidiEV',
  },
  {
    authorIndex: 15,
    platform: 'youtube',
    content: 'Perbandingan biaya operasional harian antara KRL, TransJakarta, dan kendaraan listrik pribadi di Jabodetabek tahun 2026.',
  },
  {
    authorIndex: 17,
    platform: 'x',
    content: 'Menunggu rilis resmi petunjuk teknis dari kementerian terkait aturan jam operasional angkutan pengumpan di kawasan penyangga. #TransportasiPublik',
  },
  {
    authorIndex: 9,
    platform: 'instagram',
    content: 'Berikut rangkuman jadwal penyesuaian tarif tol dan koridor bus aglomerasi yang akan diuji coba selama 14 hari ke depan. #LayananPublik',
  },
];

const NEGATIVE_POSTS: PostTemplate[] = [
  {
    authorIndex: 11,
    platform: 'x',
    content: 'Sistem antrean digital DiskominfoSS untuk #LayananPublik di Kota Yogyakarta error terus sejak pagi! Warga butuh solusi cepat bukan aplikasi server down yang bikin susah 😡 #Kecewa',
  },
  {
    authorIndex: 14,
    platform: 'facebook',
    content: 'Tarif naik tapi armada #TransportasiPublik Dinas Perhubungan di Kabupaten Sleman saat jam sibuk masih macet dan semrawut. Sangat mengecewakan dan membebani pekerja harian! 👎',
  },
  {
    authorIndex: 9,
    platform: 'instagram',
    content: 'Wacana kenaikan #PajakDigital oleh Bapenda ini mencekik pelaku UMKM daring di Kabupaten Bantul! Biaya admin platform sudah mahal, jangan ditambah beban yang merugikan rakyat 🚨',
  },
  {
    authorIndex: 18,
    platform: 'tiktok',
    content: 'Parah banget verifikasi #SubsidiEV di Kulon Progo ribet dan sering gagal unggah dokumen. Giliran butuh cepat malah zonk dan tidak transparan 😭',
  },
  {
    authorIndex: 1,
    platform: 'news',
    content: 'Ombudsman soroti lonjakan keluhan masyarakat terkait gangguan server #LayananPublik DiskominfoSS dan aksi protes warga menuntut perbaikan layanan di Kota Yogyakarta.',
  },
  {
    authorIndex: 15,
    platform: 'youtube',
    content: 'Banyak janji manis Ketua DPRD & Dinas PUPR soal integrasi #TransportasiPublik dan perbaikan jalan Gunungkidul tapi realisasi di lapangan masih kacau dan jadwal ngaco.',
  },
  {
    authorIndex: 20,
    platform: 'news',
    content: 'Aksi unjuk rasa pedagang dan pengemudi di depan Sekretariat DPRD soroti kebijakan pajak daerah yang dinilai mencekik daya beli masyarakat di masa krisis 💔 #PajakDigital',
  },
  {
    authorIndex: 6,
    platform: 'x',
    content: 'Risiko kebijakan #PajakDigital tanpa masa transisi adalah penurunan konsumsi rumah tangga. Sekretaris Daerah dan Bapperida jangan abaikan kritik ekonom dan UMKM.',
  },
  {
    authorIndex: 17,
    platform: 'facebook',
    content: 'Lagi-lagi pencitraan doang di media, giliran masyarakat Bantul protes soal antrean Dinas Kesehatan langsung bungkam. Jangan omdo terus! 🤡 #LayananPublik',
  },
  {
    authorIndex: 13,
    platform: 'news',
    content: 'BPBD dan warga Kabupaten Gunungkidul keluhkan keterlambatan distribusi bantuan serta dugaan pungli administrasi darurat di lapangan yang dinilai bobrok 🤬',
  },
];

const BUZZER_POSTS: PostTemplate[] = [
  {
    authorIndex: 21,
    platform: 'x',
    forceBot: true,
    content: 'TOLAK KEBIJAKAN GAGAL! @kompascom #PajakDigital hanya mencekik rakyat dan bukti sistem bobrok! Viralkan sekarang!! 😡🚨 #TolakPajakDigital',
  },
  {
    authorIndex: 22,
    platform: 'x',
    forceBot: true,
    content: 'TOLAK KEBIJAKAN GAGAL! @analis_kebijakan #PajakDigital hanya mencekik rakyat dan bukti sistem bobrok! Viralkan sekarang! 😡🚨 #TolakPajakDigital',
  },
  {
    authorIndex: 23,
    platform: 'tiktok',
    forceBot: true,
    content: 'Bongkar fakta bobrok #SubsidiEV cuma menguntungkan elit, rakyat kecil tetap susah dan tertindas! 🚨👎 #TolakPajakDigital',
  },
  {
    authorIndex: 24,
    platform: 'x',
    forceBot: true,
    content: 'TOLAK KEBIJAKAN GAGAL! #PajakDigital hanya mencekik rakyat dan bukti sistem bobrok! Viralkan sekarang juga!! 😡🚨 #TolakPajakDigital',
  },
  {
    authorIndex: 25,
    platform: 'x',
    forceBot: true,
    content: 'Geram lihat kebijakan ngawur yang bikin ekonomi anjlok dan PHK di mana-mana! Hentikan #PajakDigital sekarang juga! 😡 #TolakPajakDigital',
  },
  {
    authorIndex: 26,
    platform: 'instagram',
    forceBot: true,
    content: 'Rakyat menolak keras aturan yang membebani UMKM! Jangan cuma gimmick dan pencitraan di sosmed! 👎🤡 #TolakPajakDigital',
  },
];

export function generateIndonesianSeedBundle(): {
  projects: Project[];
  mentions: Mention[];
  interactions: Interaction[];
  targetAccounts: TargetAccount[];
  nationalBenchmarks: NationalBenchmark[];
} {
  const now = Date.now();
  const projectId = makeUuid('10000000', 1);
  const secondaryProjectId = makeUuid('10000000', 2);

  const projects: Project[] = [
    {
      id: projectId,
      name: 'Kebijakan Publik & Ekonomi Digital ID 2026',
      keywords: [
        'TransportasiPublik',
        'SubsidiEV',
        'PajakDigital',
        'LayananPublik',
        'EkonomiDigital',
      ],
      negative_keywords: ['TolakPajakDigital', 'korupsi', 'bobrok', 'omdo'],
      created_at: new Date(now - 15 * 24 * 60 * 60 * 1000).toISOString(),
    },
    {
      id: secondaryProjectId,
      name: 'Monitor Reputasi Layanan Transportasi Nasional',
      keywords: ['KRL', 'TransJakarta', 'BusListrik', 'QRIS'],
      negative_keywords: ['macet', 'error', 'terlambat'],
      created_at: new Date(now - 10 * 24 * 60 * 60 * 1000).toISOString(),
    },
  ];

  const mentions: Mention[] = [];
  const DAY_MS = 24 * 60 * 60 * 1000;

  // Build 150 mentions:
  // - 122 mentions spread across days 14..2 ago (~9-10/day, ~2.5 negative/day baseline)
  // - 28 mentions inside the last 24 hours with 18 negative mentions (triggering >30% negative spike alert!)
  for (let i = 0; i < 150; i++) {
    const isRecent24h = i >= 122;
    let template: PostTemplate;
    let publishedAtMs: number;

    if (!isRecent24h) {
      // Days 2..14 ago
      const dayOffset = 1 + (i % 13); // 1 to 13 days ago (actually > 24h)
      const hoursOffset = ((i * 3) % 22) + 1;
      publishedAtMs = now - dayOffset * DAY_MS - hoursOffset * 60 * 60 * 1000;

      // Distribution in baseline: ~45% positive, ~30% neutral, ~25% negative (incl few bots)
      const bucket = i % 20;
      if (bucket < 9) {
        template = POSITIVE_POSTS[i % POSITIVE_POSTS.length];
      } else if (bucket < 15) {
        template = NEUTRAL_POSTS[i % NEUTRAL_POSTS.length];
      } else if (bucket < 19) {
        template = NEGATIVE_POSTS[i % NEGATIVE_POSTS.length];
      } else {
        template = BUZZER_POSTS[i % BUZZER_POSTS.length];
      }
    } else {
      // Last 24h spike (28 mentions: 19 negative/buzzer, 5 neutral, 4 positive)
      const idxInWave = i - 122;
      const minutesAgo = 20 + idxInWave * 45; // spread within last ~21 hours
      publishedAtMs = now - minutesAgo * 60 * 1000;

      if (idxInWave < 10) {
        template = NEGATIVE_POSTS[idxInWave % NEGATIVE_POSTS.length];
      } else if (idxInWave < 19) {
        template = BUZZER_POSTS[idxInWave % BUZZER_POSTS.length];
      } else if (idxInWave < 24) {
        template = NEUTRAL_POSTS[idxInWave % NEUTRAL_POSTS.length];
      } else {
        template = POSITIVE_POSTS[idxInWave % POSITIVE_POSTS.length];
      }
    }

    const author = AUTHORS[template.authorIndex];
    const platform = template.platform ?? author.defaultPlatform;
    const vader = analyzeVaderId(template.content);

    // Slight realistic content variation for uniqueness
    const suffixNote =
      i % 7 === 0 && !template.forceBot
        ? ' [Pantauan lapangan]'
        : i % 11 === 0 && template.forceBot
          ? ` #SuaraWarga${(i % 9) + 1}`
          : '';
    const finalContent = `${template.content}${suffixNote}`;

    const reachMultiplier =
      platform === 'news'
        ? 0.04
        : author.isBot
          ? 2.8
          : author.followers > 100000
            ? 0.35
            : 1.6;
    const reach = Math.max(
      180,
      Math.round(author.followers * reachMultiplier + ((i * 7919) % 4500))
    );
    const engagementCount = Math.max(
      8,
      Math.round(reach * (author.isBot ? 0.065 : 0.032) + ((i * 37) % 120))
    );

    const urlBase: Record<PlatformType, string> = {
      x: `https://x.com/${author.username}/status/${189000000000 + i}`,
      instagram: `https://instagram.com/p/C9Ambaraksa${i}`,
      tiktok: `https://tiktok.com/@${author.username}/video/${741000000000 + i}`,
      youtube: `https://youtube.com/watch?v=amb_${1000 + i}`,
      facebook: `https://facebook.com/${author.username}/posts/${91000000 + i}`,
      news: `https://${author.username}.co.id/artikel/isu-publik-2026-${i}`,
    };

    const enriched = extractIndonesianEnrichment(finalContent, vader.sentiment, vader.compound);

    mentions.push({
      id: makeUuid('20000000', i + 1),
      project_id: projectId,
      platform,
      author_username: author.username,
      author_name: author.name,
      author_followers: author.followers,
      content: finalContent,
      url: urlBase[platform],
      sentiment: vader.sentiment,
      sentiment_score: vader.compound,
      emotion: vader.emotion,
      reach,
      engagement_count: engagementCount,
      is_bot_suspected: Boolean(template.forceBot || author.isBot),
      published_at: new Date(publishedAtMs).toISOString(),
      channel_type: platform === 'news' ? 'media_online' : 'media_sosial',
      ...enriched,
    });
  }

  // Generate realistic SNA Interactions (Media hubs, Policy KOLs, Netizen replies, Buzzer amplification cluster)
  const interactions: Interaction[] = [];
  let edgeId = 1;

  const pushEdge = (
    source_user: string,
    target_user: string,
    interaction_type: InteractionType,
    weight: number,
    hoursAgo: number
  ) => {
    interactions.push({
      id: makeUuid('30000000', edgeId++),
      project_id: projectId,
      source_user,
      target_user,
      interaction_type,
      weight,
      created_at: new Date(now - hoursAgo * 60 * 60 * 1000).toISOString(),
    });
  };

  // 1. Organic netizen replies & mentions toward Media & Policy KOLs
  const organicTargets = [
    'kompascom',
    'tempodotco',
    'analis_kebijakan',
    'ekonom_muda',
    'jakarta_commuter',
    'suara_konsumen',
    'narasinewsroom',
  ];
  const organicSources = [
    'budi_santoso92',
    'sari_puspita',
    'dimas_prasetyo',
    'rina_marlina',
    'rizky_ramadhan',
    'dewi_lestari_id',
    'andi_maulana',
    'putri_anggraini',
    'fajar_nugroho',
    'citra_wahyuni',
  ];

  organicSources.forEach((src, sIdx) => {
    const t1 = organicTargets[sIdx % organicTargets.length];
    const t2 = organicTargets[(sIdx + 2) % organicTargets.length];
    pushEdge(src, t1, sIdx % 2 === 0 ? 'reply' : 'mention', 2 + (sIdx % 3), 6 + sIdx * 4);
    pushEdge(src, t2, 'repost', 1 + (sIdx % 2), 12 + sIdx * 5);
  });

  // 2. Cross-KOL dialogue
  pushEdge('analis_kebijakan', 'kompascom', 'mention', 5, 18);
  pushEdge('ekonom_muda', 'cnbcindonesia', 'reply', 4, 22);
  pushEdge('techpolicy_id', 'narasinewsroom', 'mention', 6, 30);
  pushEdge('suara_konsumen', 'detikfinance', 'reply', 4, 15);
  pushEdge('jakarta_commuter', 'urban_mobility_id', 'repost', 5, 9);
  pushEdge('urban_mobility_id', 'jakarta_commuter', 'mention', 3, 14);
  pushEdge('analis_kebijakan', 'ekonom_muda', 'reply', 4, 5);
  pushEdge('ekonom_muda', 'analis_kebijakan', 'repost', 3, 4);

  // 3. Coordinated Buzzer Cluster (tight echo-chamber repost ring + targeting media/KOLs)
  const buzzers = [
    'suara_rakyat8821',
    'fakta_indo4410',
    'netizen_kritis9912',
    'info_viral7731',
    'pantau_indo5523',
    'suara_publik6190',
  ];

  for (let b = 0; b < buzzers.length; b++) {
    const src = buzzers[b];
    const nextBuzzer = buzzers[(b + 1) % buzzers.length];
    const jumpBuzzer = buzzers[(b + 2) % buzzers.length];
    // High-weight internal repost ring
    pushEdge(src, nextBuzzer, 'repost', 8 + (b % 4), 2 + b);
    pushEdge(src, jumpBuzzer, 'repost', 6 + (b % 3), 3 + b);
    // Coordinated replies attacking main media / KOLs in last 24h
    pushEdge(src, 'kompascom', 'reply', 5, 4 + b);
    pushEdge(src, 'analis_kebijakan', 'mention', 4, 5 + b);
  }

  // Sort mentions newest first
  mentions.sort(
    (a, b) => new Date(b.published_at).getTime() - new Date(a.published_at).getTime()
  );

  const targetAccounts: TargetAccount[] = [
    {
      id: makeUuid('40000000', 1),
      project_id: projectId,
      platform: 'x',
      username: 'kompascom',
      label: 'Media Nasional Utama',
      is_active: true,
      last_crawled_at: new Date(now - 2 * 60 * 60 * 1000).toISOString(),
      created_at: new Date(now - 14 * 24 * 60 * 60 * 1000).toISOString(),
    },
    {
      id: makeUuid('40000000', 2),
      project_id: projectId,
      platform: 'x',
      username: 'analis_kebijakan',
      label: 'KOL Kebijakan Publik',
      is_active: true,
      last_crawled_at: new Date(now - 2 * 60 * 60 * 1000).toISOString(),
      created_at: new Date(now - 12 * 24 * 60 * 60 * 1000).toISOString(),
    },
    {
      id: makeUuid('40000000', 3),
      project_id: projectId,
      platform: 'instagram',
      username: 'jakarta_commuter',
      label: 'Komunitas Transportasi',
      is_active: true,
      last_crawled_at: new Date(now - 5 * 60 * 60 * 1000).toISOString(),
      created_at: new Date(now - 10 * 24 * 60 * 60 * 1000).toISOString(),
    },
  ];

  const nationalBenchmarks = generateNationalBenchmarks(projectId);

  return { projects, mentions, interactions, targetAccounts, nationalBenchmarks };
}

export function generateNationalBenchmarks(projectId: string): NationalBenchmark[] {
  return buildCompleteNationalBenchmarks(projectId);
}

export function generateKeywordMentionsForProject(params: {
  projectId: string;
  projectName: string;
  keywords: string[];
  negativeKeywords: string[];
  sources: PlatformType[];
  count?: number;
}): { mentions: Omit<Mention, 'id'>[]; interactions: Omit<Interaction, 'id'>[] } {
  const { projectId, projectName, keywords, sources } = params;
  const activeKeywords = keywords.length > 0 ? keywords : [projectName];
  const activeSources: PlatformType[] =
    sources.length > 0 ? sources : ['x', 'instagram', 'tiktok', 'youtube', 'news'];
  const count = params.count ?? 20;
  const now = Date.now();

  const templates = [
    (kw: string) =>
      `Pembahasan soal ${kw} hari ini ramai banget di linimasa! Menurut @kompascom trennya positif dan sangat membantu warga 👏`,
    (kw: string) =>
      `Review jujur implementasi ${kw}: sejauh ini terasa jauh lebih cepat, transparan, dan mudah diakses. Mantap! 👍`,
    (kw: string) =>
      `Laporan terbaru @detikfinance mengenai perkembangan ${kw} di Indonesia menunjukkan adopsi yang cukup stabil di kuartal ini.`,
    (kw: string) =>
      `Masih banyak keluhan terkait ${kw} di lapangan, @analis_kebijakan minta evaluasi menyeluruh karena sering gangguan dan bikin susah 😡`,
    (kw: string) =>
      `Kecewa sama respons layanan ${kw} yang lambat dan ribet. Harusnya @suara_konsumen ikut kawal isu ini biar jelas solusinya 👎`,
    (kw: string) =>
      `Diskusi hangat bareng @ekonom_muda tentang masa depan ${kw}: ada peluang besar tapi regulasi teknisnya harus segera dirapikan.`,
  ];

  const mentions: Omit<Mention, 'id'>[] = [];
  const interactions: Omit<Interaction, 'id'>[] = [];

  for (let i = 0; i < count; i++) {
    const kw = activeKeywords[i % activeKeywords.length];
    const platform = activeSources[i % activeSources.length];
    const author = AUTHORS[(i * 3) % AUTHORS.length];
    const content = templates[i % templates.length](kw.startsWith('#') ? kw : `#${kw.replace(/\s+/g, '')}`);
    const vader = analyzeVaderId(content);
    const hoursAgo = 1 + i * 5;
    const publishedAt = new Date(now - hoursAgo * 60 * 60 * 1000).toISOString();
    const reach = Math.max(350, Math.round(author.followers * (platform === 'news' ? 0.03 : 0.9) + i * 240));
    const engagementCount = Math.max(12, Math.round(reach * 0.035));

    mentions.push({
      project_id: projectId,
      platform,
      author_username: author.username,
      author_name: author.name,
      author_followers: author.followers,
      content,
      url: `https://x.com/${author.username}/status/${190000000000 + i}`,
      sentiment: vader.sentiment,
      sentiment_score: vader.compound,
      emotion: vader.emotion,
      reach,
      engagement_count: engagementCount,
      is_bot_suspected: author.isBot,
      published_at: publishedAt,
    });

    const handleMatches = content.match(/@([a-zA-Z0-9_.]+)/g) || [];
    for (const h of handleMatches) {
      const target = h.slice(1).toLowerCase();
      if (target !== author.username.toLowerCase()) {
        interactions.push({
          project_id: projectId,
          source_user: author.username,
          target_user: target,
          interaction_type: 'mention',
          weight: 1 + (i % 3),
          created_at: publishedAt,
        });
      }
    }
  }

  return { mentions, interactions };
}
