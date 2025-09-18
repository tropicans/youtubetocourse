import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import axios from 'axios';
import ytpl from 'ytpl';
import pLimit from 'p-limit';
import fs from 'fs';
import fsp from 'fs/promises';
import { pipeline } from 'stream/promises';
import { spawn } from 'child_process';
import ffmpegPath from 'ffmpeg-static';

import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const app = express();
const PORT = Number(process.env.PORT) || 8787;
const HOST = process.env.HOST || '127.0.0.1';
const WEBHOOK_URL = process.env.WEBHOOK_URL || 'http://localhost:5678/webhook/2237a6b8-968a-4b5c-a1d6-4aff3dd28226';
const AUDIO_CONCURRENCY = Number(process.env.AUDIO_CONCURRENCY) || 2;
const AUDIO_STORAGE_PATH = process.env.AUDIO_PATH || path.join(rootDir, 'tmp', 'audio');
const AUDIO_PUBLIC_ROUTE = '/audio_files';


app.use(cors());
app.use(express.json());
app.use(express.static(path.join(rootDir, 'public')));
app.use(AUDIO_PUBLIC_ROUTE, express.static(AUDIO_STORAGE_PATH));

app.get('/health', (req, res) => {
  res.json({ ok: true });
});

function formatDurationFromSeconds(totalSec) {
  if (typeof totalSec !== 'number' || !isFinite(totalSec)) return '';
  const m = Math.floor(totalSec / 60);
  const s = Math.floor(totalSec % 60)
    .toString()
    .padStart(2, '0');
  return `${m}:${s}`;
}

async function parsePlaylist(playlistUrl) {
  const id = await ytpl.getPlaylistID(playlistUrl);
  const playlist = await ytpl(id, { pages: Infinity });

  const items = (playlist.items || []).map((item, idx) => {
    const duration = item.duration || formatDurationFromSeconds(item.durationSec);
    const embed = `https://www.youtube.com/embed/${item.id}`;
    return {
      No: idx + 1,
      'Judul Video': item.title || '',
      Durasi: duration || '',
      'Alamat Embed': embed,
      videoId: item.id || ''
    };
  });

  return {
    id,
    title: playlist.title,
    url: playlist.url || playlistUrl,
    author: playlist.author?.name || '',
    total: items.length,
    items
  };
}



function sanitizeFilename(name) {
  return name.replace(/[^a-z0-9\s\._-]/gi, '_').replace(/\s+/g, ' ');
}

async function downloadAudio(videoId, playlistTitle) {
  const sanitizedTitle = sanitizeFilename(playlistTitle);
  const audioDir = path.join(AUDIO_STORAGE_PATH, sanitizedTitle);
  await fsp.mkdir(audioDir, { recursive: true });

  const url = `https://www.youtube.com/watch?v=${videoId}`;
  const filePath = path.join(audioDir, `${videoId}.mp3`);

  await new Promise((resolve, reject) => {
    const args = [
      '-x', // extract audio
      '--audio-format', 'mp3',
      '-o', path.join(audioDir, `${videoId}.%(ext)s`),
      url
    ];
    const p = spawn('yt-dlp', args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let errOut = '';
    p.stderr.on('data', (d) => { errOut += d.toString(); });
    p.on('error', reject);
    p.on('close', (code) => {
      if (code === 0) resolve(undefined);
      else reject(new Error(`yt-dlp exited ${code}: ${errOut}`));
    });
  });

  return filePath;
}



async function extractAudioForItems(items, playlistTitle) {
  const limit = pLimit(AUDIO_CONCURRENCY);
  const jobs = items.map((it) => limit(async () => {
    try {
      const mp3Path = await downloadAudio(it.videoId, playlistTitle);
      const audioPath = mp3Path;
      return { ...it, audioPath };
    } catch (e) {
      console.error('Error extracting audio for videoId:', it.videoId, e);
      const msg = e?.message || 'audio_extraction_failed';
      return { ...it, audioPath: `Error: ${msg}` };
    }
  }));
  return Promise.all(jobs);
}

app.post('/api/preview', async (req, res) => {
  try {
    const { playlistUrl } = req.body || {};
    if (!playlistUrl || typeof playlistUrl !== 'string') {
      return res.status(400).json({ error: 'playlistUrl diperlukan' });
    }
    const parsed = await parsePlaylist(playlistUrl.trim());
    const itemsWithAudio = await extractAudioForItems(parsed.items, parsed.title);
    res.json({ ok: true, playlist: { id: parsed.id, title: parsed.title, url: parsed.url, total: parsed.total }, items: itemsWithAudio });
  } catch (err) {
    const status = err?.response?.status || 500;
    const raw = err?.response?.data ?? err?.message ?? 'Unknown error';
    const message = typeof raw === 'string' ? raw : JSON.stringify(raw);
    res.status(status >= 400 && status < 600 ? status : 500).json({ ok: false, error: message });
  }
});

app.post('/api/submit', async (req, res) => {
  console.log('Received /api/submit request');
  try {
    const { payload } = req.body || {}; // The frontend will send the whole payload
    if (!payload || !payload.playlist || !payload.items) {
      console.error('Invalid payload received');
      return res.status(400).json({ error: 'payload diperlukan' });
    }

    console.log(`Sending payload to webhook: ${WEBHOOK_URL}`);
    // console.log('Payload:', JSON.stringify(payload, null, 2));

    const webhookResp = await axios.post(WEBHOOK_URL, payload, {
      headers: { 'Content-Type': 'application/json' }
    });

    console.log(`Webhook response status: ${webhookResp.status}`);

    res.json({
      ok: true,
      sentTo: WEBHOOK_URL,
      webhookStatus: webhookResp.status,
      playlist: payload.playlist,
      items: payload.items
    });
  } catch (err) {
    console.error('Error sending to webhook:', err?.message);
    if (err.response) {
      console.error('Webhook error response data:', err.response.data);
    }
    const status = err?.response?.status || 500;
    const raw = err?.response?.data ?? err?.message ?? 'Unknown error';
    const message = typeof raw === 'string' ? raw : JSON.stringify(raw);
    res.status(status >= 400 && status < 600 ? status : 500).json({ ok: false, error: message });
  }
});

app.get('*', (req, res) => {
  res.sendFile(path.join(rootDir, 'public', 'index.html'));
});

app.listen(PORT, HOST, () => {
  console.log(`Server berjalan di http://${HOST}:${PORT}`);
});
