import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import crawlArticle, { crawlArticleUrls, } from "@/lib/operations/crawlArticleContentFromApify.server";
const mocks = vi.hoisted(() => ({
    fetchPublicUrl: vi.fn(),
    validatePublicUrl: vi.fn(),
}));
vi.mock("../lib/server-url-safety.server", () => ({
    fetchPublicUrl: mocks.fetchPublicUrl,
    validatePublicUrl: mocks.validatePublicUrl,
}));
const ARTICLE_TEXT = `RSUP H. Adam Malik provides specialist hospital services and patient care. ${"Doctors and health workers provide services for patients across the region. ".repeat(5)}`;
const ARTICLE_URL = "https://news.example.org/article";
function jsonLdHtml(articleBody = ARTICLE_TEXT, extra = "") {
    const jsonLd = JSON.stringify({
        "@type": "NewsArticle",
        headline: "RSUP H. Adam Malik expands hospital services",
        datePublished: "2026-12-12T10:00:00Z",
        articleBody,
    });
    return `<html><head><link rel="canonical" href="${ARTICLE_URL}">${extra}<script type="application/ld+json">${jsonLd}</script></head></html>`;
}
function setHtmlResponse(html, finalUrl = ARTICLE_URL) {
    mocks.fetchPublicUrl.mockImplementation(async (requestedUrl, options) => {
        await mocks.validatePublicUrl(requestedUrl);
        options.onFinalUrl(finalUrl);
        return new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } });
    });
}
describe("direct article content extraction", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.validatePublicUrl.mockImplementation(async (url) => {
            if (url.includes("private-dns.example"))
                throw new Error("Non-public DNS result");
            return url;
        });
        setHtmlResponse(jsonLdHtml());
    });
    afterEach(() => {
        vi.unstubAllEnvs();
        vi.unstubAllGlobals();
    });
    it("extracts JSON-LD articleBody and canonical metadata", async () => {
        const [item] = await crawlArticleUrls([ARTICLE_URL]);
        expect(item).toMatchObject({
            requestedUrl: ARTICLE_URL,
            canonicalUrl: ARTICLE_URL,
            title: "RSUP H. Adam Malik expands hospital services",
            publishedAt: "2026-12-12T10:00:00Z",
            status: "extracted",
            text: expect.stringContaining("specialist hospital services"),
        });
        expect(mocks.fetchPublicUrl).toHaveBeenCalledWith(ARTICLE_URL, expect.objectContaining({
            method: "GET",
            maxRedirects: 5,
            maxResponseBytes: 2 * 1024 * 1024,
        }));
    });
    it("falls back to article, main, and relevant paragraph elements", async () => {
        const articleHtml = `<article><h1>Article title</h1><p>${ARTICLE_TEXT}</p></article>`;
        setHtmlResponse(articleHtml);
        await expect(crawlArticleUrls([ARTICLE_URL])).resolves.toMatchObject([
            { status: "extracted", text: expect.stringContaining("patient care") },
        ]);
        setHtmlResponse(`<main><h1>Main title</h1><p>${ARTICLE_TEXT}</p></main>`);
        await expect(crawlArticleUrls([ARTICLE_URL])).resolves.toMatchObject([
            { status: "extracted", text: expect.stringContaining("patient care") },
        ]);
        setHtmlResponse(`<p>${ARTICLE_TEXT}</p><p>Another relevant paragraph with details.</p>`);
        await expect(crawlArticleUrls([ARTICLE_URL])).resolves.toMatchObject([
            { status: "extracted", text: expect.stringContaining("patient care") },
        ]);
    });
    it("reports metadata-only pages as summary_only without using the summary as content", async () => {
        setHtmlResponse(`<html><head><title>Article title</title><meta name="description" content="A short report about hospital services."></head><body><nav>Home</nav></body></html>`);
        const [item] = await crawlArticleUrls([ARTICLE_URL]);
        expect(item).toMatchObject({
            status: "summary_only",
            text: "",
            summary: "A short report about hospital services.",
        });
    });
    it.each([
        [403, "access_denied"],
        [429, "rate_limited"],
        [503, "upstream_error"],
    ])("returns an explicit status for HTTP %s", async (httpStatus, status) => {
        mocks.fetchPublicUrl.mockResolvedValue(new Response("denied", { status: httpStatus, headers: { "content-type": "text/html" } }));
        await expect(crawlArticleUrls([ARTICLE_URL])).resolves.toMatchObject([{ status }]);
    });
    it("reports request timeouts and oversized response failures", async () => {
        mocks.fetchPublicUrl.mockRejectedValueOnce(Object.assign(new Error("request aborted"), { name: "AbortError" }));
        await expect(crawlArticleUrls([ARTICLE_URL])).resolves.toMatchObject([{ status: "timeout" }]);
        mocks.fetchPublicUrl.mockRejectedValueOnce(new Error("Ukuran respons melebihi batas."));
        await expect(crawlArticleUrls([ARTICLE_URL])).resolves.toMatchObject([{ status: "too_large" }]);
    });
    it("rejects private input URLs before making a request", async () => {
        await expect(crawlArticleUrls(["http://127.0.0.1/private"])).rejects.toThrow(/bukan website publik/);
        expect(mocks.fetchPublicUrl).not.toHaveBeenCalled();
    });
    it("uses direct HTTP without an Apify token, Actor, or proxy configuration", async () => {
        vi.stubEnv("APIFY_API_TOKEN", "");
        vi.stubEnv("APIFY_WEBSITE_CONTENT_CRAWLER_USE_APIFY_PROXY", "false");
        vi.stubEnv("APIFY_WEBSITE_CONTENT_CRAWLER_PROXY_URLS", "");
        const [item] = await crawlArticleUrls([ARTICLE_URL]);
        expect(item.status).toBe("extracted");
        expect(mocks.fetchPublicUrl).toHaveBeenCalledOnce();
        expect(mocks.fetchPublicUrl.mock.calls[0][0]).toBe(ARTICLE_URL);
        expect(mocks.fetchPublicUrl.mock.calls[0][0]).not.toContain("api.apify.com");
    });
    it("keeps requested identities distinct when different URLs redirect to one destination", async () => {
        const requestedUrls = [`${ARTICLE_URL}/source-one`, `${ARTICLE_URL}/source-two`];
        const redirectedUrl = `${ARTICLE_URL}/shared-destination`;
        const html = jsonLdHtml().replace(`href="${ARTICLE_URL}"`, `href="${redirectedUrl}"`);
        mocks.fetchPublicUrl.mockImplementation(async (requestedUrl, options) => {
            await mocks.validatePublicUrl(requestedUrl);
            options.onFinalUrl(redirectedUrl);
            return new Response(html, { headers: { "content-type": "text/html" } });
        });
        const items = await crawlArticleUrls(requestedUrls);
        expect(items.map((item) => item.requestedUrl)).toEqual(requestedUrls);
        expect(items.map((item) => item.canonicalUrl)).toEqual([redirectedUrl, redirectedUrl]);
    });
    it("does not overwrite content already present on an article", async () => {
        const fetchPublicUrl = mocks.fetchPublicUrl;
        const update = vi.fn();
        const article = {
            id: "article-id",
            url: ARTICLE_URL,
            judul: "Requested article",
            isi: "Existing verified article text",
        };
        const base44 = {
            auth: { me: vi.fn().mockResolvedValue({ id: "user-id" }) },
            entities: { NewsArticle: { get: vi.fn().mockResolvedValue(article), update } },
            supabase: { from: vi.fn() },
        };
        const response = await crawlArticle(new Request("https://sikom.internal/operation", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ article_id: "article-id" }),
        }), base44);
        expect(await response.json()).toMatchObject({
            updated: false,
            status: "already_has_content",
        });
        expect(fetchPublicUrl).not.toHaveBeenCalled();
        expect(base44.supabase.from).not.toHaveBeenCalled();
        expect(update).not.toHaveBeenCalled();
    });
    it("conditionally stores and verifies extracted text only while isi is empty", async () => {
        const article = {
            id: "article-id",
            url: ARTICLE_URL,
            judul: "Requested article",
            isi: "",
        };
        const updateQuery = {
            update: vi.fn(),
            eq: vi.fn(),
            or: vi.fn(),
            select: vi.fn(),
            maybeSingle: vi.fn(),
        };
        updateQuery.update.mockImplementation(() => updateQuery);
        updateQuery.eq.mockImplementation(() => updateQuery);
        updateQuery.or.mockImplementation(() => updateQuery);
        updateQuery.select.mockImplementation(() => updateQuery);
        updateQuery.maybeSingle.mockImplementation(async () => ({
            data: { id: article.id, isi: updateQuery.update.mock.calls[0][0].isi },
            error: null,
        }));
        const base44 = {
            auth: { me: vi.fn().mockResolvedValue({ id: "user-id" }) },
            entities: { NewsArticle: { get: vi.fn().mockResolvedValue(article) } },
            supabase: { from: vi.fn(() => updateQuery) },
        };
        const response = await crawlArticle(new Request("https://sikom.internal/operation", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ article_id: article.id }),
        }), base44);
        expect(await response.json()).toMatchObject({ updated: true, status: "saved" });
        expect(updateQuery.update).toHaveBeenCalledWith({ isi: ARTICLE_TEXT.trim() });
        expect(updateQuery.eq).toHaveBeenCalledWith("id", article.id);
        expect(updateQuery.or).toHaveBeenCalledWith('isi.is.null,isi.eq.""');
        expect(updateQuery.select).toHaveBeenCalledWith("id,isi");
    });
    it("does not store a metadata summary as article content", async () => {
        setHtmlResponse(`<meta name="description" content="Summary only, no full article body is available.">`);
        const article = { id: "article-id", url: ARTICLE_URL, isi: "" };
        const base44 = {
            auth: { me: vi.fn().mockResolvedValue({ id: "user-id" }) },
            entities: { NewsArticle: { get: vi.fn().mockResolvedValue(article), update: vi.fn() } },
            supabase: { from: vi.fn() },
        };
        const response = await crawlArticle(new Request("https://sikom.internal/operation", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ article_id: article.id }),
        }), base44);
        expect(await response.json()).toMatchObject({ updated: false, status: "summary_only" });
        expect(base44.supabase.from).not.toHaveBeenCalled();
    });
});
