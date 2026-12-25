import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { GlossaryPreset, TranscriptRecord } from '../types';
import { createDemoWavBlob } from '../utils/demoAudio';

interface WartaScribeDB extends DBSchema {
  transcripts: {
    key: string;
    value: TranscriptRecord;
    indexes: { 'by-createdAt': number };
  };
  audioBlobs: {
    key: string;
    value: {
      id: string;
      blob: Blob;
      mimeType: string;
      updatedAt: number;
    };
  };
  glossaries: {
    key: string;
    value: GlossaryPreset;
    indexes: { 'by-updatedAt': number };
  };
}

const DB_NAME = 'wartascribe_local_db';
const DB_VERSION = 1;
const SEED_FLAG_KEY = 'wartascribe_seeded_v1';

let dbPromise: Promise<IDBPDatabase<WartaScribeDB>> | null = null;

export function getDB(): Promise<IDBPDatabase<WartaScribeDB>> {
  if (!dbPromise) {
    dbPromise = openDB<WartaScribeDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('transcripts')) {
          const store = db.createObjectStore('transcripts', { keyPath: 'id' });
          store.createIndex('by-createdAt', 'createdAt');
        }
        if (!db.objectStoreNames.contains('audioBlobs')) {
          db.createObjectStore('audioBlobs', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('glossaries')) {
          const store = db.createObjectStore('glossaries', { keyPath: 'id' });
          store.createIndex('by-updatedAt', 'updatedAt');
        }
      },
    });
  }
  return dbPromise;
}

export async function seedInitialDataIfEmpty(): Promise<void> {
  if (localStorage.getItem(SEED_FLAG_KEY) === '1') return;

  const db = await getDB();
  const existingTranscripts = await db.count('transcripts');
  const existingGlossaries = await db.count('glossaries');
  const now = Date.now();

  if (existingGlossaries === 0) {
    const defaultPresets: GlossaryPreset[] = [
      {
        id: 'preset_politik_id',
        name: 'Liputan Politik & Pemerintahan',
        category: 'Nasional',
        terms: [
          'DPR RI',
          'KPU',
          'Bawaslu',
          'Mahkamah Konstitusi',
          'APBN',
          'Perppu',
          'Kementerian ESDM',
          'Kemenkeu',
          'Bappenas',
          'OIKN',
          'IKN Nusantara',
          'KPK',
          'Kejaksaan Agung',
          'Kompolnas',
          'Ombudsman RI',
        ],
        updatedAt: now - 3600_000,
      },
      {
        id: 'preset_ekonomi_id',
        name: 'Liputan Ekonomi, Energi & Pasar Modal',
        category: 'Bisnis',
        terms: [
          'Bank Indonesia',
          'BI-Rate',
          'OJK',
          'IHSG',
          'Bursa Efek Indonesia',
          'PLN',
          'Pertamina',
          'EBT',
          'JETP',
          'PLTU',
          'PLTS',
          'Bauran Energi',
          'Hilirisasi',
          'UMKM',
          'QRIS',
          'Danantara',
        ],
        updatedAt: now - 7200_000,
      },
      {
        id: 'preset_hukum_siber',
        name: 'Investigasi Hukum & Keamanan Siber',
        category: 'Investigasi',
        terms: [
          'PPATK',
          'BSSN',
          'Komdigi',
          'TPPU',
          'Bareskrim Polri',
          'UU PDP',
          'UU ITE',
          'Whistleblower',
          'LPSK',
          'Off-the-record',
          'Deepfake',
          'Phishing',
        ],
        updatedAt: now - 10800_000,
      },
    ];

    const tx = db.transaction('glossaries', 'readwrite');
    for (const preset of defaultPresets) {
      await tx.store.put(preset);
    }
    await tx.done;
  }

  if (existingTranscripts === 0) {
    const demo1: TranscriptRecord = {
      id: 'demo_wawancara_energi',
      title: 'Wawancara Eksklusif: Peta Jalan Transisi Energi & Subsidi Listrik 2026',
      fileName: 'wawancara_kementerian_esdm_2026.mp3',
      fileSize: 4_820_410,
      mimeType: 'audio/wav',
      durationSec: 74,
      createdAt: now - 2 * 3600_000,
      updatedAt: now - 2 * 3600_000,
      status: 'completed',
      mode: 'gemini-free',
      language: 'id-ID',
      diarizationEnabled: true,
      audioRestored: true,
      glossaryTermsUsed: ['Kementerian ESDM', 'PLTU', 'EBT', 'JETP', 'APBN', 'PLN'],
      speakerNames: {
        'Speaker 0': 'Rina Kartika (Jurnalis)',
        'Speaker 1': 'Dr. Hendra Wijaya (Kementerian ESDM)',
      },
      hasAudioBlob: true,
      segmentCount: 1,
      isDemo: true,
      segments: [
        {
          id: 'seg_1_1',
          start: 0,
          end: 13.5,
          speakerId: 'Speaker 0',
          text: 'Selamat pagi, Pak Hendra. Terima kasih sudah meluangkan waktu di sela rapat pembahasan bauran energi nasional. Banyak publik bertanya, apakah target pensiun dini PLTU masih realistis dengan kondisi fiskal APBN tahun ini?',
        },
        {
          id: 'seg_1_2',
          start: 13.5,
          end: 31.2,
          speakerId: 'Speaker 1',
          text: 'Selamat pagi, Mbak Rina. Prinsipnya, pemerintah tidak mundur dari komitmen transisi energi bersih. Namun, kita melakukan kalibrasi ulang jadwal pensiun dini PLTU agar tidak membebani tarif listrik masyarakat maupun neraca PLN.',
        },
        {
          id: 'seg_1_3',
          start: 31.2,
          end: 45.8,
          speakerId: 'Speaker 0',
          text: 'Bagaimana dengan skema pendanaan JETP yang sempat dikeluhkan lambat pencairannya? Apakah ada kepastian komitmen hibah atau pinjaman lunak baru di kuartal depan?',
        },
        {
          id: 'seg_1_4',
          start: 45.8,
          end: 63.4,
          speakerId: 'Speaker 1',
          text: 'Minggu lalu tim Kementerian ESDM dan Kemenkeu sudah memfinalisasi tiga proyek prioritas transmisi hijau di Jawa dan Sumatera. Fokus kita sekarang bukan sekadar angka komitmen di atas kertas, tetapi pembiayaan konkret untuk jaringan pintar dan EBT.',
        },
        {
          id: 'seg_1_5',
          start: 63.4,
          end: 74.0,
          speakerId: 'Speaker 0',
          text: 'Artinya, skema subsidi tepat sasaran akan mulai diuji coba bersamaan dengan integrasi jaringan tersebut ya, Pak? Baik, terima kasih banyak atas penjelasannya.',
        },
      ],
    };

    const demo2: TranscriptRecord = {
      id: 'demo_investigasi_lokal',
      title: 'Catatan Off-the-Record: Penelusuran Aliran Dana Rekening Penampung',
      fileName: 'rekaman_lapangan_rahasia.m4a',
      fileSize: 2_310_800,
      mimeType: 'audio/wav',
      durationSec: 48,
      createdAt: now - 26 * 3600_000,
      updatedAt: now - 26 * 3600_000,
      status: 'completed',
      mode: 'whisper-local',
      whisperPreset: 'dolphin',
      language: 'id-ID',
      diarizationEnabled: false,
      audioRestored: true,
      glossaryTermsUsed: ['PPATK', 'TPPU', 'Whistleblower'],
      speakerNames: {
        'Speaker 0': 'Narasumber A (Anonim)',
      },
      hasAudioBlob: true,
      segmentCount: 1,
      isDemo: true,
      segments: [
        {
          id: 'seg_2_1',
          start: 0,
          end: 16.0,
          speakerId: 'Speaker 0',
          text: 'Tolong pastikan rekaman ini tidak diunggah ke server mana pun ya. Saya hanya bersedia bicara kalau identitas dan lokasi kantor kami benar-benar disamarkan dalam laporan investigasi nanti.',
        },
        {
          id: 'seg_2_2',
          start: 16.0,
          end: 33.5,
          speakerId: 'Speaker 0',
          text: 'Pola pemindahan dananya selalu menggunakan puluhan rekening atas nama karyawan kontrak yang baru direkrut tiga bulan. Setiap malam pukul sebelas, saldo dipecah ke tiga dompet digital berbeda sebelum masuk ke rekening penampung utama.',
        },
        {
          id: 'seg_2_3',
          start: 33.5,
          end: 48.0,
          speakerId: 'Speaker 0',
          text: 'Dokumen mutasi yang sudah saya serahkan ke tim redaksi bisa dicocokkan langsung dengan laporan transaksi mencurigakan yang pernah disorot PPATK awal tahun lalu.',
        },
      ],
    };

    await db.put('transcripts', demo1);
    await db.put('audioBlobs', {
      id: demo1.id,
      blob: createDemoWavBlob(demo1.durationSec, 1),
      mimeType: 'audio/wav',
      updatedAt: now,
    });

    await db.put('transcripts', demo2);
    await db.put('audioBlobs', {
      id: demo2.id,
      blob: createDemoWavBlob(demo2.durationSec, 2),
      mimeType: 'audio/wav',
      updatedAt: now,
    });
  }

  localStorage.setItem(SEED_FLAG_KEY, '1');
}

// --- Transcripts CRUD ---

export async function getAllTranscripts(): Promise<TranscriptRecord[]> {
  const db = await getDB();
  const list = await db.getAllFromIndex('transcripts', 'by-createdAt');
  return list.sort((a, b) => b.createdAt - a.createdAt);
}

export async function getTranscriptById(id: string): Promise<TranscriptRecord | undefined> {
  const db = await getDB();
  return db.get('transcripts', id);
}

export async function saveTranscript(record: TranscriptRecord, audioBlob?: Blob): Promise<void> {
  const db = await getDB();
  await db.put('transcripts', {
    ...record,
    updatedAt: Date.now(),
  });
  if (audioBlob) {
    await db.put('audioBlobs', {
      id: record.id,
      blob: audioBlob,
      mimeType: audioBlob.type || record.mimeType || 'audio/wav',
      updatedAt: Date.now(),
    });
  }
}

export async function getAudioBlob(id: string): Promise<Blob | null> {
  const db = await getDB();
  const entry = await db.get('audioBlobs', id);
  return entry?.blob ?? null;
}

export async function deleteTranscript(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('transcripts', id);
  await db.delete('audioBlobs', id);
}

// --- Glossaries CRUD ---

export async function getAllGlossaries(): Promise<GlossaryPreset[]> {
  const db = await getDB();
  const list = await db.getAllFromIndex('glossaries', 'by-updatedAt');
  return list.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveGlossary(preset: GlossaryPreset): Promise<void> {
  const db = await getDB();
  await db.put('glossaries', {
    ...preset,
    updatedAt: Date.now(),
  });
}

export async function deleteGlossary(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('glossaries', id);
}

export async function getLocalStorageEstimate(): Promise<{ usageBytes: number; quotaBytes: number } | null> {
  if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.estimate) {
    const est = await navigator.storage.estimate();
    return {
      usageBytes: est.usage ?? 0,
      quotaBytes: est.quota ?? 0,
    };
  }
  return null;
}
