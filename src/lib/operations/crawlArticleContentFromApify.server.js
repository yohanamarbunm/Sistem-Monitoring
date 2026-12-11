
// Mengambil isi lengkap artikel dari URL-nya via Apify (actor apify/website-content-crawler),
// lalu menyimpan teksnya ke field `isi` pada NewsArticle.
// Input: { article_id: string }
// Output: { updated, chars, title } | { error }
import { isPublicArticleUrl, normalizeArticleUrl } from "../news-discovery";

const ACTOR_ID = 'apify~website-content-crawler';

export async function crawlArticleUrls(urls) {
  const token = process.env['APIFY_API_TOKEN'];
  if (!token) throw new Error('APIFY_API_TOKEN belum dikonfigurasi');
  if (!Array.isArray(urls) || urls.length === 0 || urls.length > 10) {
    throw new Error('Jumlah URL crawling harus antara 1 dan 10');
  }

  const normalizedUrls = urls.map(normalizeArticleUrl);
  if (normalizedUrls.some(url => !url || !isPublicArticleUrl(url))) {
    throw new Error('URL artikel tidak valid atau bukan website publik');
  }

  const actorInput = {
    startUrls: normalizedUrls.map(url => ({ url })),
    crawlerType: 'cheerio',
    maxCrawlPages: normalizedUrls.length,
    maxCrawlDepth: 0,
    maxConcurrency: 1,
    maxResults: normalizedUrls.length,
    respectRobotsTxtFile: true,
    blockMedia: true,
    saveMarkdown: false,
    saveScreenshots: false,
    removeCookieWarnings: true,
    htmlTransformer: 'readableText',
    proxyConfiguration: { useApifyProxy: false }
  };
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 95000);
  let apiRes;
  try {
    const apiUrl = `https://api.apify.com/v2/acts/${ACTOR_ID}/run-sync-get-dataset-items?token=${encodeURIComponent(token)}&timeout=90`;
    apiRes = await fetch(apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(actorInput),
      signal: controller.signal
    });
  } finally {
    clearTimeout(timeout);
  }

  if (!apiRes.ok) {
    const errText = await apiRes.text().catch(() => '');
    let message = `Apify ${apiRes.status}`;
    try {
      const payload = JSON.parse(errText);
      if (payload?.error?.message) message += `: ${payload.error.message}`;
    } catch {
      if (errText) message += `: ${errText.slice(0, 150)}`;
    }
    throw new Error(message);
  }

  const payload = await apiRes.json();
  const items = Array.isArray(payload) ? payload : (Array.isArray(payload?.items) ? payload.items : []);
  return items.map((item, index) => {
    const metadata = item?.metadata || {};
    const url = normalizeArticleUrl(item?.url || item?.loadedUrl || normalizedUrls[index]);
    return {
      url,
      canonicalUrl: normalizeArticleUrl(item?.canonicalUrl || item?.canonical_url || metadata.canonicalUrl || url),
      title: String(item?.title || metadata.title || '').trim(),
      text: String(item?.text || item?.markdown || '').trim(),
      publishedAt: item?.datePublished || item?.date_published || item?.publishDate || item?.publishedAt || metadata.datePublished || metadata.publishedTime || null
    };
  });
}

export default async function(req, base44) {
  try {
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const articleId = String(body.article_id || '').trim();
    if (!articleId) {
      return Response.json({ error: 'article_id wajib diisi' }, { status: 400 });
    }

    const article = await base44.entities.NewsArticle.get(articleId);
    if (!article || !article.url) {
      return Response.json({ error: 'Artikel tidak ditemukan atau tidak memiliki URL' }, { status: 404 });
    }

    const items = await crawlArticleUrls([article.url]);
    const normalizedArticleUrl = normalizeArticleUrl(article.url);
    const item = items.find(result => result.url === normalizedArticleUrl) || items[0];
    const text = item?.text || '';
    if (!text) {
      return Response.json({ error: 'Konten halaman tidak dapat dibaca (mis. halaman butuh JavaScript atau diblokir)' });
    }

    const isi = text.slice(0, 15000);
    await base44.entities.NewsArticle.update(articleId, { isi });

    return Response.json({
      updated: true,
      chars: isi.length,
      title: String(item.title || article.judul || '').slice(0, 200)
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}