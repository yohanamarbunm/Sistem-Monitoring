
// Mengambil isi lengkap artikel dari URL-nya via Apify (actor apify/website-content-crawler),
// lalu menyimpan teksnya ke field `isi` pada NewsArticle.
// Input: { article_id: string }
// Output: { updated, chars, title } | { error }
const ACTOR_ID = 'apify~website-content-crawler';

export default async function(req, base44) {
  try {
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const articleId = String(body.article_id || '').trim();
    if (!articleId) {
      return Response.json({ error: 'article_id wajib diisi' }, { status: 400 });
    }

    const token = process.env['APIFY_API_TOKEN'];
    if (!token) {
      return Response.json({ error: 'APIFY_API_TOKEN belum dikonfigurasi' }, { status: 500 });
    }

    const article = await base44.entities.NewsArticle.get(articleId);
    if (!article || !article.url) {
      return Response.json({ error: 'Artikel tidak ditemukan atau tidak memiliki URL' }, { status: 404 });
    }

    // Jalankan crawler hanya untuk 1 halaman (URL artikel), hemat kuota Apify
    const actorInput = {
      startUrls: [{ url: article.url }],
      crawlerType: 'cheerio',
      maxCrawlPages: 1,
      maxResults: 5,
      respectRobotsTxtFile: true,
      blockMedia: true,
      saveMarkdown: false,
      saveScreenshots: false,
      removeCookieWarnings: true,
      htmlTransformer: 'readableText',
      proxyConfiguration: { useApifyProxy: false }
    };

    const apiUrl = `https://api.apify.com/v2/acts/${ACTOR_ID}/run-sync-get-dataset-items?token=${encodeURIComponent(token)}&timeout=90`;
    const apiRes = await fetch(apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(actorInput)
    });
    if (!apiRes.ok) {
      const errText = await apiRes.text().catch(() => '');
      // kembalikan 200 + field error agar pesan asli dari Apify sampai ke UI
      let msg = `Apify ${apiRes.status}`;
      try { const j = JSON.parse(errText); if (j?.error?.message) msg += `: ${j.error.message}`; } catch (e) { if (errText) msg += `: ${errText.slice(0, 150)}`; }
      return Response.json({ error: msg });
    }
    const items = await apiRes.json().catch(() => []);
    const arr = Array.isArray(items) ? items : (items && Array.isArray(items.items) ? items.items : []);

    // pilih item yang URL-nya cocok dengan artikel; fallback ke item pertama
    const norm = (u) => String(u || '').replace(/\/+$/, '').toLowerCase();
    const item = arr.find(it => norm(it.url) === norm(article.url)) || arr[0];
    const text = String(item?.text || item?.markdown || '').trim();
    if (!text) {
      return Response.json({ error: 'Konten halaman tidak dapat dibaca (mis. halaman butuh JavaScript atau diblokir)' });
    }

    const isi = text.slice(0, 15000);
    await base44.entities.NewsArticle.update(articleId, { isi });

    return Response.json({
      updated: true,
      chars: isi.length,
      title: String(item?.title || article.judul || '').slice(0, 200)
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}