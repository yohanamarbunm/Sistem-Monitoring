
// Mengambil artikel berita dari Google News via Apify (actor lhotanova/google-news-scraper),
// memetakan ke NewsArticle, deduplikasi terhadap artikel existing, dan menyimpan yang baru.
// Input: { keywords: string[], dateFrom?, dateTo?, maxPerQuery? }
// Output: { found, created, skipped, keywords }
const ACTOR_ID = 'lhotanova~google-news-scraper';
const TERMINAL = ['SUCCEEDED', 'FAILED', 'ABORTED', 'TIMED-OUT'];

export default async function(req, base44) {
  try {
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const keywords = Array.isArray(body.keywords)
      ? body.keywords.map(k => (k || '').trim()).filter(Boolean).slice(0, 10)
      : [];
    if (keywords.length === 0) {
      return Response.json({ error: 'Keyword wajib diisi' }, { status: 400 });
    }
    const maxPerQuery = Math.min(Math.max(Number(body.maxPerQuery) || 10, 1), 50);

    const token = process.env['APIFY_API_TOKEN'];
    if (!token) {
      return Response.json({ error: 'APIFY_API_TOKEN belum dikonfigurasi' }, { status: 500 });
    }

    // Build Apify actor input per keyword
    const buildInput = (kw) => {
      const input = { query: kw, language: 'ID:id', maxItems: maxPerQuery };
      if (body.dateFrom) input.dateFrom = String(body.dateFrom).slice(0, 10);
      if (body.dateTo) input.dateTo = String(body.dateTo).slice(0, 10);
      return input;
    };

    // Jalankan satu run per keyword secara paralel
    const runs = [];
    for (const kw of keywords) {
      const res = await fetch(`https://api.apify.com/v2/acts/${ACTOR_ID}/runs?token=${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildInput(kw))
      });
      if (!res.ok) {
        let msg = `Apify ${res.status}`;
        try { const j = await res.json(); if (j?.error?.message) msg += `: ${j.error.message}`; } catch (e) {}
        return Response.json({ error: msg });
      }
      const j = await res.json();
      if (j?.data?.id) {
        runs.push({ keyword: kw, runId: j.data.id, datasetId: j.data.defaultDatasetId, status: j.data.status });
      }
    }

    // Tunggu sampai semua run selesai (maks ~100 detik)
    for (let i = 0; i < 20; i++) {
      const pending = runs.filter(r => !TERMINAL.includes(r.status));
      if (pending.length === 0) break;
      await new Promise(r => setTimeout(r, 5000));
      for (const r of pending) {
        const sRes = await fetch(`https://api.apify.com/v2/actor-runs/${r.runId}?token=${encodeURIComponent(token)}`);
        if (sRes.ok) {
          const s = (await sRes.json())?.data;
          if (s?.status) r.status = s.status;
          if (s?.defaultDatasetId) r.datasetId = s.defaultDatasetId;
        }
      }
    }

    // Ambil hasil dari dataset tiap run
    const found = [];
    for (const r of runs) {
      if (r.status !== 'SUCCEEDED' || !r.datasetId) continue;
      const itemsRes = await fetch(`https://api.apify.com/v2/datasets/${r.datasetId}/items?token=${encodeURIComponent(token)}&clean=true&limit=${maxPerQuery}`);
      if (!itemsRes.ok) continue;
      const items = await itemsRes.json().catch(() => []);
      if (!Array.isArray(items)) continue;
      for (const it of items) found.push({ keyword: r.keyword, item: it });
    }

    if (found.length === 0 && runs.every(r => !TERMINAL.includes(r.status))) {
      return Response.json({ error: 'Apify belum selesai memproses permintaan. Coba lagi.' });
    }
    const failed = runs.find(r => r.status === 'FAILED' || r.status === 'ABORTED' || r.status === 'TIMED-OUT');
    if (found.length === 0 && failed) {
      return Response.json({ error: `Apify run ${failed.status.toLowerCase()} untuk kata kunci "${failed.keyword}"` });
    }

    // Load MediaSources for media_name -> media_source_id matching
    const mediaSources = await base44.entities.MediaSource.list();
    const onlineMedia = (mediaSources || []).filter(m => m.tipe_media === 'Media Online');
    const matchMedia = (src) => {
      if (!src) return null;
      const s = String(src).toLowerCase();
      for (const m of onlineMedia) {
        const n = (m.nama_media || '').toLowerCase();
        if (n && (s.includes(n) || n.includes(s))) return m.id;
      }
      return null;
    };

    // Map Apify items -> NewsArticle shape
    const mapped = found.map(({ keyword, item: it }) => {
      const judul = it.title || it.headline || it.name || '';
      const url = it.link || it.url || it.guid || '';
      const tRaw = it.publishedAt || it.date || it.publishDate || it.timestamp || '';
      const d = tRaw ? new Date(tRaw) : null;
      const iso = d && !isNaN(d.getTime()) ? d.toISOString() : new Date().toISOString();
      const isi = it.description || it.summary || it.snippet || it.text || '';
      const media_name = it.source || it.publisher || it.publisherName || '';
      return {
        judul: String(judul).slice(0, 500),
        url: String(url).slice(0, 1000),
        tanggal: iso,
        isi: String(isi).slice(0, 5000),
        media_name: media_name ? String(media_name).slice(0, 200) : 'Google News',
        media_source_id: matchMedia(media_name),
        kata_kunci: [keyword],
        is_demo: false
      };
    }).filter(a => a.judul);

    // Dedup terhadap artikel existing (by URL)
    const recent = await base44.entities.NewsArticle.list('-tanggal', 1000);
    const existingUrls = new Set((recent || []).map(a => (a.url || '').toLowerCase()).filter(Boolean));
    const seen = new Set();
    const uniqueNew = mapped.filter(a => {
      const k = (a.url || '').toLowerCase();
      if (!k || existingUrls.has(k) || seen.has(k)) return false;
      seen.add(k);
      return true;
    });

    let created = 0;
    for (let i = 0; i < uniqueNew.length; i += 50) {
      const batch = uniqueNew.slice(i, i + 50);
      await base44.entities.NewsArticle.bulkCreate(batch);
      created += batch.length;
    }

    return Response.json({
      found: mapped.length,
      created,
      skipped: mapped.length - created,
      keywords
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}