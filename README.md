# SNAKE 3D

Game Snake 3D berbasis **Three.js** dengan karakter ular hijau-kuning sesuai gambar referensi.

## Cara menjalankan

- **Langsung:** buka `index.html` di browser desktop (Chrome, Edge, Firefox). Bundle `dist/snake3d.js` sudah dibuat, jadi tidak perlu server.
- **Pengembangan:**
  ```bash
  npm install
  npm run dev      # build ulang otomatis + server di http://localhost:8000
  npm run build    # build produksi ke dist/snake3d.js
  ```

## Kontrol

| Tombol | Aksi |
| --- | --- |
| `W A S D` / tombol panah | Gerak ke 4 arah |
| `Space` / `P` / `Esc` | Pause & Resume |
| `Enter` | Play / Restart dari menu dan Game Over |
| `R` | Restart |
| `M` | Musik latar on/off |
| Seret mouse (tombol mana saja) | Putar kamera mengelilingi ular (kiri-kanan) dan ubah sudut pandang (atas-bawah) |
| Scroll mouse | Zoom in / out |
| `Q` / `E` | Putar kamera 90° ke kiri / kanan |
| `C`, klik dua kali, atau tombol kompas | Reset kamera ke posisi awal |
| Layar sentuh | Swipe atau D-pad untuk gerak; dua jari untuk memutar dan pinch untuk zoom kamera |

Kontrol arah mengikuti kamera: `W` / panah atas selalu berarti "menjauh dari kamera" setelah kamera diputar (dibulatkan ke kelipatan 90° terdekat). Jarum merah di tombol kompas menunjuk sisi "atas" arena.

## Gameplay

- Apel: +10 poin, tubuh bertambah 1 ruas (memanjang bertahap, bukan langsung muncul).
- Setiap 5 apel muncul **buah emas** selama 7 detik: +50 poin, tubuh bertambah 3 ruas.
- Kecepatan naik setiap apel (0,165 s → 0,062 s per langkah); level kecepatan tampil di HUD.
- Game berakhir saat menabrak dinding atau tubuh sendiri. High score disimpan di LocalStorage.

## Struktur kode

```
src/
  main.js               entry point
  config.js             semua angka tuning (grid, kecepatan, skor, warna)
  Game.js               renderer, state machine, loop simulasi + render
  snake/
    SnakeLogic.js       logika grid murni (arah, antrian input, tabrakan, autopilot menu)
    SnakeModel.js       interpolasi langkah, spline Catmull-Rom, gerak meliuk, tonjolan menelan
    SnakeHead.js        kepala karakter (mata berkedip, alis, senyum, lidah bercabang)
    SnakeBody.js        tubuh mesh dinamis (buffer prealokasi) atau segmen glTF yang di-instance
    textures.js         tekstur prosedural: sisik, perut kuning, lantai
  world/
    Arena.js            lantai grid, dinding batu, taman dekoratif (instanced), kunang-kunang
    Food.js             apel & buah emas (melayang, berputar, halo, timer)
    Effects.js          partikel, gelombang kejut, teks skor melayang
    CameraRig.js        kamera isometrik yang mengikuti ular, bisa diputar/zoom, + shake
  core/
    AudioManager.js     SFX + musik latar prosedural (Web Audio API)
    Input.js            keyboard, swipe, D-pad
    CameraControls.js   drag mouse, scroll, dua jari untuk memutar dan zoom kamera
  ui/UI.js              HUD, menu, pause, game over, countdown, toast
  utils/                storage aman + fungsi matematika
```

## Tentang model karakter

Yang tersedia di proyek ini hanya gambar 2D `assets/snake.webp` (1024×1024), bukan file model 3D. Karena itu karakter dibuat ulang sebagai model 3D yang mengikuti desainnya: sisik hijau dua tone, perut kuning bersegmen, moncong dan pipi kuning, mata hijau besar, alis gelap, senyum, dan lidah merah bercabang. Gambar aslinya dipakai sebagai potret di menu.

Kalau Anda punya file model 3D, simpan sebagai **`assets/snake.glb`**, lalu jalankan game lewat server (`npm run dev`), bukan `file://`. Game akan otomatis:
- memakai node bernama `head` sebagai kepala (atau seluruh scene jika tidak ada),
- menggandakan mesh bernama `body` / `segment` / `spine` di sepanjang jalur sebagai ruas tubuh,
- memutar animasi pertama di file itu.
