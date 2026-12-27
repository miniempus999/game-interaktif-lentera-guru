# Lentera Guru — Game Interaktif 3D

> **Penting:** Aplikasi yang tampil di preview AI Studio adalah **`public/aes-class.html`** (bukan `src/App.tsx` / `index.html` di root repo).

Jika setelah di-push ke GitHub tampilan berbeda jauh, hampir selalu penyebabnya karena host atau web app utama memuat **`index.html` + `src/`** (versi React lama), bukan **`public/aes-class.html`**.

## Cara Pasang yang Benar (Tampilan 100% Sama)

### Opsi 1: Deploy lewat Vercel / Netlify / Cloudflare Pages
- Build command: `npm run build`
- Output directory: `dist`
- Hasil `dist/index.html` otomatis berisi `public/aes-class.html` lengkap dengan folder `vendor/` dan `src/assets/images/`.

### Opsi 2: Masukkan ke folder web app `Lentera-Guru`
Salin isi folder **`public/`** (bukan `src/`) ke folder game di repo `Lentera-Guru`, misalnya `public/game-interaktif/`:
- `aes-class.html` (ubah nama menjadi `index.html` jika perlu)
- `vendor/` (`GLTFLoader.js`, `SkeletonUtils.js`, `fflate.min.js`, `FBXLoader.js`, `xlsx.full.min.js`)
- `src/assets/images/` (`lentera_arena_hero_1798199193893.jpg`, `lentera_login_arcade_1798199192692.jpg`, `tts_robot_bg_1798364970022.jpg`, `jk_robot_bg_1798364970256.jpg`)

Lalu buka dari kartu **Game Interaktif** menggunakan link atau `<iframe>`:
```html
<iframe src="/game-interaktif/aes-class.html?from=lentera" style="width:100%;height:100vh;border:0"></iframe>
```
*(Parameter `?from=lentera` menampilkan tombol kembali ke aplikasi utama.)*

### Opsi 3: GitHub Pages
Gunakan GitHub Actions untuk menjalankan `npm run build` lalu deploy folder **`dist/`** (jangan deploy langsung dari root branch `main /`, karena root `index.html` memuat versi React lama).
