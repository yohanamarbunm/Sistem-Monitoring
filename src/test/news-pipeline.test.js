import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fetchNewsFromApify from "@/lib/operations/fetchNewsFromApify.server";
import discoverNews from "@/lib/operations/discoverNews.server";
import { normalizeArticleUrl } from "@/lib/news-discovery";
const mocks = vi.hoisted(() => ({
    searchNewsWithApify: vi.fn(),
    resumeNewsWithApify: vi.fn(),
    crawlArticleUrls: vi.fn(),
    fetchPublicUrl: vi.fn(),
}));
vi.mock("@/lib/operations/apifyNewsProvider.server.js", () => ({
    resumeNewsWithApify: mocks.resumeNewsWithApify,
    searchNewsWithApify: mocks.searchNewsWithApify,
}));
vi.mock("@/lib/operations/crawlArticleContentFromApify.server", () => ({
    crawlArticleUrls: mocks.crawlArticleUrls,
}));
vi.mock("@/lib/server-url-safety.server", () => ({
    fetchPublicUrl: mocks.fetchPublicUrl,
}));
const candidate = {
    title: "RSUP H. Adam Malik mengembangkan layanan baru",
    url: "https://news.example.org/article/?utm_source=apify",
    summary: "Ringkasan singkat yang tidak boleh disimpan sebagai isi.",
    mediaName: "Unverified Publisher Name",
    provider: "Apify Google News",
    keywords: ["RSUP H. Adam Malik"],
    publishedAt: null,
    discoveredAt: null,
};
const articleText = `Konten hasil crawling yang cukup panjang dan berisi informasi layanan rumah sakit. ${"Informasi layanan pasien dan tenaga kesehatan. ".repeat(5)}`;
function makeBase44(existing = []) {
    const storedArticles = [...existing];
    const bulkCreate = vi.fn(async (rows) => {
        const savedRows = rows.map((row, index) => ({
            ...row,
            id: `saved-${storedArticles.length + index + 1}`,
        }));
        storedArticles.push(...savedRows);
        return savedRows;
    });
    const mediaCreate = vi.fn();
    const query = {
        select: vi.fn(function () {
            return this;
        }),
        order: vi.fn(function () {
            return this;
        }),
        range: vi.fn(async (from, to) => ({
            data: storedArticles.slice(from, to + 1),
            error: null,
        })),
    };
    const base44 = {
        auth: { me: vi.fn().mockResolvedValue({ id: "user-1" }) },
        entities: {
            NewsArticle: { bulkCreate },
            MediaSource: { list: vi.fn().mockResolvedValue([]), create: mediaCreate },
        },
        supabase: { from: vi.fn(() => query) },
    };
    return { base44, bulkCreate, mediaCreate, query };
}
function makeRequest(overrides = {}) {
    return new Request("https://sikom.internal/operation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            keywords: ["RSUP H. Adam Malik"],
            dateFrom: "2026-12-01",
            dateTo: "2026-12-31",
            ...overrides,
        }),
    });
}
function configureApifyProvider(articles = [candidate], overrides = {}) {
    mocks.searchNewsWithApify.mockResolvedValue({
        articles,
        runs: [
            {
                keyword: "RSUP H. Adam Malik",
                status: "SUCCEEDED",
                datasetStatus: "fetched",
                itemsFetched: articles.length,
            },
        ],
        truncated: false,
        ...overrides,
    });
}
function configureCrawler() {
    mocks.crawlArticleUrls.mockImplementation(async (urls) => urls.map((url) => ({
        requestedUrl: normalizeArticleUrl(url),
        url: "https://news.example.org/article",
        canonicalUrl: "https://news.example.org/article",
        title: candidate.title,
        text: articleText,
        publishedAt: "2026-12-12T10:00:00.000Z",
        status: "extracted",
    })));
}
describe("unified news ingestion pipeline", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        configureApifyProvider();
        mocks.resumeNewsWithApify.mockResolvedValue({
            articles: [candidate],
            status: "completed",
            runs: [
                {
                    keyword: "RSUP H. Adam Malik",
                    runId: "completed-run",
                    status: "SUCCEEDED",
                    datasetStatus: "fetched",
                    itemsFetched: 1,
                    truncated: false,
                },
            ],
            truncated: false,
        });
        configureCrawler();
        mocks.fetchPublicUrl.mockResolvedValue(Response.json({
            articles: [
                {
                    title: candidate.title,
                    url: candidate.url,
                    domain: "news.example.org",
                    sourceCommonName: "Example News",
                    seendate: "20261212T100000Z",
                },
            ],
        }));
    });
    afterEach(() => {
        vi.unstubAllGlobals();
    });
    it("uses the same crawl-and-store pipeline for the Apify-only action", async () => {
        const { base44, bulkCreate, mediaCreate } = makeBase44();
        const response = await fetchNewsFromApify(makeRequest(), base44);
        const result = await response.json();
        expect(result.created).toBe(1);
        expect(result.crawled).toBe(1);
        expect(result.articles[0].status).toBe("saved");
        expect(mocks.crawlArticleUrls).toHaveBeenCalledOnce();
        expect(bulkCreate).toHaveBeenCalledOnce();
        expect(bulkCreate.mock.calls[0][0][0].isi).toBe(articleText.trim());
        expect(bulkCreate.mock.calls[0][0][0].isi).not.toBe(candidate.summary);
        expect(bulkCreate.mock.calls[0][0][0].tanggal).toBe("2026-12-12T10:00:00.000Z");
        expect(mediaCreate).not.toHaveBeenCalled();
        expect(result.sourceCandidates).toEqual([
            { host: "news.example.org", suggestedName: "Unverified Publisher Name" },
        ]);
    });
    it("resumes stored Apify run IDs through the shared processing pipeline without searching again", async () => {
        const resumeRuns = [
            { keyword: "RSUP H. Adam Malik", runId: "old-run-one", status: "RUNNING" },
            { keyword: "Adam Malik Medan", runId: "old-run-two", status: "RUNNING" },
        ];
        mocks.resumeNewsWithApify.mockResolvedValueOnce({
            articles: [candidate],
            status: "completed",
            runs: resumeRuns.map((run) => ({
                ...run,
                status: "SUCCEEDED",
                datasetStatus: "fetched",
                itemsFetched: 1,
                truncated: false,
            })),
            truncated: false,
        });
        const { base44, bulkCreate } = makeBase44();
        const response = await fetchNewsFromApify(makeRequest({ resumeRuns }), base44);
        const result = await response.json();
        expect(result.created).toBe(1);
        expect(mocks.resumeNewsWithApify).toHaveBeenCalledWith({
            resumeRuns,
            dateFrom: "2026-12-01",
            dateTo: "2026-12-31",
            maxPerQuery: 10,
        });
        expect(mocks.searchNewsWithApify).not.toHaveBeenCalled();
        expect(mocks.crawlArticleUrls).toHaveBeenCalledOnce();
        expect(bulkCreate).toHaveBeenCalledOnce();
    });
    it("keeps a repeated resume idempotent after the article was saved", async () => {
        const resumeRuns = [
            {
                keyword: "RSUP H. Adam Malik",
                runId: "same-existing-run",
                status: "RUNNING",
                datasetStatus: "not_fetched",
            },
        ];
        mocks.resumeNewsWithApify.mockResolvedValue({
            articles: [candidate],
            status: "completed",
            runs: [
                {
                    ...resumeRuns[0],
                    status: "SUCCEEDED",
                    datasetStatus: "fetched",
                    itemsFetched: 1,
                },
            ],
            truncated: false,
        });
        const { base44, bulkCreate } = makeBase44();
        const first = await fetchNewsFromApify(makeRequest({ resumeRuns }), base44);
        const firstResult = await first.json();
        const second = await fetchNewsFromApify(makeRequest({ resumeRuns }), base44);
        const secondResult = await second.json();
        expect(firstResult.created).toBe(1);
        expect(secondResult.created).toBe(0);
        expect(secondResult.skipped).toBe(1);
        expect(secondResult.articles[0].status).toBe("duplicate");
        expect(mocks.searchNewsWithApify).not.toHaveBeenCalled();
        expect(mocks.crawlArticleUrls).toHaveBeenCalledOnce();
        expect(bulkCreate).toHaveBeenCalledOnce();
    });
    it("retries failed crawl candidates without searching or resuming an Apify run", async () => {
        const retryCandidate = { ...candidate, status: "failed" };
        const { base44, bulkCreate } = makeBase44();
        const response = await fetchNewsFromApify(makeRequest({ retryCandidates: [retryCandidate] }), base44);
        const result = await response.json();
        expect(result.retryOnly).toBe(true);
        expect(result.created).toBe(1);
        expect(mocks.searchNewsWithApify).not.toHaveBeenCalled();
        expect(mocks.resumeNewsWithApify).not.toHaveBeenCalled();
        expect(mocks.crawlArticleUrls).toHaveBeenCalledWith([normalizeArticleUrl(candidate.url)]);
        expect(bulkCreate).toHaveBeenCalledOnce();
    });
    it("does not crawl or replace a stored article while retrying its failed candidate", async () => {
        const retryCandidate = { ...candidate, status: "failed" };
        const { base44, bulkCreate } = makeBase44([
            { id: "existing-article", url: normalizeArticleUrl(candidate.url) },
        ]);
        const response = await fetchNewsFromApify(makeRequest({ retryCandidates: [retryCandidate] }), base44);
        const result = await response.json();
        expect(result.skipped).toBe(1);
        expect(result.articles[0].status).toBe("duplicate");
        expect(mocks.crawlArticleUrls).not.toHaveBeenCalled();
        expect(bulkCreate).not.toHaveBeenCalled();
    });
    it("reports a direct extraction request failure without proxy configuration state", async () => {
        mocks.crawlArticleUrls.mockRejectedValueOnce(new Error("Direct HTTP extraction request failed."));
        const { base44, bulkCreate } = makeBase44();
        const response = await fetchNewsFromApify(makeRequest(), base44);
        const result = await response.json();
        expect(result.waitingForConfiguration).toBe(0);
        expect(result.failed).toBe(1);
        expect(result.articles[0]).toMatchObject({
            status: "failed",
            reason: "Direct HTTP extraction request failed.",
        });
        expect(bulkCreate).not.toHaveBeenCalled();
    });
    it("does not store a summary-only crawl result", async () => {
        mocks.crawlArticleUrls.mockResolvedValueOnce([
            {
                requestedUrl: normalizeArticleUrl(candidate.url),
                url: normalizeArticleUrl(candidate.url),
                canonicalUrl: normalizeArticleUrl(candidate.url),
                status: "summary_only",
                summary: "Short publisher summary",
                text: "",
            },
        ]);
        const { base44, bulkCreate } = makeBase44();
        const response = await fetchNewsFromApify(makeRequest(), base44);
        const result = await response.json();
        expect(result.summaryOnly).toBe(1);
        expect(result.articles[0].status).toBe("summary_only");
        expect(bulkCreate).not.toHaveBeenCalled();
    });
    it("keeps an individual crawl failure from changing another candidate's result", async () => {
        const candidates = [
            { ...candidate, url: "https://news.example.org/first" },
            { ...candidate, url: "https://news.example.org/second" },
        ];
        configureApifyProvider(candidates);
        mocks.crawlArticleUrls.mockImplementation(async (urls) => [
            {
                requestedUrl: normalizeArticleUrl(urls[0]),
                url: urls[0],
                canonicalUrl: urls[0],
                title: candidate.title,
                text: articleText,
                publishedAt: "2026-12-12T10:00:00.000Z",
            },
        ]);
        const { base44 } = makeBase44();
        const response = await fetchNewsFromApify(makeRequest(), base44);
        const result = await response.json();
        expect(result.created).toBe(1);
        expect(result.failed).toBe(1);
        expect(result.articles.map((article) => article.status).sort()).toEqual(["failed", "saved"]);
    });
    it("reports only returned rows with matching normalized URLs and IDs as saved", async () => {
        const candidates = [
            { ...candidate, url: "https://news.example.org/article-one" },
            { ...candidate, url: "https://news.example.org/article-two" },
        ];
        configureApifyProvider(candidates);
        mocks.crawlArticleUrls.mockImplementation(async (urls) => urls.map((url) => ({
            requestedUrl: normalizeArticleUrl(url),
            url,
            canonicalUrl: url,
            title: candidate.title,
            text: articleText,
            publishedAt: "2026-12-12T10:00:00.000Z",
        })));
        const { base44, bulkCreate } = makeBase44();
        bulkCreate.mockImplementationOnce(async (rows) => [{ ...rows[0], id: "saved-1" }]);
        const response = await fetchNewsFromApify(makeRequest(), base44);
        const result = await response.json();
        expect(result.articles.map((article) => article.status).sort()).toEqual([
            "save_unverified",
            "saved",
        ]);
        expect(result.articles.find((article) => article.status === "saved").id).toBe("saved-1");
        expect(result.articles.find((article) => article.status === "save_unverified")).not.toHaveProperty("id");
        expect(result.created).toBe(1);
        expect(result.failed).toBe(1);
        expect(result.status).toBe("partial");
    });
    it.each([
        ["empty result", []],
        ["invalid URL", [{ id: "saved-1", url: "not-a-url" }]],
        ["missing ID", [{ url: "https://news.example.org/article" }]],
    ])("does not claim an insert as saved when the result is %s", async (_label, rows) => {
        const { base44, bulkCreate } = makeBase44();
        bulkCreate.mockResolvedValueOnce(rows);
        const response = await fetchNewsFromApify(makeRequest(), base44);
        const result = await response.json();
        expect(result.created).toBe(0);
        expect(result.failed).toBe(1);
        expect(result.articles[0].status).toBe("save_unverified");
        expect(result.articles[0]).not.toHaveProperty("id");
        expect(result.status).toBe("partial");
    });
    it("marks every insert candidate as failed when bulkCreate throws", async () => {
        const { base44, bulkCreate } = makeBase44();
        bulkCreate.mockRejectedValueOnce(new Error("insert denied"));
        const response = await fetchNewsFromApify(makeRequest(), base44);
        const result = await response.json();
        expect(result.created).toBe(0);
        expect(result.failed).toBe(1);
        expect(result.articles[0]).toMatchObject({
            status: "save_failed",
            reason: "insert denied",
        });
        expect(result.articles[0]).not.toHaveProperty("id");
        expect(result.status).toBe("partial");
    });
    it("finds old duplicates beyond the first database page before crawling or saving", async () => {
        configureApifyProvider([
            { ...candidate, url: "https://news.example.org/article?utm_medium=rss" },
        ]);
        const existing = Array.from({ length: 1000 }, (_, index) => ({
            id: `filler-${index}`,
            url: `https://archive.example.org/article-${index}`,
        }));
        existing.push({ id: "old-article", url: "https://news.example.org/article/?utm_source=old" });
        const { base44, bulkCreate, query } = makeBase44(existing);
        const response = await fetchNewsFromApify(makeRequest(), base44);
        const result = await response.json();
        expect(result.skipped).toBe(1);
        expect(result.articles[0].status).toBe("duplicate");
        expect(mocks.crawlArticleUrls).not.toHaveBeenCalled();
        expect(bulkCreate).not.toHaveBeenCalled();
        expect(query.range).toHaveBeenCalledTimes(2);
        expect(query.range).toHaveBeenLastCalledWith(1000, 1999);
    });
    it("stops before crawling or saving when a history page fails", async () => {
        const { base44, bulkCreate, query } = makeBase44();
        query.range.mockResolvedValue({ data: null, error: { message: "history read failed" } });
        const response = await fetchNewsFromApify(makeRequest(), base44);
        const result = await response.json();
        expect(response.status).toBe(500);
        expect(result.error).toContain("Pemeriksaan duplikasi gagal");
        expect(mocks.crawlArticleUrls).not.toHaveBeenCalled();
        expect(bulkCreate).not.toHaveBeenCalled();
    });
    it("stops before crawling or saving when history exceeds the scan limit", async () => {
        const { base44, bulkCreate, query } = makeBase44();
        query.range.mockImplementation(async (from, to) => {
            if (from >= 50000) {
                return {
                    data: [{ id: "beyond-limit", url: "https://archive.example.org/extra" }],
                    error: null,
                };
            }
            return {
                data: Array.from({ length: to - from + 1 }, (_, index) => ({
                    id: `history-${from + index}`,
                    url: `https://archive.example.org/article-${from + index}`,
                })),
                error: null,
            };
        });
        const response = await fetchNewsFromApify(makeRequest(), base44);
        const result = await response.json();
        expect(response.status).toBe(500);
        expect(result.error).toContain("dihentikan setelah 50000 artikel");
        expect(query.range).toHaveBeenLastCalledWith(50000, 50000);
        expect(mocks.crawlArticleUrls).not.toHaveBeenCalled();
        expect(bulkCreate).not.toHaveBeenCalled();
    }, 15000);
    it("runs GDELT and Apify candidates through one crawl and storage pass", async () => {
        const { base44, bulkCreate } = makeBase44();
        const response = await discoverNews(makeRequest(), base44);
        const result = await response.json();
        expect(result.providers.map((provider) => provider.name)).toEqual([
            "GDELT",
            "Apify Google News",
        ]);
        expect(result.found).toBe(1);
        expect(result.crawled).toBe(1);
        expect(mocks.crawlArticleUrls).toHaveBeenCalledOnce();
        expect(bulkCreate).toHaveBeenCalledOnce();
    });
    it("keeps Apify processing when the independent GDELT request fails", async () => {
        mocks.fetchPublicUrl.mockRejectedValueOnce(new TypeError("fetch failed"));
        const { base44, bulkCreate } = makeBase44();
        const response = await discoverNews(makeRequest(), base44);
        const result = await response.json();
        expect(response.status).toBe(200);
        expect(result.providers).toEqual(expect.arrayContaining([
            expect.objectContaining({ name: "GDELT", status: "failed", error: "fetch failed" }),
            expect.objectContaining({ name: "Apify Google News", status: "completed", found: 1 }),
        ]));
        expect(result.created).toBe(1);
        expect(bulkCreate).toHaveBeenCalledOnce();
    });
    it("keeps an article without a verified publication date visible but does not store a fake date", async () => {
        configureApifyProvider([
            {
                ...candidate,
                publishedAt: null,
                discoveredAt: "2026-12-12T10:00:00.000Z",
            },
        ]);
        mocks.crawlArticleUrls.mockResolvedValue([
            {
                requestedUrl: normalizeArticleUrl(candidate.url),
                url: "https://news.example.org/article",
                canonicalUrl: "https://news.example.org/article",
                title: candidate.title,
                text: articleText,
                publishedAt: null,
            },
        ]);
        const { base44, bulkCreate } = makeBase44();
        const response = await fetchNewsFromApify(makeRequest(), base44);
        const result = await response.json();
        expect(result.dateUnverified).toBe(1);
        expect(result.articles[0].status).toBe("date_unverified");
        expect(result.articles[0].crawledAt).toBeTruthy();
        expect(bulkCreate).not.toHaveBeenCalled();
    });
    it("returns failed dataset Run IDs in a resumable response instead of dropping them", async () => {
        configureApifyProvider([], {
            status: "failed",
            error: "Dataset gagal diambil.",
            runs: [
                {
                    keyword: "RSUP H. Adam Malik",
                    runId: "dataset-retry-run",
                    datasetId: "saved-dataset",
                    status: "SUCCEEDED",
                    datasetStatus: "failed",
                    error: "dataset unavailable",
                },
            ],
        });
        const { base44, bulkCreate } = makeBase44();
        const response = await fetchNewsFromApify(makeRequest(), base44);
        const result = await response.json();
        expect(response.status).toBe(200);
        expect(result.status).toBe("failed");
        expect(result.providers[0].keywords[0]).toMatchObject({
            runId: "dataset-retry-run",
            datasetId: "saved-dataset",
            status: "SUCCEEDED",
            datasetStatus: "failed",
        });
        expect(bulkCreate).not.toHaveBeenCalled();
    });
    it("keeps completed keyword data partial while another Apify run is still running", async () => {
        configureApifyProvider([candidate], {
            status: "running",
            error: "Sebagian actor masih berjalan; hasil Apify belum lengkap.",
            runs: [
                {
                    keyword: "keyword completed",
                    runId: "completed-run",
                    status: "SUCCEEDED",
                    itemsFetched: 1,
                    truncated: false,
                },
                {
                    keyword: "keyword pending",
                    runId: "pending-run",
                    status: "RUNNING",
                    itemsFetched: 0,
                    truncated: false,
                },
            ],
        });
        const { base44, bulkCreate } = makeBase44();
        const response = await fetchNewsFromApify(makeRequest(), base44);
        const result = await response.json();
        expect(result.status).toBe("running");
        expect(result.created).toBe(1);
        expect(result.providers[0].status).toBe("running");
        expect(bulkCreate).toHaveBeenCalledOnce();
    });
    it("deduplicates a crawled canonical URL against historical rows", async () => {
        configureApifyProvider([{ ...candidate, url: "https://news.example.org/source" }]);
        mocks.crawlArticleUrls.mockImplementation(async (urls) => urls.map((url) => ({
            requestedUrl: normalizeArticleUrl(url),
            url: "https://news.example.org/source",
            canonicalUrl: "https://news.example.org/article",
            title: candidate.title,
            text: articleText,
            publishedAt: "2026-12-12T10:00:00.000Z",
        })));
        const { base44, bulkCreate } = makeBase44([
            { id: "old-canonical", url: "https://news.example.org/article/" },
        ]);
        const response = await fetchNewsFromApify(makeRequest(), base44);
        const result = await response.json();
        expect(result.skipped).toBe(1);
        expect(result.articles[0].status).toBe("duplicate");
        expect(bulkCreate).not.toHaveBeenCalled();
    });
    it("stores only one candidate when distinct requested URLs share a canonical URL", async () => {
        const candidates = [
            { ...candidate, url: "https://news.example.org/source-one" },
            { ...candidate, url: "https://news.example.org/source-two" },
        ];
        configureApifyProvider(candidates);
        mocks.crawlArticleUrls.mockImplementation(async (urls) => urls.map((url) => ({
            requestedUrl: normalizeArticleUrl(url),
            url: "https://news.example.org/shared-destination",
            canonicalUrl: "https://news.example.org/shared-canonical",
            title: candidate.title,
            text: articleText,
            publishedAt: "2026-12-12T10:00:00.000Z",
        })));
        const { base44, bulkCreate } = makeBase44();
        const response = await fetchNewsFromApify(makeRequest(), base44);
        const result = await response.json();
        expect(bulkCreate).toHaveBeenCalledOnce();
        expect(bulkCreate.mock.calls[0][0]).toHaveLength(1);
        expect(result.created).toBe(1);
        expect(result.skipped).toBe(1);
        expect(result.articles.map((article) => article.status).sort()).toEqual(["duplicate", "saved"]);
    });
    it("reports RUNNING Apify actors as unfinished rather than failed", async () => {
        configureApifyProvider([], {
            status: "running",
            error: "Sebagian actor masih berjalan; hasil Apify belum lengkap.",
            runs: [
                {
                    keyword: "RSUP H. Adam Malik",
                    runId: "active-run",
                    status: "RUNNING",
                    itemsFetched: 0,
                    truncated: false,
                },
            ],
        });
        const { base44, bulkCreate } = makeBase44();
        const response = await fetchNewsFromApify(makeRequest(), base44);
        const result = await response.json();
        expect(response.status).toBe(200);
        expect(result.status).toBe("running");
        expect(result.providers[0].status).toBe("running");
        expect(result.providers[0].keywords[0]).toMatchObject({
            keyword: "RSUP H. Adam Malik",
            runId: "active-run",
            status: "RUNNING",
        });
        expect(bulkCreate).not.toHaveBeenCalled();
    });
    it("preserves an unknown provider status instead of reporting a complete search", async () => {
        configureApifyProvider([], {
            status: "unknown",
            error: "Status actor tidak dapat diverifikasi.",
            runs: [
                {
                    keyword: "RSUP H. Adam Malik",
                    runId: "unknown-run",
                    status: "POLL_ERROR",
                    error: "poll unavailable",
                    itemsFetched: 0,
                    truncated: false,
                },
            ],
        });
        const { base44, bulkCreate } = makeBase44();
        const response = await fetchNewsFromApify(makeRequest(), base44);
        const result = await response.json();
        expect(result.status).toBe("unknown");
        expect(result.providers[0].status).toBe("unknown");
        expect(result.providers[0].keywords[0].status).toBe("POLL_ERROR");
        expect(bulkCreate).not.toHaveBeenCalled();
    });
    it("marks malformed publication dates as unverified and does not store them", async () => {
        configureApifyProvider([{ ...candidate, publishedAt: "12/12/2026" }]);
        mocks.crawlArticleUrls.mockResolvedValue([
            {
                requestedUrl: normalizeArticleUrl(candidate.url),
                url: "https://news.example.org/article",
                canonicalUrl: "https://news.example.org/article",
                title: candidate.title,
                text: articleText,
                publishedAt: "2026-12-12T10:00:00",
            },
        ]);
        const { base44, bulkCreate } = makeBase44();
        const response = await fetchNewsFromApify(makeRequest(), base44);
        const result = await response.json();
        expect(result.dateUnverified).toBe(1);
        expect(result.articles[0].status).toBe("date_unverified");
        expect(result.articles[0].publishedAt).toBeNull();
        expect(bulkCreate).not.toHaveBeenCalled();
    });
    it("rejects invalid date ranges before calling providers", async () => {
        const { base44 } = makeBase44();
        const response = await discoverNews(makeRequest({ dateFrom: "2026-12-31", dateTo: "2026-12-01" }), base44);
        expect(response.status).toBe(400);
        expect(mocks.searchNewsWithApify).not.toHaveBeenCalled();
        expect(mocks.fetchPublicUrl).not.toHaveBeenCalled();
    });
    it("rejects invalid calendar dates before calling providers", async () => {
        const { base44 } = makeBase44();
        const response = await discoverNews(makeRequest({ dateFrom: "2026-02-31", dateTo: "2026-03-01" }), base44);
        expect(response.status).toBe(400);
        expect(mocks.searchNewsWithApify).not.toHaveBeenCalled();
        expect(mocks.fetchPublicUrl).not.toHaveBeenCalled();
    });
});
