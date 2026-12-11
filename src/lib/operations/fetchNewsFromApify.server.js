
// Mengambil kandidat dari Google News menggunakan actor Apify yang sudah terdaftar.
const ACTOR_ID = 'lhotanova~google-news-scraper';
const TERMINAL = ['SUCCEEDED', 'FAILED', 'ABORTED', 'TIMED-OUT'];

export async function searchNewsWithApify({ keywords, dateFrom, dateTo, maxPerQuery = 10 }) {
  const token = process.env['APIFY_API_TOKEN'];
  if (!token) throw new Error('APIFY_API_TOKEN belum dikonfigurasi');
  if (!Array.isArray(keywords) || keywords.length === 0) throw new Error('Keyword wajib diisi');

  const limit = Math.min(Math.max(Number(maxPerQuery) || 10, 1), 50);
  const runs = [];
  for (const keyword of keywords.slice(0, 10)) {
    const input = { query: keyword, language: 'ID:id', maxItems: limit };
    if (dateFrom) input.dateFrom = String(dateFrom).slice(0, 10);
    if (dateTo) input.dateTo = String(dateTo).slice(0, 10);
    const response = await fetch(`https://api.apify.com/v2/acts/${ACTOR_ID}/runs?token=${encodeURIComponent(token)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    if (!response.ok) {
      let message = `Apify ${response.status}`;
      try {
        const payload = await response.json();
        if (payload?.error?.message) message += `: ${payload.error.message}`;
      } catch {}
      throw new Error(message);
    }
    const payload = await response.json();
    if (payload?.data?.id) {
      runs.push({
        keyword,
        runId: payload.data.id,
        datasetId: payload.data.defaultDatasetId,
        status: payload.data.status,
      });
    }
  }

  for (let attempt = 0; attempt < 20; attempt += 1) {
    const pending = runs.filter(run => !TERMINAL.includes(run.status));
    if (pending.length === 0) break;
    await new Promise(resolve => setTimeout(resolve, 5000));
    for (const run of pending) {
      const response = await fetch(`https://api.apify.com/v2/actor-runs/${run.runId}?token=${encodeURIComponent(token)}`);
      if (!response.ok) continue;
      const payload = (await response.json())?.data;
      if (payload?.status) run.status = payload.status;
      if (payload?.defaultDatasetId) run.datasetId = payload.defaultDatasetId;
    }
  }

  const found = [];
  for (const run of runs) {
    if (run.status !== 'SUCCEEDED' || !run.datasetId) continue;
    const response = await fetch(`https://api.apify.com/v2/datasets/${run.datasetId}/items?token=${encodeURIComponent(token)}&clean=true&limit=${limit}`);
    if (!response.ok) continue;
    const items = await response.json().catch(() => []);
    if (!Array.isArray(items)) continue;
    for (const item of items) found.push({ keyword: run.keyword, item });
  }

  if (found.length === 0 && runs.every(run => !TERMINAL.includes(run.status))) {
    throw new Error('Apify belum selesai memproses permintaan. Coba lagi.');
  }
  const failed = runs.find(run => ['FAILED', 'ABORTED', 'TIMED-OUT'].includes(run.status));
  if (found.length === 0 && failed) {
    throw new Error(`Apify run ${failed.status.toLowerCase()} untuk kata kunci "${failed.keyword}"`);
  }

  const articles = found.map(({ keyword, item }) => {
    const publishedAtValue = item.publishedAt || item.date || item.publishDate || item.timestamp || '';
    const publishedAtDate = publishedAtValue ? new Date(publishedAtValue) : null;
    return {
      title: String(item.title || item.headline || item.name || '').trim(),
      url: String(item.link || item.url || item.guid || '').trim(),
      publishedAt: publishedAtDate && !Number.isNaN(publishedAtDate.getTime()) ? publishedAtDate.toISOString() : null,
      summary: String(item.description || item.summary || item.snippet || '').trim(),
      mediaName: String(item.source || item.publisher || item.publisherName || '').trim(),
      provider: 'Apify Google News',
      keywords: [keyword],
    };
  }).filter(article => article.title && article.url);

  return {
    articles,
    runs: runs.map(({ keyword, status }) => ({ keyword, status })),
  };
}

export default async function(req, base44) {
  try {
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const keywords = Array.isArray(body.keywords)
      ? body.keywords.map(keyword => String(keyword || '').trim()).filter(Boolean).slice(0, 10)
      : [];
    if (keywords.length === 0) {
      return Response.json({ error: 'Keyword wajib diisi' }, { status: 400 });
    }

    const result = await searchNewsWithApify({
      keywords,
      dateFrom: body.dateFrom,
      dateTo: body.dateTo,
      maxPerQuery: body.maxPerQuery,
    });
    const mediaSources = await base44.entities.MediaSource.list();
    const onlineMedia = (mediaSources || []).filter(source => source.tipe_media === 'Media Online');
    const matchMedia = (name) => {
      const normalizedName = String(name || '').toLowerCase();
      return onlineMedia.find(source => {
        const sourceName = String(source.nama_media || '').toLowerCase();
        return sourceName && (normalizedName.includes(sourceName) || sourceName.includes(normalizedName));
      })?.id || null;
    };

    const mapped = result.articles.map(article => ({
      judul: article.title.slice(0, 500),
      url: article.url.slice(0, 1000),
      tanggal: article.publishedAt || new Date().toISOString(),
      isi: article.summary.slice(0, 5000),
      media_name: article.mediaName ? article.mediaName.slice(0, 200) : 'Google News',
      media_source_id: matchMedia(article.mediaName),
      kata_kunci: article.keywords,
      is_demo: false,
    }));

    const recent = await base44.entities.NewsArticle.list('-tanggal', 1000);
    const existingUrls = new Set((recent || []).map(article => (article.url || '').toLowerCase()).filter(Boolean));
    const seen = new Set();
    const uniqueNew = mapped.filter(article => {
      const url = (article.url || '').toLowerCase();
      if (!url || existingUrls.has(url) || seen.has(url)) return false;
      seen.add(url);
      return true;
    });

    let created = 0;
    for (let index = 0; index < uniqueNew.length; index += 50) {
      const batch = uniqueNew.slice(index, index + 50);
      await base44.entities.NewsArticle.bulkCreate(batch);
      created += batch.length;
    }

    return Response.json({
      found: mapped.length,
      created,
      skipped: mapped.length - created,
      keywords,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}