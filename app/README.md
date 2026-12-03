# Kantor AI — Aplikasi 3D Interaktif

Aplikasi web lokal (React + Three.js + Express) untuk mengelola agent AI, tim, proyek konten, alur kerja, dan ruang rapat langsung di atas model 3D kantor.

## Cara Menjalankan
1. Masuk ke folder aplikasi:
   ```powershell
   cd d:\KANTOR\app
   npm install
   ```
2. Jalankan server lokal & antarmuka secara bersamaan:
   ```powershell
   npm run dev
   ```
3. Buka browser ke `http://localhost:5173`.

## Catatan Penting & Keamanan
- **API Key**: Disimpan terenkripsi (`AES-256-GCM`) di `server/data/providers.json` menggunakan kunci mesin lokal `server/data/.master.key`. Tidak pernah dikirim ke browser atau masuk log/ekspor.
- **Folder Proyek**: Hasil tugas, alur handoff, notulen rapat, dan rekaman video disimpan otomatis di `d:\KANTOR\proyek\<nama_proyek>\`.
- **Pintasan Keyboard**: Tekan `R` untuk mereset posisi kamera ke sudut isometrik awal.
