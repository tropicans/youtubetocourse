const $ = (sel) => document.querySelector(sel);

const form = $('#playlist-form');
const previewBtn = $('#previewBtn');
const submitBtn = $('#submitBtn');
const messageEl = $('#message');
const resultEl = $('#result');
const metaEl = $('#meta');
const tbody = document.querySelector('#items-table tbody');

let processedPayload = null;

function setMessage(type, text) {
  messageEl.className = `alert alert-${type}`;
  messageEl.textContent = text;
  messageEl.classList.remove('hidden');
}

function clearMessage() {
  messageEl.className = 'hidden';
  messageEl.textContent = '';
}

function renderTable(items) {
  tbody.innerHTML = '';
  for (const row of items) {
    const tr = document.createElement('tr');
    tr.dataset.videoid = row.videoId;
    const audioPath = row.audioPath;
    let audioCell = '';
    if (audioPath && audioPath.startsWith('Error:')) {
      audioCell = `<span class="text-danger" title="${audioPath}">Error</span>`;
    } else if (audioPath) {
      audioCell = `<a href="/${audioPath}" target="_blank">Download</a>`;
    }

    tr.innerHTML = `
      <td>${row.No}</td>
      <td>${row['Judul Video']}</td>
      <td>${row.Durasi}</td>
      <td><a href="${row['Alamat Embed']}" target="_blank" rel="noopener">${row['Alamat Embed']}</a></td>
      <td>${row.videoId}</td>
      <td>${audioCell}</td>
    `;
    tbody.appendChild(tr);
  }
}

async function callApi(path, payload) {
  const resp = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!resp.ok) {
    let msg = resp.statusText;
    try {
      const data = await resp.clone().json();
      if (data?.error) msg = typeof data.error === 'string' ? data.error : JSON.stringify(data.error);
      else msg = JSON.stringify(data);
    } catch (_) {
      try { msg = await resp.text(); } catch (_) {}
    }
    throw new Error(msg);
  }
  return resp.json();
}

previewBtn.addEventListener('click', async () => {
  clearMessage();
  processedPayload = null;
  submitBtn.disabled = true;
  previewBtn.disabled = true;

  const playlistUrl = $('#playlistUrl').value.trim();
  if (!playlistUrl) {
    previewBtn.disabled = false;
    return setMessage('danger', 'Masukkan URL playlist terlebih dahulu.');
  }

  try {
    setMessage('info', 'Memproses audio dan memuat preview, mohon tunggu... Ini mungkin butuh waktu beberapa menit tergantung jumlah video.');
    const data = await callApi('/api/preview', { playlistUrl });
    
    processedPayload = {
      source: 'youtubetocourse',
      playlist: data.playlist,
      items: data.items
    };

    renderTable(data.items || []);
    metaEl.innerHTML = `<strong>${data.playlist.title || ''}</strong> — Total video: ${data.playlist.total}`;
    resultEl.classList.remove('hidden');
    setMessage('success', 'Proses audio selesai. Silakan periksa hasilnya dan klik Kirim ke Webhook jika sudah sesuai.');
    submitBtn.disabled = false;

  } catch (e) {
    setMessage('danger', e.message || 'Gagal memuat preview.');
  } finally {
    previewBtn.disabled = false;
  }
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!processedPayload) {
    return setMessage('danger', 'Silakan klik "Proses Audio & Preview" terlebih dahulu.');
  }

  clearMessage();
  submitBtn.disabled = true;
  previewBtn.disabled = true;

  try {
    setMessage('info', 'Mengirim ke webhook…');
    await callApi('/api/submit', { payload: processedPayload });
    setMessage('success', 'Berhasil terkirim ke webhook.');
  } catch (e) {
    setMessage('danger', e?.message || 'Gagal mengirim ke webhook.');
  } finally {
    submitBtn.disabled = false;
    previewBtn.disabled = false;
  }
});
