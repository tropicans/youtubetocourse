# YouTube to Course → n8n

Aplikasi full‑stack sederhana untuk mengambil data playlist YouTube, menampilkan preview, lalu mengirimkan data terformat ke webhook n8n.

## Fitur

- Input URL playlist YouTube melalui UI
- Preview item playlist dalam tabel (No, Judul, Durasi, Alamat Embed, videoId)
- Ekstrak audio dari setiap video dalam format MP3
- Kirim payload JSON ke webhook n8n dengan path audio
- Konfigurasi webhook via environment variable

## Struktur Proyek

```
youtubetocourse/
├─ public/
│  ├─ index.html
│  ├─ app.js
│  └─ style.css
├─ server/
│  └─ index.js
├─ .env.example
├─ package.json
└─ README.md
```

## Prasyarat

- Node.js 18+ dan npm
- Koneksi jaringan untuk mengambil data playlist (ytpl memanggil YouTube)
- `ffmpeg` harus terinstall dan tersedia di PATH environment variable.
- `yt-dlp` harus terinstall dan tersedia di PATH environment variable. [Link Instalasi](https://github.com/yt-dlp/yt-dlp)


## Konfigurasi

Salin file `.env.example` menjadi `.env` lalu sesuaikan jika perlu.

Variabel:
- `PORT` (opsional): default `3000`
- `WEBHOOK_URL` (opsional): default `http://localhost:5678/webhook/2237a6b8-968a-4b5c-a1d6-4aff3dd28226`
- `AUDIO_CONCURRENCY` (opsional): default `2`


## Menjalankan

```bash
cd youtubetocourse
npm install
npm start
```

Buka `http://127.0.0.1:8787` di browser (atau sesuai `HOST`/`PORT`). Masukkan URL playlist, klik Preview untuk melihat data, atau Kirim ke Webhook untuk mengirim payload ke n8n.

## Format Payload

Contoh struktur yang dikirim ke webhook:

```json
{
  "source": "youtubetocourse",
  "playlist": {
    "id": "<playlistId>",
    "title": "<judul playlist>",
    "url": "<url>",
    "author": "<nama channel>",
    "total": 13
  },
  "items": [
    {
      "No": 1,
      "Judul Video": "1 Passion",
      "Durasi": "9:43",
      "Alamat Embed": "https://www.youtube.com/embed/xZiushqZukk",
      "videoId": "xZiushqZukk",
      "audioPath": "tmp/audio/xZiushqZukk.mp3"
    }
  ]
}
```

## Catatan

- Field `Durasi` diambil dari `ytpl` (`item.duration`), fallback ke `durationSec` jika tersedia.

- Jika Anda menjalankan n8n secara lokal, pastikan endpoint webhook sudah aktif dan dapat menerima request.

## Uji Cepat via curl

```bash
curl -X POST http://localhost:3000/api/preview \
  -H "Content-Type: application/json" \
  -d '{"playlistUrl":"https://www.youtube.com/playlist?list=PLLkAkU_XmXbQgYXlKxUVIBTu6QyZHK1ys"}'
```

```bash
curl -X POST http://localhost:3000/api/submit \
  -H "Content-Type: application/json" \
  -d '{"playlistUrl":"https://www.youtube.com/playlist?list=PLLkAkU_XmXbQgYXlKxUVIBTu6QyZHK1ys"}'
```



## Lisensi

Proyek ini tidak menyertakan lisensi khusus. Gunakan sesuai kebutuhan internal.
