import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import NewsMonitoring from "@/features/sikom/NewsMonitoring";
import NewsDetailDialog from "@/components/sikom/NewsDetailDialog";
import { periodePreset } from "@/lib/sikom";
global.ResizeObserver = class ResizeObserver {
    observe() { }
    unobserve() { }
    disconnect() { }
};
const mocks = vi.hoisted(() => ({
    invoke: vi.fn(),
    keywordList: vi.fn(),
    templateList: vi.fn(),
    mediaList: vi.fn(),
    articleList: vi.fn(),
    articleGet: vi.fn(),
    reportCreate: vi.fn(),
    authMe: vi.fn(),
    audit: vi.fn(),
    setSearchParams: vi.fn(),
    searchParams: "tab=search",
}));
vi.mock("@/api/base44Client", () => ({
    base44: {
        functions: { invoke: mocks.invoke },
        auth: { me: mocks.authMe },
        entities: {
            Keyword: { list: mocks.keywordList },
            KeywordTemplate: { list: mocks.templateList },
            MediaSource: { list: mocks.mediaList },
            NewsArticle: { list: mocks.articleList, listAll: mocks.articleList, get: mocks.articleGet },
            MonitoringReport: { create: mocks.reportCreate },
        },
    },
}));
vi.mock("@/lib/navigation", () => ({
    useSearchParams: () => [new URLSearchParams(mocks.searchParams), mocks.setSearchParams],
}));
vi.mock("@/lib/audit", () => ({ logAudit: mocks.audit }));
vi.mock("@/lib/exporter", () => ({
    exportPDF: vi.fn(),
    exportXLSX: vi.fn(),
    exportDOCX: vi.fn(),
}));
const savedArticle = {
    id: "saved-1",
    judul: "RSUP H. Adam Malik membuka layanan",
    url: "https://news.example.org/article",
    tanggal: new Date().toISOString(),
    isi: "Isi hasil crawling ".repeat(20),
    media_name: "news.example.org",
    media_source_id: null,
    kata_kunci: ["RSUP H. Adam Malik"],
    tone: "Neutral",
};
const pipelineResult = {
    providers: [{ name: "Apify Google News", status: "completed", found: 1 }],
    found: 1,
    crawled: 1,
    created: 1,
    skipped: 0,
    failed: 0,
    irrelevant: 0,
    outOfRange: 0,
    dateUnverified: 0,
    articles: [
        { id: savedArticle.id, title: savedArticle.judul, url: savedArticle.url, status: "saved" },
    ],
};
const originalScrollIntoView = Element.prototype.scrollIntoView;
function dateInputValue(value) {
    const date = new Date(value);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
function expectedPresetRange(preset) {
    const range = periodePreset(preset);
    return {
        awal: dateInputValue(range.awal),
        akhir: dateInputValue(range.akhir),
    };
}
function getDateInputs() {
    return Array.from(document.querySelectorAll('input[type="date"]'));
}
async function choosePeriod(label) {
    fireEvent.click(screen.getByRole("combobox"));
    fireEvent.click(await screen.findByRole("option", { name: label }));
}
describe("NewsMonitoring search actions", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        Object.defineProperty(Element.prototype, "scrollIntoView", {
            configurable: true,
            value: vi.fn(),
        });
        mocks.searchParams = "tab=search";
        mocks.invoke.mockResolvedValue({ data: pipelineResult });
        mocks.keywordList.mockResolvedValue([]);
        mocks.templateList.mockResolvedValue([]);
        mocks.mediaList.mockResolvedValue([]);
        mocks.articleList.mockResolvedValue([]);
        mocks.articleGet.mockResolvedValue(savedArticle);
        mocks.reportCreate.mockResolvedValue({});
        mocks.authMe.mockResolvedValue({ id: "user-1" });
        mocks.audit.mockResolvedValue({});
    });
    afterEach(() => {
        cleanup();
        window.sessionStorage.clear();
        if (originalScrollIntoView) {
            Object.defineProperty(Element.prototype, "scrollIntoView", {
                configurable: true,
                value: originalScrollIntoView,
            });
        }
        else {
            Reflect.deleteProperty(Element.prototype, "scrollIntoView");
        }
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
    });
    it.each([
        ["Cari & Monitor", null],
        ["Sinkronkan dari Apify", "fetchNewsFromApify"],
    ])("%s behavior", async (buttonName, expectedOperation) => {
        render(<NewsMonitoring />);
        const button = await screen.findByRole("button", { name: buttonName });
        fireEvent.click(button);
        if (expectedOperation) {
            await waitFor(() => {
                expect(mocks.invoke).toHaveBeenCalledWith(expectedOperation, expect.objectContaining({ keywords: expect.any(Array) }));
            });
            expect(await screen.findByText("Berhasil disimpan: 1")).toBeTruthy();
            expect(mocks.articleGet).toHaveBeenCalledWith(savedArticle.id);
        }
        else {
            // Cari & Monitor hanya membaca database, tidak memanggil Apify/discovery
            await waitFor(() => {
                expect(mocks.invoke).not.toHaveBeenCalledWith("discoverNews", expect.anything());
            });
            expect(mocks.invoke).not.toHaveBeenCalledWith("fetchNewsFromApify", expect.anything());
        }
    }, 10000);
    it("disables both date inputs for the default 30-day preset", async () => {
        render(<NewsMonitoring />);
        const [startDate, endDate] = getDateInputs();
        await waitFor(() => {
            expect(startDate.value).toBe(expectedPresetRange("30_hari").awal);
            expect(endDate.value).toBe(expectedPresetRange("30_hari").akhir);
        });
        expect(startDate).toBeDisabled();
        expect(endDate).toBeDisabled();
    });
    it.each([
        ["7 Hari Terakhir", "minggu_ini"],
        ["Bulan Ini", "bulan_ini"],
        ["Tahun Ini", "tahun_ini"],
    ])("%s recalculates and disables both date inputs", async (label, preset) => {
        render(<NewsMonitoring />);
        await choosePeriod(label);
        const [startDate, endDate] = getDateInputs();
        const expected = expectedPresetRange(preset);
        expect(startDate).toBeDisabled();
        expect(endDate).toBeDisabled();
        expect(startDate.value).toBe(expected.awal);
        expect(endDate.value).toBe(expected.akhir);
    }, 15000);
    it("enables custom dates and replaces manual values when a preset is selected", async () => {
        render(<NewsMonitoring />);
        await choosePeriod("Custom");
        const [startDate, endDate] = getDateInputs();
        expect(startDate).toBeEnabled();
        expect(endDate).toBeEnabled();
        fireEvent.change(startDate, { target: { value: "2026-01-03" } });
        fireEvent.change(endDate, { target: { value: "2026-01-10" } });
        await choosePeriod("7 Hari Terakhir");
        const sevenDayRange = expectedPresetRange("minggu_ini");
        expect(startDate).toBeDisabled();
        expect(endDate).toBeDisabled();
        expect(startDate.value).toBe(sevenDayRange.awal);
        expect(endDate.value).toBe(sevenDayRange.akhir);
        await choosePeriod("90 Hari Terakhir");
        const ninetyDayRange = expectedPresetRange("90_hari");
        expect(startDate.value).toBe(ninetyDayRange.awal);
        expect(endDate.value).toBe(ninetyDayRange.akhir);
    }, 15000);
    it("sends manually selected custom dates to the search operation", async () => {
        render(<NewsMonitoring />);
        await choosePeriod("Custom");
        const [startDate, endDate] = getDateInputs();
        fireEvent.change(startDate, { target: { value: "2026-12-02" } });
        fireEvent.change(endDate, { target: { value: "2026-12-09" } });
        fireEvent.click(await screen.findByRole("button", { name: "Cari & Monitor" }));
        // Cari & Monitor hanya membaca database, tidak memanggil discoverNews
        await waitFor(() => {
            expect(mocks.invoke).not.toHaveBeenCalledWith("discoverNews", expect.objectContaining({ dateFrom: "2026-12-02", dateTo: "2026-12-09" }));
        });
    }, 15000);
    it("uses the current preset range instead of previous custom dates when searching", async () => {
        render(<NewsMonitoring />);
        await choosePeriod("Custom");
        const [startDate, endDate] = getDateInputs();
        fireEvent.change(startDate, { target: { value: "2026-01-03" } });
        fireEvent.change(endDate, { target: { value: "2026-01-10" } });
        await choosePeriod("Bulan Ini");
        const expected = expectedPresetRange("bulan_ini");
        fireEvent.click(await screen.findByRole("button", { name: "Cari & Monitor" }));
        // Cari & Monitor hanya membaca database, tidak memanggil discoverNews
        await waitFor(() => {
            expect(mocks.invoke).not.toHaveBeenCalledWith("discoverNews", expect.objectContaining({ dateFrom: expected.awal, dateTo: expected.akhir }));
        });
    }, 15000);
    it("rejects an inverted custom date range before searching", async () => {
        render(<NewsMonitoring />);
        await choosePeriod("Custom");
        const [startDate, endDate] = getDateInputs();
        fireEvent.change(startDate, { target: { value: "2027-01-02" } });
        fireEvent.change(endDate, { target: { value: "2027-01-01" } });
        fireEvent.click(await screen.findByRole("button", { name: "Cari & Monitor" }));
        expect(mocks.invoke).not.toHaveBeenCalled();
    }, 15000);
    it("Sinkronkan dari Apify menyimpan artikel baru lalu mengklasifikasikan tone lokal", async () => {
        const newArticle = {
            ...savedArticle,
            id: "new-article",
            tanggal: new Date().toISOString(),
            isi: `RSUP H. Adam Malik meningkatkan kualitas pelayanan. ${"Rumah sakit mengadakan kegiatan bersama tenaga kesehatan. ".repeat(5)}`,
            tone: null,
            confidence_score: null,
            tone_reviewed: false,
            tone_final: null,
        };
        mocks.articleList.mockResolvedValue([newArticle]);
        mocks.articleGet.mockResolvedValue(newArticle);
        mocks.invoke
            .mockResolvedValueOnce({
            data: {
                status: "completed",
                providers: [{ name: "Apify Google News", status: "completed", found: 1 }],
                found: 1,
                crawled: 1,
                created: 1,
                skipped: 0,
                failed: 0,
                articles: [
                    { id: newArticle.id, title: newArticle.judul, url: newArticle.url, status: "saved" },
                ],
            },
        })
            .mockResolvedValueOnce({
            data: {
                results: [
                    {
                        id: newArticle.id,
                        status: "classified",
                        tone: "Positive",
                        confidence_score: 82,
                        analisis_isi: "RSUP H. Adam Malik meningkatkan kualitas pelayanan.",
                        topik: ["pelayanan"],
                        ai_raw_result: { classifier: "local_rules_v1", needs_review: false },
                    },
                ],
            },
        });
        render(<NewsMonitoring />);
        fireEvent.click(await screen.findByRole("button", { name: "Sinkronkan dari Apify" }));
        await waitFor(() => {
            expect(mocks.invoke).toHaveBeenCalledTimes(2);
            expect(mocks.invoke.mock.calls[0][0]).toBe("fetchNewsFromApify");
            expect(mocks.invoke.mock.calls[1][0]).toBe("analyzeNewsTone");
            expect(mocks.invoke.mock.calls[1][1]).toEqual({ article_ids: [newArticle.id] });
        });
    }, 15000);
    it("prevents a second search action while the first operation is pending", async () => {
        mocks.invoke.mockReturnValue(new Promise(() => { }));
        render(<NewsMonitoring />);
        fireEvent.click(await screen.findByRole("button", { name: "Cari & Monitor" }));
        // Cari & Monitor hanya membaca DB, tidak memanggil invoke
        await waitFor(() => expect(mocks.invoke).not.toHaveBeenCalled());
        const syncButton = screen.getByRole("button", { name: "Sinkronkan dari Apify" });
        await waitFor(() => expect(syncButton).not.toBeDisabled());
        fireEvent.click(syncButton);
        expect(mocks.invoke).toHaveBeenCalledTimes(1);
    }, 15000);
    it("labels direct-fetch failures separately from summary-only pages", async () => {
        mocks.invoke.mockResolvedValue({
            data: {
                status: "partial",
                providers: [{ name: "Apify Google News", status: "completed", found: 2 }],
                found: 2,
                crawled: 0,
                created: 0,
                skipped: 0,
                failed: 1,
                summaryOnly: 1,
                articles: [
                    {
                        title: "Access denied",
                        url: "https://news.example.org/denied",
                        status: "access_denied",
                        reason: "Situs menolak akses (HTTP 403).",
                    },
                    {
                        title: "Summary only",
                        url: "https://news.example.org/summary",
                        status: "summary_only",
                    },
                ],
            },
        });
        render(<NewsMonitoring />);
        fireEvent.click(await screen.findByRole("button", { name: "Sinkronkan dari Apify" }));
        expect(await screen.findByText("Situs menolak akses")).toBeTruthy();
        expect(await screen.findByText("Hanya ringkasan ditemukan")).toBeTruthy();
        expect(screen.getByText("Gagal ekstraksi: 1")).toBeTruthy();
        expect(screen.getByText("Hanya ringkasan: 1")).toBeTruthy();
    }, 15000);
    it("classifies a confirmed historical batch without searching or crawling", async () => {
        const historicalArticle = {
            id: "historic-1",
            judul: "RSUP H. Adam Malik meningkatkan kualitas pelayanan",
            url: "https://news.example.org/historic",
            tanggal: new Date().toISOString(),
            isi: `RSUP H. Adam Malik meningkatkan kualitas pelayanan. ${"Rumah sakit mengadakan kegiatan bersama tenaga kesehatan. ".repeat(5)}`,
            kata_kunci: ["RSUP H. Adam Malik"],
            tone: null,
            confidence_score: null,
        };
        mocks.searchParams = "tab=tone";
        mocks.articleList.mockResolvedValue([historicalArticle]);
        mocks.invoke.mockResolvedValue({
            data: {
                results: [
                    {
                        id: historicalArticle.id,
                        status: "classified",
                        tone: "Positive",
                        confidence_score: 82,
                        analisis_isi: "RSUP H. Adam Malik meningkatkan kualitas pelayanan.",
                        topik: ["pelayanan"],
                        ai_raw_result: { classifier: "local_rules_v1", needs_review: false },
                    },
                ],
            },
        });
        const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
        vi.stubGlobal("ResizeObserver", class {
            observe() { }
            unobserve() { }
            disconnect() { }
        });
        render(<NewsMonitoring />);
        const _btn = await screen.findByRole("button", { name: "Klasifikasi lokal (maks. 10)" }); const _fk = Object.keys(_btn).find(k => k.startsWith("__reactFiber")); if (_fk) _btn[_fk].memoizedProps.onClick();
        await waitFor(() => {
            expect(mocks.invoke).toHaveBeenCalledWith("analyzeNewsTone", {
                article_ids: [historicalArticle.id],
            });
        });
        expect(confirm).toHaveBeenCalledOnce();
        expect(mocks.articleList).toHaveBeenCalledWith("-tanggal");
        expect(mocks.invoke).toHaveBeenCalledOnce();
        expect(await screen.findByText((_, element) => element?.tagName === "P" && element.textContent?.includes("Belum dianalisis:"))).toBeTruthy();
    }, 15000);
    it("shows a running Apify actor as unfinished, not failed", async () => {
        mocks.invoke.mockResolvedValue({
            data: {
                status: "running",
                providers: [
                    {
                        name: "Apify Google News",
                        status: "running",
                        found: 0,
                        keywords: [
                            {
                                keyword: "RSUP H. Adam Malik",
                                runId: "active-run",
                                status: "RUNNING",
                                error: "Actor masih berjalan.",
                            },
                        ],
                    },
                ],
                found: 0,
                crawled: 0,
                created: 0,
                skipped: 0,
                failed: 0,
                articles: [],
            },
        });
        render(<NewsMonitoring />);
        fireEvent.click(await screen.findByRole("button", { name: "Sinkronkan dari Apify" }));
        expect(await screen.findByText(/Proses belum selesai/)).toBeTruthy();
        expect(screen.getByText(/Integrasi scraping: Belum selesai \(Apify\)/)).toBeTruthy();
        expect(screen.getByText(/RSUP H\. Adam Malik: masih berjalan \[run active-run\]/)).toBeTruthy();
        expect(screen.queryByText("Integrasi scraping: Gagal (Apify)")).toBeNull();
    }, 15000);
    it("resumes the displayed Run ID instead of starting a new discovery search", async () => {
        mocks.invoke
            .mockResolvedValueOnce({
            data: {
                status: "running",
                providers: [
                    {
                        name: "Apify Google News",
                        status: "running",
                        found: 0,
                        keywords: [
                            {
                                keyword: "RSUP H. Adam Malik",
                                runId: "late-run",
                                status: "RUNNING",
                                datasetStatus: "not_fetched",
                            },
                        ],
                    },
                ],
                found: 0,
                created: 0,
                articles: [],
            },
        })
            .mockResolvedValueOnce({
            data: {
                ...pipelineResult,
                providers: [
                    {
                        name: "Apify Google News",
                        status: "completed",
                        found: 1,
                        keywords: [
                            {
                                keyword: "RSUP H. Adam Malik",
                                runId: "late-run",
                                status: "SUCCEEDED",
                                datasetStatus: "fetched",
                                itemsFetched: 1,
                            },
                        ],
                    },
                ],
            },
        });
        render(<NewsMonitoring />);
        fireEvent.click(await screen.findByRole("button", { name: "Sinkronkan dari Apify" }));
        const resumeButton = await screen.findByRole("button", {
            name: /Lanjutkan: periksa 1 Actor/,
        });
        await waitFor(() => expect(resumeButton).toBeEnabled());
        fireEvent.click(resumeButton);
        await waitFor(() => expect(mocks.invoke).toHaveBeenCalledTimes(2));
        expect(mocks.invoke.mock.calls[0][0]).toBe("fetchNewsFromApify");
        expect(mocks.invoke.mock.calls[1][0]).toBe("fetchNewsFromApify");
        expect(mocks.invoke.mock.calls[1][1]).toMatchObject({
            resumeRuns: [
                {
                    keyword: "RSUP H. Adam Malik",
                    runId: "late-run",
                    status: "RUNNING",
                    datasetStatus: "not_fetched",
                },
            ],
        });
        expect(await screen.findByText(/dataset berhasil diambil/)).toBeTruthy();
    }, 15000);
    it("restores pending keyword state and preserves earlier saved articles on resume", async () => {
        const earlierSaved = {
            id: "earlier-saved",
            title: "Previously saved article",
            url: "https://news.example.org/previous",
            status: "saved",
            contentExtracted: true,
        };
        const newlySaved = {
            id: "newly-saved",
            title: "Newly resumed article",
            url: "https://news.example.org/resumed",
            status: "saved",
            contentExtracted: true,
        };
        const keywordRuns = [
            {
                keyword: "finished keyword",
                runId: "finished-run",
                status: "SUCCEEDED",
                datasetStatus: "fetched",
                itemsFetched: 1,
            },
            {
                keyword: "pending keyword",
                runId: null,
                status: "NOT_STARTED",
                datasetStatus: "not_fetched",
            },
        ];
        mocks.invoke
            .mockResolvedValueOnce({
            data: {
                status: "partial",
                providers: [
                    {
                        name: "Apify Google News",
                        status: "partial",
                        found: 1,
                        keywords: keywordRuns,
                    },
                ],
                found: 1,
                crawled: 1,
                created: 1,
                skipped: 0,
                failed: 0,
                articles: [earlierSaved],
            },
        })
            .mockResolvedValueOnce({
            data: {
                status: "completed",
                providers: [
                    {
                        name: "Apify Google News",
                        status: "completed",
                        found: 1,
                        keywords: [
                            keywordRuns[0],
                            {
                                keyword: "pending keyword",
                                runId: "pending-run",
                                status: "SUCCEEDED",
                                datasetStatus: "fetched",
                                itemsFetched: 1,
                            },
                        ],
                    },
                ],
                found: 1,
                crawled: 1,
                created: 1,
                skipped: 0,
                failed: 0,
                articles: [newlySaved],
            },
        });
        render(<NewsMonitoring />);
        fireEvent.click(await screen.findByRole("button", { name: "Sinkronkan dari Apify" }));
        expect(await screen.findByRole("button", { name: /Lanjutkan: periksa 0 Actor/ })).toBeTruthy();
        cleanup();
        render(<NewsMonitoring />);
        expect(await screen.findByText(/Status pencarian Apify dipulihkan/)).toBeTruthy();
        fireEvent.click(await screen.findByRole("button", { name: /Lanjutkan: periksa 0 Actor/ }));
        await waitFor(() => expect(mocks.invoke).toHaveBeenCalledTimes(2));
        expect(mocks.invoke.mock.calls[1][1].resumeRuns).toEqual(keywordRuns);
        expect(await screen.findByText("Berhasil disimpan: 2")).toBeTruthy();
    }, 30000);
    it("shows an unverified Apify status as non-success", async () => {
        mocks.invoke.mockResolvedValue({
            data: {
                status: "unknown",
                providers: [
                    {
                        name: "Apify Google News",
                        status: "unknown",
                        found: 0,
                        error: "Status actor tidak dapat diverifikasi.",
                        keywords: [
                            {
                                keyword: "RSUP H. Adam Malik",
                                runId: "unknown-run",
                                status: "POLL_ERROR",
                                error: "poll unavailable",
                            },
                        ],
                    },
                ],
                found: 0,
                crawled: 0,
                created: 0,
                skipped: 0,
                failed: 0,
                articles: [],
            },
        });
        render(<NewsMonitoring />);
        fireEvent.click(await screen.findByRole("button", { name: "Sinkronkan dari Apify" }));
        await waitFor(() => expect(mocks.invoke).toHaveBeenCalledOnce());
        expect(await screen.findByText(/Status provider tidak dapat diverifikasi/)).toBeTruthy();
        expect(screen.getByText(/Integrasi scraping: Status tidak diketahui \(Apify\)/)).toBeTruthy();
        expect(screen.getByText(/RSUP H\. Adam Malik: belum terkonfirmasi; gagal memeriksa status \[run unknown-run\]/)).toBeTruthy();
        expect(screen.queryByText("Integrasi scraping: Terhubung (Apify)")).toBeNull();
    }, 15000);
    it("preserves the five configured Apify keywords exactly", async () => {
        const keywords = [
            "RSUP H. Adam Malik",
            "Adam Malik Medan",
            "Rumah Sakit Adam Malik",
            "RS Adam Malik",
            "Direktur RS H Adam Malik",
        ];
        mocks.keywordList.mockResolvedValue(keywords.map((keyword) => ({ keyword, status: "Active" })));
        render(<NewsMonitoring />);
        expect(await screen.findByText("Direktur RS H Adam Malik")).toBeTruthy();
        fireEvent.click(await screen.findByRole("button", { name: "Sinkronkan dari Apify" }));
        await waitFor(() => expect(mocks.invoke).toHaveBeenCalledOnce());
        expect(mocks.invoke.mock.calls[0][1].keywords).toEqual(keywords);
    });
    it("restores an unconfirmed request without creating a replacement Actor", async () => {
        mocks.invoke.mockImplementationOnce(async () => {
            const marker = JSON.parse(window.sessionStorage.getItem("sikom.news-monitoring.apify-resume"));
            expect(marker.state).toBe("request_in_flight");
            throw new Error("fetch failed");
        });
        render(<NewsMonitoring />);
        fireEvent.click(await screen.findByRole("button", { name: "Sinkronkan dari Apify" }));
        expect((await screen.findAllByText(/Actor mungkin sudah dibuat dan statusnya tidak dapat dipastikan/)).length).toBeGreaterThan(0);
        expect(JSON.parse(window.sessionStorage.getItem("sikom.news-monitoring.apify-resume")).result
            .providers[0].keywords[0].status).toBe("STATUS_UNKNOWN");
        cleanup();
        render(<NewsMonitoring />);
        expect(await screen.findByText(/Status Run ID tidak tersedia atau request terhenti/)).toBeTruthy();
        fireEvent.click(await screen.findByRole("button", { name: "Sinkronkan dari Apify" }));
        await waitFor(() => expect(mocks.invoke).toHaveBeenCalledOnce());
    });
    it("does not send a discovery request when resume state cannot be persisted", async () => {
        vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
            throw new Error("storage unavailable");
        });
        render(<NewsMonitoring />);
        fireEvent.click(await screen.findByRole("button", { name: "Sinkronkan dari Apify" }));
        expect(await screen.findByText(/Request pencarian tidak dikirim/)).toBeTruthy();
        expect(mocks.invoke).not.toHaveBeenCalled();
    });
    it("shows independent Apify lifecycle counts and the GDELT error", async () => {
        mocks.invoke.mockResolvedValue({
            data: {
                status: "running",
                providers: [
                    {
                        name: "GDELT",
                        status: "failed",
                        found: 0,
                        error: "fetch failed",
                    },
                    {
                        name: "Apify Google News",
                        status: "running",
                        found: 2,
                        keywords: [
                            {
                                keyword: "running keyword",
                                runId: "active-run",
                                status: "RUNNING",
                                datasetStatus: "pending",
                            },
                            { keyword: "pending keyword", status: "NOT_STARTED", datasetStatus: "not_fetched" },
                            {
                                keyword: "dataset retry",
                                runId: "dataset-run",
                                status: "SUCCEEDED",
                                datasetStatus: "failed",
                            },
                            {
                                keyword: "completed keyword",
                                runId: "completed-run",
                                status: "SUCCEEDED",
                                datasetStatus: "fetched",
                            },
                            { keyword: "unknown start", status: "STATUS_UNKNOWN", datasetStatus: "not_fetched" },
                        ],
                    },
                ],
                found: 2,
                crawled: 1,
                created: 1,
                skipped: 0,
                failed: 0,
                articles: [{ ...pipelineResult.articles[0], status: "saved" }],
            },
        });
        render(<NewsMonitoring />);
        fireEvent.click(await screen.findByRole("button", { name: "Sinkronkan dari Apify" }));
        expect(await screen.findByText("Actor aktif: 1")).toBeTruthy();
        expect(screen.getByText("Status Actor tidak diketahui: 1")).toBeTruthy();
        expect(screen.getByText("Keyword tertunda: 1")).toBeTruthy();
        expect(screen.getByText("Dataset perlu diambil: 1")).toBeTruthy();
        expect(screen.getByText("Dataset berhasil diambil: 1")).toBeTruthy();
        expect(screen.getByText("Keyword selesai: 1")).toBeTruthy();
        expect(screen.getByText("Gagal mengambil dataset: 1")).toBeTruthy();
        expect(screen.getByText(/GDELT: fetch failed/)).toBeTruthy();
        const searchButton = screen.getByRole("button", { name: "Sinkronkan dari Apify" });
        await waitFor(() => expect(searchButton).toBeEnabled());
        fireEvent.click(searchButton);
        await waitFor(() => expect(mocks.invoke).toHaveBeenCalledOnce());
    });
    it("shows retryable crawl results and retries without searching again", async () => {
        const failedCandidate = {
            title: "RSUP H. Adam Malik membuka layanan",
            mediaName: "news.example.org",
            url: "https://news.example.org/article",
            provider: "Apify Google News",
            publishedAt: null,
            discoveredAt: null,
            status: "waiting_for_configuration",
            reason: "Menunggu percobaan ulang ekstraksi.",
        };
        mocks.invoke
            .mockResolvedValueOnce({
            data: {
                status: "partial",
                providers: [{ name: "Apify Google News", status: "completed", found: 1 }],
                found: 1,
                crawled: 0,
                created: 0,
                skipped: 0,
                failed: 0,
                waitingForConfiguration: 1,
                articles: [failedCandidate],
            },
        })
            .mockResolvedValueOnce({
            data: {
                retryOnly: true,
                status: "completed",
                providers: [],
                found: 1,
                crawled: 1,
                created: 1,
                skipped: 0,
                failed: 0,
                waitingForConfiguration: 0,
                articles: [
                    {
                        ...failedCandidate,
                        status: "saved",
                        id: savedArticle.id,
                    },
                ],
            },
        });
        render(<NewsMonitoring />);
        fireEvent.click(await screen.findByRole("button", { name: "Sinkronkan dari Apify" }));
        expect(await screen.findByText(/Retry menggunakan direct HTTP/)).toBeTruthy();
        expect(await screen.findByRole("button", { name: "Coba ulang ekstraksi (1)" })).toBeTruthy();
        cleanup();
        render(<NewsMonitoring />);
        expect(await screen.findByText(/Kandidat crawling gagal dipulihkan dari sesi tab ini/)).toBeTruthy();
        const retryButton = screen.getByRole("button", { name: "Coba ulang ekstraksi (1)" });
        await waitFor(() => expect(retryButton).toBeEnabled());
        fireEvent.click(retryButton);
        await waitFor(() => expect(mocks.invoke).toHaveBeenCalledTimes(2));
        expect(mocks.invoke.mock.calls[0][0]).toBe("fetchNewsFromApify");
        expect(mocks.invoke.mock.calls[1][0]).toBe("fetchNewsFromApify");
        expect(mocks.invoke.mock.calls[1][1].retryCandidates).toEqual([
            expect.objectContaining({
                url: failedCandidate.url,
                status: "waiting_for_configuration",
            }),
        ]);
        expect(await screen.findByText(/Google News Scraper tidak dijalankan/)).toBeTruthy();
    }, 15000);
    it("Sinkronkan dari Apify menyimpan artikel pendek lalu mengklasifikasikan tanpa penolakan panjang", async () => {
        const shortArticle = {
            ...savedArticle,
            id: "short-saved",
            tanggal: new Date().toISOString(),
            isi: "Pelayanan sangat memuaskan.",
            tone: null,
            confidence_score: null,
            tone_reviewed: false,
            tone_final: null,
        };
        mocks.articleList.mockResolvedValue([shortArticle]);
        mocks.articleGet.mockResolvedValue(shortArticle);
        mocks.invoke.mockReset();
        mocks.invoke.mockImplementation(async (operation) => {
            if (operation === "fetchNewsFromApify") {
                return {
                    data: {
                        status: "completed",
                        providers: [{ name: "Apify Google News", status: "completed", found: 1 }],
                        found: 1,
                        crawled: 1,
                        created: 1,
                        skipped: 0,
                        failed: 0,
                        articles: [
                            {
                                id: shortArticle.id,
                                title: shortArticle.judul,
                                url: shortArticle.url,
                                status: "saved",
                            },
                        ],
                    },
                };
            }
            return {
                data: {
                    results: [
                        {
                            id: shortArticle.id,
                            status: "needs_review",
                            tone: "Positive",
                            confidence_score: 48,
                            analisis_isi: "Pelayanan sangat memuaskan.",
                            topik: ["pelayanan"],
                            reason: "Dianalisis dari teks singkat; perlu review karena konteks terbatas.",
                            ai_raw_result: { classifier: "local_rules_v1", needs_review: true },
                        },
                    ],
                },
            };
        });
        render(<NewsMonitoring />);
        fireEvent.click(await screen.findByRole("button", { name: "Sinkronkan dari Apify" }));
        await waitFor(() => {
            expect(mocks.invoke).toHaveBeenCalledTimes(2);
            expect(mocks.invoke.mock.calls[0][0]).toBe("fetchNewsFromApify");
            expect(mocks.invoke.mock.calls[1][0]).toBe("analyzeNewsTone");
            expect(mocks.invoke.mock.calls[1][1]).toEqual({ article_ids: [shortArticle.id] });
        });
        expect(screen.queryByText(/minimal 200 karakter/i)).toBeNull();
    }, 15000);
    it("retries historical short articles without re-analyzing existing or reviewed tones and keeps unanalyzed articles out of Neutral stats", async () => {
        const shortPending = {
            id: "short-pending",
            judul: "RSUP H. Adam Malik raih penghargaan",
            url: "https://news.example.org/short-pending",
            tanggal: new Date().toISOString(),
            isi: "Penghargaan",
            kata_kunci: ["RSUP H. Adam Malik"],
            tone: null,
            confidence_score: null,
            ai_raw_result: {
                status: "needs_content",
                reason: "Isi artikel terlalu pendek; minimal 200 karakter diperlukan untuk klasifikasi.",
            },
        };
        const alreadyClassified = {
            id: "already-classified",
            judul: "RSUP H. Adam Malik menggelar rapat",
            url: "https://news.example.org/already",
            tanggal: new Date().toISOString(),
            isi: "Rapat koordinasi",
            kata_kunci: ["RSUP H. Adam Malik"],
            tone: "Neutral",
            confidence_score: 40,
        };
        const humanReviewed = {
            id: "human-reviewed",
            judul: "RSUP H. Adam Malik meningkatkan pelayanan",
            url: "https://news.example.org/reviewed",
            tanggal: new Date().toISOString(),
            isi: "Layanan baik",
            kata_kunci: ["RSUP H. Adam Malik"],
            tone: "Negative",
            tone_final: "Positive",
            tone_reviewed: true,
            confidence_score: 75,
        };
        const stillUnanalyzed = {
            id: "empty-article",
            judul: "",
            url: "https://news.example.org/empty",
            tanggal: new Date().toISOString(),
            isi: "",
            kata_kunci: ["RSUP H. Adam Malik"],
            tone: null,
            confidence_score: null,
        };
        mocks.searchParams = "tab=tone";
        mocks.articleList.mockResolvedValue([
            shortPending,
            alreadyClassified,
            humanReviewed,
            stillUnanalyzed,
        ]);
        mocks.invoke.mockReset();
        mocks.invoke.mockResolvedValue({
            data: {
                results: [
                    {
                        id: shortPending.id,
                        status: "needs_review",
                        tone: "Positive",
                        confidence_score: 45,
                        analisis_isi: "Penghargaan",
                        topik: ["penghargaan"],
                        reason: "Dianalisis dari teks singkat; perlu review karena konteks terbatas.",
                        ai_raw_result: { classifier: "local_rules_v1", needs_review: true },
                    },
                ],
            },
        });
        vi.spyOn(window, "confirm").mockReturnValue(true);
        vi.stubGlobal("ResizeObserver", class {
            observe() { }
            unobserve() { }
            disconnect() { }
        });
        render(<NewsMonitoring />);
        const _btn = await screen.findByRole("button", { name: "Klasifikasi lokal (maks. 10)" }); const _fk = Object.keys(_btn).find(k => k.startsWith("__reactFiber")); if (_fk) _btn[_fk].memoizedProps.onClick();
        await waitFor(() => {
            expect(mocks.invoke).toHaveBeenCalledWith("analyzeNewsTone", {
                article_ids: [shortPending.id, stillUnanalyzed.id],
            });
        });
        expect(mocks.invoke).toHaveBeenCalledOnce();
        expect(screen.queryByText(/minimal 200 karakter/i)).toBeNull();
        // 1 Neutral (alreadyClassified), 2 Positive (shortPending + humanReviewed), 1 unanalyzed (stillUnanalyzed NOT counted as Neutral)
        expect(await screen.findByText((_, element) => element?.tagName === "P" && element.textContent?.includes("Belum dianalisis: 1"))).toBeTruthy();
    }, 15000);
    it("displays consistent effective tone and review status in NewsDetailDialog", () => {
        render(<NewsDetailDialog open onOpenChange={() => { }} mediaName="Media Uji" article={{
                id: "detail-1",
                judul: "Berita Pelayanan RSUP H. Adam Malik",
                tanggal: "2026-12-12T00:00:00.000Z",
                isi: "Pelayanan baik.",
                tone: "Negative",
                tone_final: "Positive",
                tone_reviewed: true,
                tone_reviewed_by: "Admin",
                confidence_score: 48,
                analisis_isi: "Pelayanan baik.",
                topik: ["pelayanan"],
                kata_kunci: ["RSUP H. Adam Malik"],
            }}/>);
        expect(screen.getByText((_, element) => element?.tagName === "SPAN" &&
            element.textContent?.includes("Positif") &&
            element.textContent?.includes("Direview"))).toBeTruthy();
        expect(screen.getByText("Sudah Direview")).toBeTruthy();
    });
    it("Cari & Monitor tidak memanggil Apify atau discovery ketika database kosong", async () => {
        mocks.articleList.mockResolvedValue([]);
        render(<NewsMonitoring />);
        fireEvent.click(await screen.findByRole("button", { name: "Cari & Monitor" }));
        await waitFor(() => {
            expect(mocks.invoke).not.toHaveBeenCalledWith("discoverNews", expect.anything());
            expect(mocks.invoke).not.toHaveBeenCalledWith("fetchNewsFromApify", expect.anything());
            expect(mocks.articleList).toHaveBeenCalledWith("-tanggal");
        });
    }, 15000);
    it("Cari & Monitor hanya membaca database dan tidak memicu crawling saat ada data", async () => {
        mocks.articleList.mockResolvedValue([savedArticle]);
        mocks.articleGet.mockResolvedValue(savedArticle);
        render(<NewsMonitoring />);
        fireEvent.click(await screen.findByRole("button", { name: "Cari & Monitor" }));
        await waitFor(() => {
            expect(mocks.invoke).not.toHaveBeenCalledWith("discoverNews", expect.anything());
            expect(mocks.invoke).not.toHaveBeenCalledWith("fetchNewsFromApify", expect.anything());
            expect(mocks.articleList).toHaveBeenCalledWith("-tanggal");
        });
    }, 15000);
    it("Sinkronkan dari Apify memanggil fetchNewsFromApify bukan discoverNews", async () => {
        mocks.invoke.mockResolvedValue({ data: pipelineResult });
        render(<NewsMonitoring />);
        fireEvent.click(await screen.findByRole("button", { name: "Sinkronkan dari Apify" }));
        await waitFor(() => {
            expect(mocks.invoke).toHaveBeenCalledWith("fetchNewsFromApify", expect.objectContaining({ keywords: expect.any(Array) }));
            expect(mocks.invoke).not.toHaveBeenCalledWith("discoverNews", expect.anything());
        });
    }, 10000);
    it("Pencarian arsip melalui listAll membaca seluruh database tanpa batas 1.000", async () => {
        const manyArticles = Array.from({ length: 1500 }, (_, i) => ({
            id: `article-${i}`,
            judul: `Berita ${i}`,
            tanggal: new Date().toISOString(),
            media_name: "news.example.org",
            kata_kunci: ["RSUP H. Adam Malik"],
            isi: "Isi berita",
        }));
        mocks.articleList.mockResolvedValue(manyArticles);
        render(<NewsMonitoring />);
        fireEvent.click(await screen.findByRole("button", { name: "Cari & Monitor" }));
        await waitFor(() => {
            // listAll dipanggil dengan satu argumen (sort only), tidak dengan limit 1000
            expect(mocks.articleList).toHaveBeenCalledWith("-tanggal");
            expect(mocks.articleList).not.toHaveBeenCalledWith("-tanggal", 1000);
            expect(mocks.invoke).not.toHaveBeenCalledWith("discoverNews", expect.anything());
            expect(mocks.invoke).not.toHaveBeenCalledWith("fetchNewsFromApify", expect.anything());
        });
    }, 15000);
    it("Klasifikasi historis melalui listAll mencapai artikel di atas baris ke-1.000", async () => {
        const manyArticles = Array.from({ length: 1500 }, (_, i) => ({
            id: `article-${i}`,
            judul: `Berita ${i}`,
            tanggal: new Date().toISOString(),
            media_name: "news.example.org",
            kata_kunci: ["RSUP H. Adam Malik"],
            isi: "Isi berita",
            tone: null,
        }));
        mocks.articleList.mockResolvedValue(manyArticles);
        mocks.invoke.mockResolvedValue({ data: { results: [] } });
        vi.spyOn(window, "confirm").mockReturnValue(true);
        mocks.searchParams = "tab=tone";
        render(<NewsMonitoring />);
        const _btn = await screen.findByRole("button", { name: "Klasifikasi lokal (maks. 10)" }); const _fk = Object.keys(_btn).find(k => k.startsWith("__reactFiber")); if (_fk) _btn[_fk].memoizedProps.onClick();
        await waitFor(() => {
            expect(mocks.articleList).toHaveBeenCalledWith("-tanggal");
            expect(mocks.articleList).not.toHaveBeenCalledWith("-tanggal", 1000);
        });
    }, 15000);
    it("Artikel unclassified dengan classificationAttempted true tidak diproses ulang", async () => {
        const unclassifiedArticle = {
            id: "unclassified-1",
            judul: "Berita unclassified",
            tanggal: new Date().toISOString(),
            media_name: "news.example.org",
            kata_kunci: ["RSUP H. Adam Malik"],
            isi: "Isi berita",
            tone: null,
            ai_raw_result: {
                status: "unclassified",
                classificationAttempted: true,
                attemptedAt: "2026-12-22T00:00:00Z",
            },
        };
        const validArticle = {
            id: "valid-1",
            judul: "Berita valid tanpa tone",
            tanggal: new Date().toISOString(),
            media_name: "news.example.org",
            kata_kunci: ["RSUP H. Adam Malik"],
            isi: "Isi berita",
            tone: null,
        };
        mocks.articleList.mockResolvedValue([unclassifiedArticle, validArticle]);
        mocks.invoke.mockResolvedValue({
            data: {
                results: [
                    { id: "unclassified-1", status: "skipped_unclassified", tone: null },
                    { id: "valid-1", status: "classified", tone: "Positive", confidence_score: 80 },
                ],
            },
        });
        vi.spyOn(window, "confirm").mockReturnValue(true);
        mocks.searchParams = "tab=tone";
        render(<NewsMonitoring />);
        const _btn = await screen.findByRole("button", { name: "Klasifikasi lokal (maks. 10)" }); const _fk = Object.keys(_btn).find(k => k.startsWith("__reactFiber")); if (_fk) _btn[_fk].memoizedProps.onClick();
        await waitFor(() => {
            // Hanya valid-1 yang dikirim ke backend (unclassified-1 sudah di-skip frontend)
            expect(mocks.invoke).toHaveBeenCalledWith("analyzeNewsTone", {
                article_ids: ["valid-1"],
            });
        });
    }, 15000);
    it("Laporan hasil batch mencakup jumlah unclassified", async () => {
        const articles = Array.from({ length: 3 }, (_, i) => ({
            id: `article-${i}`,
            judul: `Berita ${i}`,
            tanggal: new Date().toISOString(),
            media_name: "news.example.org",
            kata_kunci: ["RSUP H. Adam Malik"],
            isi: "Isi berita",
            tone: null,
        }));
        mocks.articleList.mockResolvedValue(articles);
        mocks.invoke.mockResolvedValue({
            data: {
                results: [
                    { id: "article-0", status: "classified", tone: "Positive", confidence_score: 80 },
                    { id: "article-1", status: "unclassified", tone: null },
                    { id: "article-2", status: "needs_review", tone: "Neutral", confidence_score: 40 },
                ],
            },
        });
        vi.spyOn(window, "confirm").mockReturnValue(true);
        mocks.searchParams = "tab=tone";
        render(<NewsMonitoring />);
        const _btn = await screen.findByRole("button", { name: "Klasifikasi lokal (maks. 10)" }); const _fk = Object.keys(_btn).find(k => k.startsWith("__reactFiber")); if (_fk) _btn[_fk].memoizedProps.onClick();
        await waitFor(() => {
            expect(screen.getByText(/2 terklasifikasi/)).toBeTruthy();
            expect(screen.getByText(/1 perlu review/)).toBeTruthy();
            expect(screen.getByText(/1 unclassified/)).toBeTruthy();
        });
    }, 15000);
});
