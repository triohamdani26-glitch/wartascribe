# WartaScribe — Transkriptor Jurnalistik Indonesia

Aplikasi web transkripsi audio dan video berbahasa Indonesia yang dirancang khusus untuk kebutuhan jurnalistik, dengan antarmuka bersih dan cepat ala TurboScribe.

**100% Client-Side SPA** — tanpa backend server berbayar, tanpa database eksternal, dan tanpa kartu kredit/billing. Seluruh riwayat transkrip, audio, glosarium istilah kustom, dan Gemini API Key tersimpan secara lokal di browser menggunakan `IndexedDB` dan `localStorage`.

---

## Fitur Utama

### 1. Mesin Transkripsi Dual-Mode
- **Mode Cloud Gratis (`gemini-transcribe-1` — Free Tier)**:
  - Menggunakan Gemini API Key milik pengguna sendiri (BYOK) melalui menu **Pengaturan**.
  - Memanggil endpoint `POST /v1beta/interactions` dalam mode `verbatim` untuk dukungan **word-level timestamps** dan **speaker diarization** (hingga 8 pembicara).
  - Mendukung **Custom Vocabulary / Glosarium** hingga **1.000 istilah** (nama narasumber, instansi, akronim) yang bisa disimpan per preset liputan.
  - Dilengkapi label peringatan privasi Free Tier.
- **Mode Lokal / Privat (Whisper In-Browser via WebGPU / WASM)**:
  - Berjalan 100% di browser melalui Web Worker (`@huggingface/transformers`), tanpa mengirim audio ke server mana pun — ideal untuk wawancara sensitif / *off-the-record*.
  - 3 preset kecepatan ala TurboScribe:
    - **Cheetah** (Tercepat): `onnx-community/whisper-tiny`
    - **Dolphin** (Seimbang): `onnx-community/whisper-base`
    - **Whale** (Akurat): `onnx-community/whisper-small`
  - Menampilkan indikator progres unduhan model saat pertama kali dipakai (setelahnya tersimpan di cache browser).

### 2. Pra-Pemrosesan Audio (`ffmpeg.wasm` + Fallback Web Audio API)
- Mendukung drag-and-drop: **MP3, M4A, WAV, OGG, AAC, MP4, MOV**.
- Ekstraksi otomatis ke **mono 16kHz** agar ringan dan cepat diproses.
- Toggle **Perjelas Suara / Restore Audio** (filter *high-pass* + normalisasi volume dinamis untuk rekaman lapangan yang bising).
- Pemotongan otomatis untuk rekaman **> 15 menit** menjadi segmen maksimal **14 menit** dengan **overlap 5 detik** (agar diarization Gemini Transcribe 1 tetap bekerja), lalu digabung kembali dengan offset timestamp akurat.
- Fallback aman ke `OfflineAudioContext` jika browser membatasi `SharedArrayBuffer`.

### 3. Editor Jurnalistik & Ekspor Client-Side
- **Pemutar audio terintegrasi** dengan tombol `-5d` / `+5d`, kecepatan `0.75x – 2x`, scrubber, dan volume.
- **Sinkronisasi klik-ke-audio** & sorotan otomatis mengikuti audio yang diputar.
- **Inline editing** teks langsung + **ubah nama pembicara secara global** (mis. `Speaker 0` → `Budi Santoso (Kementerian ESDM)`).
- Tombol cepat **Salin Kutipan** pada tiap blok dengan format: `"teks kutipan" — [Nama Pembicara, MM:SS]`.
- Toggle tampilkan/sembunyikan timestamp.
- **Ekspor 100% client-side**: `.TXT` (opsi timestamp & pembicara), `.DOCX` (format rapi via `docx`), `.SRT`, dan `.VTT`.

---

## Menjalankan Secara Lokal

```bash
npm install
npm run dev
```

Build produksi:

```bash
npm run build
npm run preview
```

---

## Deploy Gratis ke Vercel atau Netlify

Repositori ini sudah menyertakan konfigurasi header COOP/COEP (`Cross-Origin-Opener-Policy: same-origin` & `Cross-Origin-Embedder-Policy: credentialless`) agar `SharedArrayBuffer` untuk `ffmpeg.wasm` berjalan optimal:
- **Vercel**: gunakan `vercel.json` (otomatis terdeteksi saat import repo).
- **Netlify**: gunakan `netlify.toml` dan `public/_headers` (otomatis terdeteksi saat import repo).
