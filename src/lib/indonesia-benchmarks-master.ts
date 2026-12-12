import type { NationalBenchmark } from '@/types/database';

export interface MasterRegionLeaderPair {
  province: string;
  governor: string;
  baseOnline: number;
  baseSocial: number;
}

export const INDONESIA_38_BENCHMARKS_MASTER: MasterRegionLeaderPair[] = [
  { province: 'DKI Jakarta', governor: 'Pramono Anung', baseOnline: 1480, baseSocial: 3250 },
  { province: 'Jawa Barat', governor: 'Dedi Mulyadi', baseOnline: 1420, baseSocial: 3120 },
  { province: 'Jawa Timur', governor: 'Khofifah Indar Parawansa', baseOnline: 1360, baseSocial: 2980 },
  { province: 'Jawa Tengah', governor: 'Ahmad Luthfi', baseOnline: 1290, baseSocial: 2810 },
  { province: 'DI Yogyakarta', governor: 'Sri Sultan Hamengkubuwono X', baseOnline: 1210, baseSocial: 2670 },
  { province: 'Banten', governor: 'Andra Soni', baseOnline: 1140, baseSocial: 2490 },
  { province: 'Sumatera Utara', governor: 'Bobby Nasution', baseOnline: 1110, baseSocial: 2420 },
  { province: 'Sulawesi Selatan', governor: 'Andi Sudirman Sulaiman', baseOnline: 1060, baseSocial: 2310 },
  { province: 'Sulawesi Barat', governor: 'Suhardi Duka', baseOnline: 1020, baseSocial: 2240 },
  { province: 'Sumatera Selatan', governor: 'Herman Deru', baseOnline: 980, baseSocial: 2150 },
  { province: 'Bali', governor: 'I Wayan Koster', baseOnline: 950, baseSocial: 2090 },
  { province: 'Kalimantan Timur', governor: "Rudy Mas'ud", baseOnline: 910, baseSocial: 1980 },
  { province: 'Sumatera Barat', governor: 'Mahyeldi', baseOnline: 870, baseSocial: 1910 },
  { province: 'Riau', governor: 'Abdul Wahid', baseOnline: 840, baseSocial: 1840 },
  { province: 'Lampung', governor: 'Rahmat Mirzani Djausal', baseOnline: 810, baseSocial: 1780 },
  { province: 'Aceh', governor: 'Muzakir Manaf', baseOnline: 780, baseSocial: 1710 },
  { province: 'Kepulauan Riau', governor: 'Ansar Ahmad', baseOnline: 740, baseSocial: 1620 },
  { province: 'Nusa Tenggara Barat', governor: 'Lalu Muhamad Iqbal', baseOnline: 710, baseSocial: 1560 },
  { province: 'Kalimantan Selatan', governor: 'Muhidin', baseOnline: 680, baseSocial: 1490 },
  { province: 'Sulawesi Utara', governor: 'Yulius Selvanus', baseOnline: 650, baseSocial: 1430 },
  { province: 'Jambi', governor: 'Al Haris', baseOnline: 620, baseSocial: 1360 },
  { province: 'Kalimantan Barat', governor: 'Ria Norsan', baseOnline: 590, baseSocial: 1300 },
  { province: 'Nusa Tenggara Timur', governor: 'Emanuel Melkiades Laka Lena', baseOnline: 560, baseSocial: 1240 },
  { province: 'Sulawesi Tengah', governor: 'Anwar Hafid', baseOnline: 530, baseSocial: 1180 },
  { province: 'Sulawesi Tenggara', governor: 'Andi Sumangerukka', baseOnline: 500, baseSocial: 1120 },
  { province: 'Kalimantan Tengah', governor: 'Agustiar Sabran', baseOnline: 470, baseSocial: 1050 },
  { province: 'Bengkulu', governor: 'Helmi Hasan', baseOnline: 440, baseSocial: 990 },
  { province: 'Maluku Utara', governor: 'Sherly Tjoanda', baseOnline: 420, baseSocial: 960 },
  { province: 'Bangka Belitung', governor: 'Hidayat Arsani', baseOnline: 390, baseSocial: 890 },
  { province: 'Gorontalo', governor: 'Gusnar Ismail', baseOnline: 365, baseSocial: 830 },
  { province: 'Kalimantan Utara', governor: 'Zainal Arifin Paliwang', baseOnline: 340, baseSocial: 780 },
  { province: 'Maluku', governor: 'Hendrik Lewerissa', baseOnline: 320, baseSocial: 740 },
  { province: 'Papua', governor: 'Mathius Fakhiri', baseOnline: 300, baseSocial: 690 },
  { province: 'Papua Barat', governor: 'Dominggus Mandacan', baseOnline: 275, baseSocial: 640 },
  { province: 'Papua Selatan', governor: 'Apolo Safanpo', baseOnline: 245, baseSocial: 570 },
  { province: 'Papua Tengah', governor: 'Meki Nawipa', baseOnline: 225, baseSocial: 520 },
  { province: 'Papua Barat Daya', governor: 'Elisa Kambu', baseOnline: 205, baseSocial: 470 },
  { province: 'Papua Pegunungan', governor: 'John Tabo', baseOnline: 185, baseSocial: 420 },
];

function makeBenchmarkUuid(index: number): string {
  const hex = index.toString(16).padStart(12, '0');
  return `50000000-0000-4000-8000-${hex}`;
}

export function buildCompleteNationalBenchmarks(
  projectId: string,
  existingBenchmarks: NationalBenchmark[] = []
): NationalBenchmark[] {
  const nowIso = new Date().toISOString();
  const regionByName = new Map<string, NationalBenchmark>();
  const leaderByName = new Map<string, NationalBenchmark>();

  for (const item of existingBenchmarks) {
    const key = item.entity_name.trim().toLowerCase();
    if (item.category === 'region') {
      regionByName.set(key, item);
    } else if (item.category === 'leader') {
      leaderByName.set(key, item);
    }
  }

  const complete: NationalBenchmark[] = [];
  let seq = 1;

  for (const pair of INDONESIA_38_BENCHMARKS_MASTER) {
    const existingReg = regionByName.get(pair.province.toLowerCase());
    if (existingReg) {
      complete.push(existingReg);
      seq++;
    } else {
      complete.push({
        id: makeBenchmarkUuid(seq++),
        project_id: projectId,
        category: 'region',
        entity_name: pair.province,
        online_count: pair.baseOnline,
        social_count: pair.baseSocial,
        is_highlighted: pair.province === 'Sulawesi Barat',
        period_label: 'Desember 2026',
        created_at: nowIso,
      });
    }

    const existingLead = leaderByName.get(pair.governor.toLowerCase());
    if (existingLead) {
      complete.push(existingLead);
      seq++;
    } else {
      complete.push({
        id: makeBenchmarkUuid(seq++),
        project_id: projectId,
        category: 'leader',
        entity_name: pair.governor,
        online_count: Math.round(pair.baseOnline * 0.85),
        social_count: Math.round(pair.baseSocial * 0.88),
        is_highlighted: pair.governor === 'Suhardi Duka',
        period_label: 'Desember 2026',
        created_at: nowIso,
      });
    }
  }

  return complete;
}
