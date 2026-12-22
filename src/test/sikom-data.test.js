import { describe, it, expect, vi } from "vitest";
import { createEntities, TABLES } from "@/lib/entities";
import { effectiveTone, clampDateRange } from "@/lib/sikom";
import { safeReturnTo } from "@/lib/authReturnTo";
describe("SISHUM migration rules", () => {
    it("keeps a reviewed final tone ahead of the AI tone", () => {
        expect(effectiveTone({ tone: "Negative", tone_reviewed: true, tone_final: "Positive" })).toBe("Positive");
    });
    it("rejects an inverted report date range", () => {
        expect(clampDateRange("2026-12-10", "2026-12-01").valid).toBe(false);
    });
    it("rejects an external post-login destination", () => {
        window.history.replaceState({}, "", "/login?returnTo=https%3A%2F%2Fevil.example");
        expect(safeReturnTo()).toBe("/");
    });
    it("preserves the requested news-monitoring tab after sign-in", () => {
        window.history.replaceState({}, "", "/login?returnTo=%2Fnews-monitoring%3Ftab%3Dtone");
        expect(safeReturnTo()).toBe("/news-monitoring?tab=tone");
    });
    it("writes keywords into the Cloud keyword table", async () => {
        const single = vi
            .fn()
            .mockResolvedValue({ data: { id: "saved", keyword: "RS Adam Malik" }, error: null });
        const select = vi.fn(() => ({ single }));
        const insert = vi.fn(() => ({ select }));
        const from = vi.fn(() => ({ insert }));
        const entities = createEntities({ from });
        const keywords = entities["Keyword"];
        if (!keywords)
            throw new Error("Keyword adapter missing");
        await keywords.create({ keyword: "RS Adam Malik" });
        expect(from).toHaveBeenCalledWith("keywords");
        expect(insert).toHaveBeenCalledWith({ keyword: "RS Adam Malik" });
        expect(TABLES["NewsArticle"]).toBe("news_articles");
    });
    it("surfaces a denied Cloud write rather than pretending it succeeded", async () => {
        const single = () => Promise.resolve({ data: null, error: { message: "permission denied" } });
        const entities = createEntities({
            from: () => ({ insert: () => ({ select: () => ({ single }) }) }),
        });
        const mediaSources = entities["MediaSource"];
        if (!mediaSources)
            throw new Error("MediaSource adapter missing");
        await expect(mediaSources.create({ nama_media: "Restricted" })).rejects.toThrow("permission denied");
    });
});
describe("entities listAll pagination", () => {
    function buildClient(pages) {
        let callCount = 0;
        const range = vi.fn((from, to) => {
            const page = pages[callCount] || [];
            callCount++;
            return Promise.resolve({ data: page, error: null });
        });
        const order = vi.fn(() => orderResult);
        const orderResult = { range, order };
        const select = vi.fn(() => ({ order }));
        const from = vi.fn(() => ({ select }));
        return { client: { from }, range, order, select, callCount: () => callCount };
    }
    it("list() lama tetap menggunakan limit sesuai parameter", async () => {
        const limit = vi.fn(() => Promise.resolve({ data: [], error: null }));
        const order = vi.fn(() => ({ limit }));
        const select = vi.fn(() => ({ order }));
        const from = vi.fn(() => ({ select }));
        const entities = createEntities({ from });
        await entities["NewsArticle"].list("-tanggal", 500);
        expect(from).toHaveBeenCalledWith("news_articles");
        expect(select).toHaveBeenCalledWith("*");
        expect(order).toHaveBeenCalledWith("tanggal", { ascending: false });
        expect(limit).toHaveBeenCalledWith(500);
    });
    it("listAll() mengambil halaman pertama dan halaman berikutnya", async () => {
        const page1 = [{ id: "a" }, { id: "b" }];
        const page2 = [{ id: "c" }];
        const { client, range, callCount } = buildClient([page1, page2]);
        const entities = createEntities(client);
        const result = await entities["NewsArticle"].listAll("-tanggal", 2);
        expect(result).toEqual([{ id: "a" }, { id: "b" }, { id: "c" }]);
        expect(range).toHaveBeenCalledTimes(2);
        expect(range).toHaveBeenNthCalledWith(1, 0, 1);
        expect(range).toHaveBeenNthCalledWith(2, 2, 3);
        expect(callCount()).toBe(2);
    });
    it("pagination berhenti ketika halaman terakhir kurang dari ukuran halaman", async () => {
        const page1 = [{ id: "a" }, { id: "b" }];
        const page2 = [];
        const { client, range, callCount } = buildClient([page1, page2]);
        const entities = createEntities(client);
        const result = await entities["NewsArticle"].listAll("-tanggal", 2);
        expect(result).toEqual([{ id: "a" }, { id: "b" }]);
        expect(range).toHaveBeenCalledTimes(2);
        expect(callCount()).toBe(2);
    });
    it("data kosong dikembalikan sebagai array kosong", async () => {
        const { client } = buildClient([[]]);
        const entities = createEntities(client);
        const result = await entities["NewsArticle"].listAll("-tanggal");
        expect(result).toEqual([]);
    });
    it("pageSize tidak valid diganti dengan default 1000", async () => {
        const { client, range } = buildClient([[]]);
        const entities = createEntities(client);
        await entities["NewsArticle"].listAll("-tanggal", 0);
        await entities["NewsArticle"].listAll("-tanggal", -5);
        await entities["NewsArticle"].listAll("-tanggal", "abc");
        expect(range).toHaveBeenCalledTimes(3);
        expect(range).toHaveBeenCalledWith(0, 999);
    });
    it("error Supabase diteruskan dengan benar", async () => {
        const range = vi.fn(() => Promise.resolve({ data: null, error: { message: "database error" } }));
        const order = vi.fn();
        const orderResult = { range, order };
        order.mockImplementation(() => orderResult);
        const select = vi.fn(() => ({ order }));
        const from = vi.fn(() => ({ select }));
        const entities = createEntities({ from });
        await expect(entities["NewsArticle"].listAll("-tanggal")).rejects.toThrow("database error");
    });
    it("urutan data tetap sesuai parameter sort dengan pengurutan sekunder id", async () => {
        const page1 = [
            { id: "a", tanggal: "2026-01-01" },
            { id: "b", tanggal: "2026-01-02" },
        ];
        const { client, order } = buildClient([page1]);
        const entities = createEntities(client);
        await entities["NewsArticle"].listAll("tanggal");
        expect(order).toHaveBeenCalledWith("tanggal", { ascending: true });
        expect(order).toHaveBeenCalledWith("id", { ascending: true });
        await entities["NewsArticle"].listAll("-tanggal");
        expect(order).toHaveBeenCalledWith("tanggal", { ascending: false });
        expect(order).toHaveBeenCalledWith("id", { ascending: true });
    });
});
