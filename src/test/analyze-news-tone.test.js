import { afterEach, describe, expect, it, vi } from "vitest";
import analyzeNewsTone from "@/lib/operations/analyzeNewsTone.server";
const ARTICLE_CONTENT = `RSUP H. Adam Malik meningkatkan kualitas pelayanan pasien. ${"Rumah sakit mengadakan kegiatan bersama tenaga kesehatan pada hari Selasa. ".repeat(4)}`;
function makeRequest(articleIds = ["article-1"]) {
    return new Request("https://sikom.internal/operation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ article_ids: articleIds }),
    });
}
function makeBase44(article, { updateData, updateError } = {}) {
    let updateFields = {};
    const query = {
        update: vi.fn(),
        eq: vi.fn(),
        or: vi.fn(),
        select: vi.fn(),
        maybeSingle: vi.fn(),
    };
    query.update.mockImplementation((fields) => {
        updateFields = fields;
        return query;
    });
    query.eq.mockReturnValue(query);
    query.or.mockReturnValue(query);
    query.select.mockReturnValue(query);
    query.maybeSingle.mockImplementation(async () => ({
        data: updateData === undefined ? { ...article, ...updateFields } : updateData,
        error: updateError || null,
    }));
    const base44 = {
        auth: { me: vi.fn().mockResolvedValue({ id: "user-1" }) },
        entities: { NewsArticle: { get: vi.fn().mockResolvedValue(article) } },
        supabase: { from: vi.fn().mockReturnValue(query) },
    };
    return { base44, query };
}
describe("local tone analysis operation", () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });
    it("writes only analysis fields using conditional protection for tone and human review", async () => {
        const article = {
            id: "article-1",
            judul: "RSUP H. Adam Malik",
            isi: ARTICLE_CONTENT,
            url: "https://news.example.org/article",
            tanggal: "2026-12-12",
            media_name: "Example News",
            tone: null,
            confidence_score: null,
            analisis_isi: null,
            topik: [],
            tone_reviewed: false,
            tone_final: null,
        };
        const { base44, query } = makeBase44(article);
        const response = await analyzeNewsTone(makeRequest(), base44);
        const result = (await response.json()).results[0];
        expect(result).toMatchObject({
            id: article.id,
            status: "classified",
            tone: "Positive",
            confidence_score: expect.any(Number),
            ai_raw_result: { classifier: "local_rules_v1", tone: "Positive" },
        });
        expect(query.update).toHaveBeenCalledOnce();
        expect(query.update.mock.calls[0][0]).toMatchObject({
            tone: "Positive",
            confidence_score: expect.any(Number),
            analisis_isi: expect.stringContaining("RSUP H. Adam Malik"),
            ai_raw_result: { classifier: "local_rules_v1", tone: "Positive" },
        });
        expect(query.update.mock.calls[0][0]).not.toHaveProperty("judul");
        expect(query.update.mock.calls[0][0]).not.toHaveProperty("isi");
        expect(query.update.mock.calls[0][0]).not.toHaveProperty("url");
        expect(query.or).toHaveBeenCalledWith('tone.is.null,tone.eq.""');
        expect(query.or).toHaveBeenCalledWith("tone_reviewed.is.null,tone_reviewed.eq.false");
        expect(query.or).toHaveBeenCalledWith('tone_final.is.null,tone_final.eq.""');
    });
    it("does not overwrite an article that already has a tone", async () => {
        const article = { id: "article-1", isi: ARTICLE_CONTENT, tone: "Negative" };
        const { base44 } = makeBase44(article);
        const response = await analyzeNewsTone(makeRequest(), base44);
        const result = (await response.json()).results[0];
        expect(result).toMatchObject({ status: "skipped_existing", tone: "Negative" });
        expect(base44.supabase.from).not.toHaveBeenCalled();
    });
    it("does not overwrite a reviewed tone", async () => {
        const article = {
            id: "article-1",
            isi: ARTICLE_CONTENT,
            tone: "Negative",
            tone_final: "Positive",
            tone_reviewed: true,
        };
        const { base44 } = makeBase44(article);
        const response = await analyzeNewsTone(makeRequest(), base44);
        const result = (await response.json()).results[0];
        expect(result).toMatchObject({
            status: "skipped_reviewed",
            tone: "Negative",
            tone_final: "Positive",
        });
        expect(base44.supabase.from).not.toHaveBeenCalled();
    });
    it("classifies short articles and previously skipped needs_content articles on retry", async () => {
        const article = {
            id: "article-short",
            judul: "Pelayanan RSUP H. Adam Malik",
            isi: "Pelayanan sangat memuaskan pasien.",
            tone: null,
            confidence_score: null,
            tone_reviewed: false,
            tone_final: null,
            ai_raw_result: {
                status: "needs_content",
                reason: "Isi artikel terlalu pendek; minimal 200 karakter diperlukan untuk klasifikasi.",
            },
        };
        const { base44, query } = makeBase44(article);
        const response = await analyzeNewsTone(makeRequest(["article-short"]), base44);
        const result = (await response.json()).results[0];
        expect(result).toMatchObject({
            id: "article-short",
            status: "needs_review",
            tone: "Positive",
            confidence_score: expect.any(Number),
        });
        expect(result.confidence_score).toBeLessThan(60);
        expect(query.update).toHaveBeenCalledOnce();
        expect(query.update.mock.calls[0][0]).toMatchObject({
            tone: "Positive",
            confidence_score: expect.any(Number),
            ai_raw_result: { status: "needs_review", tone: "Positive" },
        });
    });
    it("analyzes title-only articles with limited info metadata without error", async () => {
        const article = {
            id: "article-title-only",
            judul: "RSUP H. Adam Malik raih penghargaan pelayanan prima",
            isi: "",
            tone: null,
        };
        const { base44, query } = makeBase44(article);
        const response = await analyzeNewsTone(makeRequest(["article-title-only"]), base44);
        const result = (await response.json()).results[0];
        expect(result).toMatchObject({
            id: "article-title-only",
            status: "needs_review",
            tone: "Positive",
        });
        expect(result.confidence_score).toBeLessThan(60);
        expect(result.reason.toLowerCase()).toContain("informasi terbatas");
        expect(query.update.mock.calls[0][0].ai_raw_result.limited_info).toBe(true);
    });
    it("handles an article with neither content nor title without error or inventing tone", async () => {
        const article = { id: "article-empty", judul: "", isi: "", tone: null };
        const { base44, query } = makeBase44(article);
        const response = await analyzeNewsTone(makeRequest(["article-empty"]), base44);
        const result = (await response.json()).results[0];
        expect(result).toMatchObject({
            id: "article-empty",
            status: "no_content",
            tone: null,
            confidence_score: null,
            reason: expect.stringContaining("tidak tersedia"),
        });
        expect(query.update.mock.calls[0][0]).toHaveProperty("ai_raw_result.status", "no_content");
        expect(query.update.mock.calls[0][0]).not.toHaveProperty("tone");
    });
    it("reports analysis persistence failures per article", async () => {
        const article = { id: "article-1", isi: ARTICLE_CONTENT, tone: null };
        const { base44 } = makeBase44(article, {
            updateError: { message: "permission denied" },
        });
        const response = await analyzeNewsTone(makeRequest(), base44);
        const result = (await response.json()).results[0];
        expect(result).toMatchObject({
            status: "save_failed",
            reason: expect.stringContaining("permission denied"),
        });
    });
    it("rejects oversized batches and does not make any network request", async () => {
        const fetchMock = vi.fn();
        vi.stubGlobal("fetch", fetchMock);
        const article = { id: "article-1", isi: ARTICLE_CONTENT, tone: null };
        const { base44 } = makeBase44(article);
        const response = await analyzeNewsTone(makeRequest(Array(11).fill("article-1")), base44);
        expect(response.status).toBe(400);
        expect(fetchMock).not.toHaveBeenCalled();
        expect(base44.entities.NewsArticle.get).not.toHaveBeenCalled();
    });
    it("skips article already attempted as unclassified with classificationAttempted true", async () => {
        const article = {
            id: "article-1",
            judul: "RSUP H. Adam Malik",
            isi: ARTICLE_CONTENT,
            tone: null,
            confidence_score: null,
            tone_reviewed: false,
            tone_final: null,
            ai_raw_result: {
                status: "unclassified",
                classificationAttempted: true,
                attemptedAt: "2026-12-22T00:00:00Z",
                reason: "Tidak ada bukti tone yang cukup.",
            },
        };
        const { base44 } = makeBase44(article);
        const response = await analyzeNewsTone(makeRequest(), base44);
        const result = (await response.json()).results[0];
        expect(result).toMatchObject({
            id: article.id,
            status: "skipped_unclassified",
            tone: null,
        });
        expect(base44.supabase.from).not.toHaveBeenCalled();
    });
    it("allows retry of unclassified article when classificationAttempted is false", async () => {
        const article = {
            id: "article-1",
            judul: "RSUP H. Adam Malik",
            isi: ARTICLE_CONTENT,
            tone: null,
            confidence_score: null,
            tone_reviewed: false,
            tone_final: null,
            ai_raw_result: {
                status: "unclassified",
                classificationAttempted: false,
                reason: "Tidak ada bukti tone yang cukup.",
            },
        };
        const { base44, query } = makeBase44(article);
        const response = await analyzeNewsTone(makeRequest(), base44);
        const result = (await response.json()).results[0];
        expect(result).toMatchObject({
            id: article.id,
            status: "classified",
            tone: "Positive",
        });
        expect(query.update).toHaveBeenCalledOnce();
        expect(query.update.mock.calls[0][0]).toHaveProperty("tone", "Positive");
    });
    it("skips article already reviewed with tone_final", async () => {
        const article = {
            id: "article-1",
            judul: "RSUP H. Adam Malik",
            isi: ARTICLE_CONTENT,
            tone: null,
            tone_final: "Positive",
            tone_reviewed: true,
            ai_raw_result: {
                status: "unclassified",
                classificationAttempted: true,
            },
        };
        const { base44 } = makeBase44(article);
        const response = await analyzeNewsTone(makeRequest(), base44);
        const result = (await response.json()).results[0];
        expect(result).toMatchObject({
            id: article.id,
            status: "skipped_reviewed",
            tone: null,
            tone_final: "Positive",
        });
        expect(base44.supabase.from).not.toHaveBeenCalled();
    });
});
