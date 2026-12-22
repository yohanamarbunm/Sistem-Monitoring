import { afterEach, describe, expect, it, vi } from "vitest";
import { resumeNewsWithApify, searchNewsWithApify, } from "@/lib/operations/fetchNewsFromApify.server";
const ACTOR_ID = "actor-id";
describe("Apify Google News runs", () => {
    afterEach(() => {
        vi.unstubAllEnvs();
        vi.unstubAllGlobals();
        vi.useRealTimers();
    });
    it("keeps the Actor's configured memory allocation unchanged", async () => {
        vi.stubEnv("APIFY_API_TOKEN", "test-token");
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(Response.json({
            data: {
                id: "run-id",
                defaultDatasetId: "dataset-id",
                status: "SUCCEEDED",
            },
        }))
            .mockResolvedValueOnce(Response.json([
            {
                title: "Test news article",
                url: "https://news.example.org/article",
            },
        ]));
        vi.stubGlobal("fetch", fetchMock);
        const result = await searchNewsWithApify({ keywords: ["RS Adam Malik"] });
        const runUrl = new URL(fetchMock.mock.calls[0][0]);
        expect(runUrl.searchParams.has("memory")).toBe(false);
        expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe("Bearer test-token");
        expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
            query: "RS Adam Malik",
            language: "ID:id",
            maxItems: 100,
        });
        expect(result.articles[0].publishedAt).toBeNull();
    });
    it("keeps successful keyword results when another keyword run fails", async () => {
        vi.stubEnv("APIFY_API_TOKEN", "test-token");
        const fetchMock = vi.fn(async (url, options) => {
            const parsed = new URL(url);
            if (parsed.pathname.endsWith("/runs")) {
                const { query } = JSON.parse(options.body);
                if (query === "broken keyword") {
                    return Response.json({ error: { message: "run rejected" } }, { status: 402 });
                }
                return Response.json({
                    data: {
                        id: "successful-run",
                        defaultDatasetId: "successful-dataset",
                        status: "SUCCEEDED",
                    },
                });
            }
            return Response.json([
                {
                    title: "RSUP H. Adam Malik opens a new service",
                    url: "https://news.example.org/article",
                },
            ]);
        });
        vi.stubGlobal("fetch", fetchMock);
        const result = await searchNewsWithApify({
            keywords: ["successful keyword", "broken keyword"],
            maxPerQuery: 2,
        });
        expect(result.articles).toHaveLength(1);
        expect(result.runs.map((run) => run.status)).toEqual(["SUCCEEDED", "START_ERROR"]);
        expect(result.runs[1].error).toContain("run rejected");
        expect(result.status).toBe("partial");
    });
    it("processes configured keyword lists larger than the previous ten-keyword cap", async () => {
        vi.stubEnv("APIFY_API_TOKEN", "test-token");
        const fetchMock = vi.fn(async (url, options) => {
            const parsed = new URL(url);
            if (parsed.pathname.endsWith("/runs")) {
                const { query, maxItems } = JSON.parse(options.body);
                expect(maxItems).toBe(9);
                return Response.json({
                    data: {
                        id: `run-${query}`,
                        defaultDatasetId: `dataset-${query}`,
                        status: "SUCCEEDED",
                    },
                });
            }
            return Response.json([]);
        });
        vi.stubGlobal("fetch", fetchMock);
        const keywords = Array.from({ length: 11 }, (_, index) => `keyword ${index + 1}`);
        const result = await searchNewsWithApify({ keywords, maxPerQuery: 10 });
        expect(result.runs.map((run) => run.keyword)).toEqual(keywords);
        expect(result.runs.every((run) => run.status === "SUCCEEDED")).toBe(true);
        expect(result.runs).toHaveLength(11);
    });
    it("preserves Apify terminal run states for each keyword", async () => {
        vi.stubEnv("APIFY_API_TOKEN", "test-token");
        const statuses = {
            failed: "FAILED",
            aborted: "ABORTED",
            "timed out": "TIMED-OUT",
        };
        const fetchMock = vi.fn(async (_url, options) => {
            const { query } = JSON.parse(options.body);
            return Response.json({
                data: {
                    id: `run-${query}`,
                    status: statuses[query],
                },
            });
        });
        vi.stubGlobal("fetch", fetchMock);
        const result = await searchNewsWithApify({ keywords: Object.keys(statuses) });
        expect(result.runs.map((run) => run.status)).toEqual(Object.values(statuses));
        expect(result.articles).toEqual([]);
        expect(result.status).toBe("failed");
        expect(fetchMock).toHaveBeenCalledTimes(3);
    });
    it("paginates dataset items", async () => {
        vi.stubEnv("APIFY_API_TOKEN", "test-token");
        const offsets = [];
        const fetchMock = vi.fn(async (url) => {
            const parsed = new URL(url);
            if (parsed.pathname.endsWith("/runs")) {
                return Response.json({
                    data: { id: "paged-run", defaultDatasetId: "paged-dataset", status: "SUCCEEDED" },
                });
            }
            offsets.push(Number(parsed.searchParams.get("offset")));
            const count = offsets.length === 1 ? 50 : 20;
            return Response.json(Array.from({ length: count }, (_, index) => ({
                title: `Article ${offsets[offsets.length - 1] + index}`,
                url: `https://news.example.org/article-${offsets[offsets.length - 1] + index}`,
            })));
        });
        vi.stubGlobal("fetch", fetchMock);
        const result = await searchNewsWithApify({ keywords: ["hospital news"], maxPerQuery: 100 });
        expect(result.articles).toHaveLength(70);
        expect(offsets).toEqual([0, 50]);
    });
    it("reports RUNNING after its bounded polling window", async () => {
        vi.stubEnv("APIFY_API_TOKEN", "test-token");
        vi.useFakeTimers();
        const pollStatuses = [];
        const fetchMock = vi.fn(async (url) => {
            const parsed = new URL(url);
            if (parsed.pathname.endsWith("/runs")) {
                return Response.json({
                    data: { id: "running-run", status: "RUNNING" },
                });
            }
            pollStatuses.push("RUNNING");
            return Response.json({
                data: { id: "running-run", actId: ACTOR_ID, status: "RUNNING" },
            });
        });
        vi.stubGlobal("fetch", fetchMock);
        const pending = searchNewsWithApify({ keywords: ["hospital news"] });
        await vi.runAllTimersAsync();
        const result = await pending;
        expect(pollStatuses).toHaveLength(8);
        expect(result.runs[0].status).toBe("RUNNING");
        expect(result.runs[0].runId).toBe("running-run");
        expect(result.status).toBe("running");
    });
    it("resumes a run that succeeds more than 16 seconds after its initial poll window", async () => {
        vi.stubEnv("APIFY_API_TOKEN", "test-token");
        vi.useFakeTimers();
        const startedAt = Date.now();
        let startCalls = 0;
        const fetchMock = vi.fn(async (url, options) => {
            const parsed = new URL(url);
            if (parsed.pathname.endsWith("/runs") && options.method === "POST") {
                startCalls += 1;
                return Response.json({
                    data: {
                        id: "late-success-run",
                        defaultDatasetId: "late-success-dataset",
                        status: "RUNNING",
                    },
                });
            }
            if (parsed.pathname === "/v2/acts/lhotanova~google-news-scraper") {
                return Response.json({ data: { id: ACTOR_ID } });
            }
            if (parsed.pathname.includes("/actor-runs/")) {
                return Response.json({
                    data: {
                        id: "late-success-run",
                        actId: ACTOR_ID,
                        defaultDatasetId: "late-success-dataset",
                        status: Date.now() - startedAt > 16000 ? "SUCCEEDED" : "RUNNING",
                    },
                });
            }
            return Response.json(Array.from({ length: 8 }, (_, index) => ({
                title: `Late article ${index + 1}`,
                url: `https://news.example.org/late-${index + 1}`,
            })));
        });
        vi.stubGlobal("fetch", fetchMock);
        const initialRequest = searchNewsWithApify({ keywords: ["RSUP H. Adam Malik"] });
        await vi.runAllTimersAsync();
        const initial = await initialRequest;
        expect(Date.now() - startedAt).toBeLessThan(16000);
        expect(initial.status).toBe("running");
        expect(initial.runs[0].runId).toBe("late-success-run");
        await vi.advanceTimersByTimeAsync(20000);
        const resumed = await resumeNewsWithApify({
            resumeRuns: [
                {
                    keyword: "RSUP H. Adam Malik",
                    runId: initial.runs[0].runId,
                    status: initial.runs[0].status,
                },
            ],
        });
        expect(Date.now() - startedAt).toBeGreaterThan(16000);
        expect(startCalls).toBe(1);
        expect(resumed.status).toBe("completed");
        expect(resumed.articles).toHaveLength(8);
        expect(resumed.runs[0]).toMatchObject({
            runId: "late-success-run",
            status: "SUCCEEDED",
            datasetStatus: "fetched",
            itemsFetched: 8,
        });
    });
    it("fetches datasets for two already-succeeded Run IDs without starting actors", async () => {
        vi.stubEnv("APIFY_API_TOKEN", "test-token");
        const startedRuns = [];
        const datasetReads = [];
        const fetchMock = vi.fn(async (url, options) => {
            const parsed = new URL(url);
            if (parsed.pathname.endsWith("/runs") && options.method === "POST") {
                startedRuns.push(url);
                return Response.json({ data: { id: "unexpected" } });
            }
            if (parsed.pathname === "/v2/acts/lhotanova~google-news-scraper") {
                return Response.json({ data: { id: ACTOR_ID } });
            }
            if (parsed.pathname.includes("/actor-runs/")) {
                const runId = decodeURIComponent(parsed.pathname.split("/").pop());
                return Response.json({
                    data: {
                        id: runId,
                        actId: ACTOR_ID,
                        defaultDatasetId: `dataset-${runId}`,
                        status: "SUCCEEDED",
                    },
                });
            }
            if (parsed.pathname.includes("/datasets/")) {
                const datasetId = parsed.pathname.split("/")[3];
                datasetReads.push(datasetId);
                const count = datasetId === "dataset-finished-8" ? 8 : 10;
                return Response.json(Array.from({ length: count }, (_, index) => ({
                    title: `Article ${index + 1}`,
                    url: `https://news.example.org/${datasetId}-${index + 1}`,
                })));
            }
            throw new Error(`Unexpected Apify request: ${parsed.pathname}`);
        });
        vi.stubGlobal("fetch", fetchMock);
        const result = await resumeNewsWithApify({
            resumeRuns: [
                { keyword: "RSUP H. Adam Malik", runId: "finished-8", status: "RUNNING" },
                { keyword: "Adam Malik Medan", runId: "finished-10", status: "RUNNING" },
            ],
        });
        expect(startedRuns).toEqual([]);
        expect(datasetReads.sort()).toEqual(["dataset-finished-10", "dataset-finished-8"]);
        expect(result.articles).toHaveLength(18);
        expect(result.runs.every((run) => run.datasetStatus === "fetched")).toBe(true);
        expect(result.status).toBe("completed");
    });
    it("uses a saved dataset ID for a succeeded run without polling or starting a run", async () => {
        vi.stubEnv("APIFY_API_TOKEN", "test-token");
        const fetchMock = vi.fn(async (url) => {
            const parsed = new URL(url);
            if (parsed.pathname === "/v2/acts/lhotanova~google-news-scraper") {
                return Response.json({ data: { id: ACTOR_ID } });
            }
            if (parsed.pathname.includes("/datasets/")) {
                expect(parsed.pathname).toContain("/datasets/saved-dataset/items");
                return Response.json([
                    { title: "Saved dataset article", url: "https://news.example.org/saved-dataset" },
                ]);
            }
            throw new Error(`Unexpected Apify request: ${parsed.pathname}`);
        });
        vi.stubGlobal("fetch", fetchMock);
        const result = await resumeNewsWithApify({
            resumeRuns: [
                {
                    keyword: "finished keyword",
                    runId: "finished-run",
                    actorId: ACTOR_ID,
                    datasetId: "saved-dataset",
                    status: "SUCCEEDED",
                    datasetStatus: "pending",
                },
            ],
        });
        expect(fetchMock.mock.calls.some(([url, options]) => options?.method === "POST")).toBe(false);
        expect(fetchMock.mock.calls.some(([url]) => new URL(url).pathname.includes("/actor-runs/"))).toBe(false);
        expect(result.runs[0]).toMatchObject({
            runId: "finished-run",
            datasetId: "saved-dataset",
            status: "SUCCEEDED",
            datasetStatus: "fetched",
        });
        expect(result.articles).toHaveLength(1);
    });
    it("starts only pending keywords and preserves completed and failed keyword states", async () => {
        vi.stubEnv("APIFY_API_TOKEN", "test-token");
        const startedKeywords = [];
        const fetchedDatasets = [];
        const fetchMock = vi.fn(async (url, options) => {
            const parsed = new URL(url);
            if (parsed.pathname.endsWith("/runs") && options.method === "POST") {
                const { query } = JSON.parse(options.body);
                startedKeywords.push(query);
                return Response.json({
                    data: {
                        id: `run-${query.replace(/\s+/g, "-")}`,
                        defaultDatasetId: `dataset-${query.replace(/\s+/g, "-")}`,
                        status: "SUCCEEDED",
                    },
                });
            }
            if (parsed.pathname.includes("/datasets/")) {
                const datasetId = parsed.pathname.split("/")[3];
                fetchedDatasets.push(datasetId);
                return Response.json([
                    {
                        title: `Article for ${datasetId}`,
                        url: `https://news.example.org/${datasetId}`,
                    },
                ]);
            }
            throw new Error(`Unexpected Apify request: ${parsed.pathname}`);
        });
        vi.stubGlobal("fetch", fetchMock);
        const result = await resumeNewsWithApify({
            resumeRuns: [
                {
                    keyword: "completed keyword",
                    runId: "completed-run",
                    status: "SUCCEEDED",
                    datasetStatus: "fetched",
                    datasetId: "completed-dataset",
                    itemsFetched: 1,
                },
                {
                    keyword: "failed keyword",
                    runId: "failed-run",
                    status: "FAILED",
                    datasetStatus: "not_fetched",
                },
                { keyword: "pending one", status: "NOT_STARTED" },
                { keyword: "pending two", status: "NOT_STARTED" },
                { keyword: "pending three", status: "NOT_STARTED" },
            ],
            dateFrom: "2026-12-01",
            dateTo: "2026-12-31",
            maxPerQuery: 2,
        });
        expect(startedKeywords).toEqual(["pending one", "pending two", "pending three"]);
        expect(fetchedDatasets).not.toContain("completed-dataset");
        expect(result.articles).toHaveLength(3);
        expect(result.runs.map((run) => run.keyword)).toEqual([
            "completed keyword",
            "failed keyword",
            "pending one",
            "pending two",
            "pending three",
        ]);
        expect(result.runs.map((run) => run.status)).toEqual([
            "SUCCEEDED",
            "FAILED",
            "SUCCEEDED",
            "SUCCEEDED",
            "SUCCEEDED",
        ]);
        expect(result.status).toBe("partial");
    });
    it("uses an available slot while a saved Run ID remains RUNNING", async () => {
        vi.stubEnv("APIFY_API_TOKEN", "test-token");
        vi.useFakeTimers();
        const startCalls = [];
        const fetchMock = vi.fn(async (url, options) => {
            const parsed = new URL(url);
            if (parsed.pathname.endsWith("/runs") && options.method === "POST") {
                startCalls.push(url);
                return Response.json({ data: { id: "unexpected-run" } });
            }
            if (parsed.pathname === "/v2/acts/lhotanova~google-news-scraper") {
                return Response.json({ data: { id: ACTOR_ID } });
            }
            const runId = decodeURIComponent(parsed.pathname.split("/").pop());
            return Response.json({ data: { id: runId, actId: ACTOR_ID, status: "RUNNING" } });
        });
        vi.stubGlobal("fetch", fetchMock);
        const pending = resumeNewsWithApify({
            resumeRuns: [
                { keyword: "active keyword", runId: "active-run", status: "RUNNING" },
                { keyword: "pending keyword", status: "NOT_STARTED" },
            ],
        });
        await vi.runAllTimersAsync();
        const result = await pending;
        expect(startCalls).toHaveLength(1);
        expect(result.runs.map((run) => run.status)).toEqual(["RUNNING", "RUNNING"]);
        expect(result.status).toBe("running");
    });
    it("uses a freed concurrency slot while another saved Run ID is still running", async () => {
        vi.stubEnv("APIFY_API_TOKEN", "test-token");
        vi.useFakeTimers();
        const startedKeywords = [];
        const fetchMock = vi.fn(async (url, options) => {
            const parsed = new URL(url);
            if (parsed.pathname === "/v2/acts/lhotanova~google-news-scraper") {
                return Response.json({ data: { id: ACTOR_ID } });
            }
            if (parsed.pathname.endsWith("/runs") && options.method === "POST") {
                const { query } = JSON.parse(options.body);
                startedKeywords.push(query);
                return Response.json({
                    data: { id: "new-run", defaultDatasetId: "new-dataset", status: "RUNNING" },
                });
            }
            const runId = decodeURIComponent(parsed.pathname.split("/").pop());
            return Response.json({ data: { id: runId, actId: ACTOR_ID, status: "RUNNING" } });
        });
        vi.stubGlobal("fetch", fetchMock);
        const pending = resumeNewsWithApify({
            resumeRuns: [
                {
                    keyword: "finished keyword",
                    runId: "finished-run",
                    status: "SUCCEEDED",
                    datasetStatus: "fetched",
                    itemsFetched: 1,
                },
                { keyword: "active keyword", runId: "active-run", status: "RUNNING" },
                { keyword: "pending one", status: "NOT_STARTED" },
                { keyword: "pending two", status: "NOT_STARTED" },
            ],
        });
        await vi.runAllTimersAsync();
        const result = await pending;
        expect(startedKeywords).toEqual(["pending one"]);
        expect(result.runs.map((run) => run.status)).toEqual([
            "SUCCEEDED",
            "RUNNING",
            "RUNNING",
            "NOT_STARTED",
        ]);
    });
    it("does not start any keyword when Actor creation has no Run ID and is unconfirmed", async () => {
        vi.stubEnv("APIFY_API_TOKEN", "test-token");
        const fetchMock = vi.fn();
        vi.stubGlobal("fetch", fetchMock);
        const result = await resumeNewsWithApify({
            resumeRuns: [
                { keyword: "uncertain keyword", status: "STATUS_UNKNOWN" },
                { keyword: "pending keyword", status: "NOT_STARTED" },
            ],
        });
        expect(fetchMock).not.toHaveBeenCalled();
        expect(result.runs.map((run) => run.status)).toEqual(["STATUS_UNKNOWN", "NOT_STARTED"]);
    });
    it("completes five keywords over resume cycles without restarting completed runs", async () => {
        vi.stubEnv("APIFY_API_TOKEN", "test-token");
        vi.useFakeTimers();
        const keywords = [
            "RSUP H. Adam Malik",
            "Adam Malik Medan",
            "Rumah Sakit Adam Malik",
            "RS Adam Malik",
            "Direktur RS H Adam Malik",
        ];
        const runStates = new Map();
        const startedKeywords = [];
        const datasetReads = [];
        const fetchMock = vi.fn(async (url, options = {}) => {
            const parsed = new URL(url);
            if (parsed.pathname.endsWith("/runs") && options.method === "POST") {
                const { query } = JSON.parse(options.body);
                const runId = `run-${startedKeywords.length + 1}`;
                startedKeywords.push(query);
                const status = query === keywords[4] ? "SUCCEEDED" : "RUNNING";
                runStates.set(runId, status);
                return Response.json({
                    data: { id: runId, actId: ACTOR_ID, defaultDatasetId: `dataset-${runId}`, status },
                });
            }
            if (parsed.pathname === "/v2/acts/lhotanova~google-news-scraper") {
                return Response.json({ data: { id: ACTOR_ID } });
            }
            if (parsed.pathname.includes("/actor-runs/")) {
                const runId = decodeURIComponent(parsed.pathname.split("/").pop());
                return Response.json({
                    data: {
                        id: runId,
                        actId: ACTOR_ID,
                        defaultDatasetId: `dataset-${runId}`,
                        status: runStates.get(runId),
                    },
                });
            }
            if (parsed.pathname.includes("/datasets/")) {
                const datasetId = parsed.pathname.split("/")[3];
                datasetReads.push(datasetId);
                return Response.json([
                    {
                        title: `Article ${datasetId}`,
                        url: `https://news.example.org/${datasetId}`,
                    },
                ]);
            }
            throw new Error(`Unexpected Apify request: ${parsed.pathname}`);
        });
        vi.stubGlobal("fetch", fetchMock);
        const initialRequest = searchNewsWithApify({ keywords });
        await vi.runAllTimersAsync();
        const initial = await initialRequest;
        expect(initial.runs.map((run) => run.status)).toEqual([
            "RUNNING",
            "RUNNING",
            "NOT_STARTED",
            "NOT_STARTED",
            "NOT_STARTED",
        ]);
        runStates.set("run-1", "SUCCEEDED");
        runStates.set("run-2", "SUCCEEDED");
        const firstResumeRequest = resumeNewsWithApify({ resumeRuns: initial.runs });
        await vi.runAllTimersAsync();
        const firstResume = await firstResumeRequest;
        expect(startedKeywords).toEqual(keywords.slice(0, 4));
        expect(firstResume.runs.map((run) => run.status)).toEqual([
            "SUCCEEDED",
            "SUCCEEDED",
            "RUNNING",
            "RUNNING",
            "NOT_STARTED",
        ]);
        expect(datasetReads.sort()).toEqual(["dataset-run-1", "dataset-run-2"]);
        runStates.set("run-3", "SUCCEEDED");
        runStates.set("run-4", "SUCCEEDED");
        const secondResumeRequest = resumeNewsWithApify({ resumeRuns: firstResume.runs });
        await vi.runAllTimersAsync();
        const secondResume = await secondResumeRequest;
        const callsAfterCompletion = fetchMock.mock.calls.length;
        const repeatedResume = await resumeNewsWithApify({ resumeRuns: secondResume.runs });
        expect(startedKeywords).toEqual(keywords);
        expect(secondResume.runs.every((run) => run.status === "SUCCEEDED")).toBe(true);
        expect(secondResume.runs.every((run) => run.datasetStatus === "fetched")).toBe(true);
        expect(secondResume.articles).toHaveLength(3);
        expect(datasetReads.sort()).toEqual([
            "dataset-run-1",
            "dataset-run-2",
            "dataset-run-3",
            "dataset-run-4",
            "dataset-run-5",
        ]);
        expect(fetchMock).toHaveBeenCalledTimes(callsAfterCompletion);
        expect(repeatedResume.articles).toEqual([]);
        expect(repeatedResume.runs).toEqual(secondResume.runs);
    });
    it("processes a repeated Run ID only once during resume", async () => {
        vi.stubEnv("APIFY_API_TOKEN", "test-token");
        const runReads = [];
        const datasetReads = [];
        const fetchMock = vi.fn(async (url) => {
            const parsed = new URL(url);
            if (parsed.pathname === "/v2/acts/lhotanova~google-news-scraper") {
                return Response.json({ data: { id: ACTOR_ID } });
            }
            if (parsed.pathname.includes("/actor-runs/")) {
                runReads.push(url);
                return Response.json({
                    data: {
                        id: "same-run",
                        actId: ACTOR_ID,
                        defaultDatasetId: "same-dataset",
                        status: "SUCCEEDED",
                    },
                });
            }
            datasetReads.push(url);
            return Response.json([{ title: "One article", url: "https://news.example.org/one" }]);
        });
        vi.stubGlobal("fetch", fetchMock);
        const result = await resumeNewsWithApify({
            resumeRuns: [
                { keyword: "RSUP H. Adam Malik", runId: "same-run" },
                { keyword: "RSUP H. Adam Malik", runId: "same-run" },
            ],
        });
        expect(result.runs).toHaveLength(1);
        expect(runReads).toHaveLength(1);
        expect(datasetReads).toHaveLength(1);
        expect(result.articles).toHaveLength(1);
    });
    it("reports repeated status polling failures as POLL_ERROR instead of RUNNING", async () => {
        vi.stubEnv("APIFY_API_TOKEN", "test-token");
        vi.useFakeTimers();
        let pollCount = 0;
        const fetchMock = vi.fn(async (url) => {
            const parsed = new URL(url);
            if (parsed.pathname.endsWith("/runs")) {
                return Response.json({ data: { id: "uncertain-run", status: "RUNNING" } });
            }
            pollCount += 1;
            return Response.json({ error: { message: "poll unavailable" } }, { status: 503 });
        });
        vi.stubGlobal("fetch", fetchMock);
        const pending = searchNewsWithApify({ keywords: ["status uncertain"] });
        await vi.runAllTimersAsync();
        const result = await pending;
        expect(pollCount).toBe(8);
        expect(result.runs[0]).toMatchObject({
            runId: "uncertain-run",
            status: "POLL_ERROR",
        });
        expect(result.runs[0].error).toContain("poll unavailable");
        expect(result.status).toBe("unknown");
        expect(result.articles).toEqual([]);
    });
    it("keeps an empty or invalid run status unknown and does not read its dataset", async () => {
        vi.stubEnv("APIFY_API_TOKEN", "test-token");
        vi.useFakeTimers();
        const fetchMock = vi.fn(async (url) => {
            const parsed = new URL(url);
            if (parsed.pathname.endsWith("/runs")) {
                return Response.json({
                    data: { id: "invalid-status-run", defaultDatasetId: "dataset-id", status: "RUNNING" },
                });
            }
            if (parsed.pathname.includes("/actor-runs/")) {
                return Response.json({
                    data: { id: "invalid-status-run", actId: ACTOR_ID, status: "MYSTERY" },
                });
            }
            return Response.json([]);
        });
        vi.stubGlobal("fetch", fetchMock);
        const pending = searchNewsWithApify({ keywords: ["invalid status"] });
        await vi.runAllTimersAsync();
        const result = await pending;
        expect(result.runs[0]).toMatchObject({
            runId: "invalid-status-run",
            status: "STATUS_UNKNOWN",
        });
        expect(result.runs[0].error).toContain("tidak dikenali");
        expect(result.status).toBe("unknown");
        expect(fetchMock.mock.calls.some(([url]) => String(url).includes("/datasets/"))).toBe(false);
    });
    it("does not read dataset items when a run is not confirmed SUCCEEDED", async () => {
        vi.stubEnv("APIFY_API_TOKEN", "test-token");
        const fetchMock = vi.fn(async (url) => {
            const parsed = new URL(url);
            if (parsed.pathname.endsWith("/runs")) {
                return Response.json({
                    data: { id: "failed-run", defaultDatasetId: "dataset-id", status: "FAILED" },
                });
            }
            return Response.json([]);
        });
        vi.stubGlobal("fetch", fetchMock);
        const result = await searchNewsWithApify({ keywords: ["failed actor"] });
        expect(result.runs[0].status).toBe("FAILED");
        expect(result.status).toBe("failed");
        expect(result.articles).toEqual([]);
        expect(fetchMock.mock.calls.some(([url]) => String(url).includes("/datasets/"))).toBe(false);
    });
    it("reports dataset read errors explicitly", async () => {
        vi.stubEnv("APIFY_API_TOKEN", "test-token");
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(Response.json({
            data: {
                id: "dataset-error-run",
                defaultDatasetId: "dataset-id",
                status: "SUCCEEDED",
            },
        }))
            .mockResolvedValueOnce(Response.json({ error: { message: "dataset unavailable" } }, { status: 503 }));
        vi.stubGlobal("fetch", fetchMock);
        const result = await searchNewsWithApify({ keywords: ["dataset error"] });
        expect(result.runs[0]).toMatchObject({
            runId: "dataset-error-run",
            status: "SUCCEEDED",
            datasetStatus: "failed",
        });
        expect(result.runs[0].error).toContain("dataset unavailable");
        expect(result.status).toBe("failed");
        expect(result.articles).toEqual([]);
    });
    it("retries a failed dataset read using the same succeeded Run ID", async () => {
        vi.stubEnv("APIFY_API_TOKEN", "test-token");
        let datasetReads = 0;
        const fetchMock = vi.fn(async (url, options) => {
            const parsed = new URL(url);
            if (parsed.pathname.endsWith("/runs") && options.method === "POST") {
                return Response.json({
                    data: {
                        id: "dataset-retry-run",
                        defaultDatasetId: "dataset-retry-id",
                        status: "SUCCEEDED",
                    },
                });
            }
            if (parsed.pathname === "/v2/acts/lhotanova~google-news-scraper") {
                return Response.json({ data: { id: ACTOR_ID } });
            }
            if (parsed.pathname.includes("/datasets/")) {
                expect(parsed.pathname).toContain("/datasets/dataset-retry-id/items");
                datasetReads += 1;
                if (datasetReads === 1) {
                    return Response.json({ error: { message: "temporarily unavailable" } }, { status: 503 });
                }
                return Response.json([
                    { title: "Recovered dataset article", url: "https://news.example.org/recovered" },
                ]);
            }
            throw new Error(`Unexpected Apify request: ${parsed.pathname}`);
        });
        vi.stubGlobal("fetch", fetchMock);
        const initial = await searchNewsWithApify({ keywords: ["dataset retry keyword"] });
        expect(initial.runs[0]).toMatchObject({
            runId: "dataset-retry-run",
            status: "SUCCEEDED",
            datasetStatus: "failed",
        });
        const resumed = await resumeNewsWithApify({ resumeRuns: initial.runs });
        expect(fetchMock.mock.calls.some(([, request]) => request?.method === "POST")).toBe(true);
        expect(fetchMock.mock.calls.filter(([, request]) => request?.method === "POST")).toHaveLength(1);
        expect(fetchMock.mock.calls.some(([url]) => new URL(url).pathname.includes("/actor-runs/"))).toBe(false);
        expect(datasetReads).toBe(2);
        expect(resumed.runs[0]).toMatchObject({
            runId: "dataset-retry-run",
            status: "SUCCEEDED",
            datasetStatus: "fetched",
        });
        expect(resumed.articles).toHaveLength(1);
    });
    it("keeps no more than two actor runs active for one request", async () => {
        vi.stubEnv("APIFY_API_TOKEN", "test-token");
        const activeRuns = new Set();
        let maxActiveRuns = 0;
        let runNumber = 0;
        const fetchMock = vi.fn(async (url) => {
            const parsed = new URL(url);
            if (parsed.pathname.endsWith("/runs")) {
                const runId = `run-${runNumber++}`;
                activeRuns.add(runId);
                maxActiveRuns = Math.max(maxActiveRuns, activeRuns.size);
                return Response.json({
                    data: {
                        id: runId,
                        defaultDatasetId: `dataset-${runId}`,
                        status: "RUNNING",
                    },
                });
            }
            if (parsed.pathname.includes("/actor-runs/")) {
                const runId = decodeURIComponent(parsed.pathname.split("/").pop());
                activeRuns.delete(runId);
                return Response.json({ data: { id: runId, actId: ACTOR_ID, status: "SUCCEEDED" } });
            }
            return Response.json([]);
        });
        vi.stubGlobal("fetch", fetchMock);
        const result = await searchNewsWithApify({
            keywords: ["keyword one", "keyword two", "keyword three", "keyword four", "keyword five"],
            maxPerQuery: 2,
        });
        expect(maxActiveRuns).toBeLessThanOrEqual(2);
        expect(result.runs).toHaveLength(5);
        expect(result.runs.every((run) => run.status === "SUCCEEDED")).toBe(true);
    });
    it("starts later keywords when a completed actor frees a slot", async () => {
        vi.stubEnv("APIFY_API_TOKEN", "test-token");
        vi.useFakeTimers();
        const startCalls = [];
        const fetchMock = vi.fn(async (url, options) => {
            const parsed = new URL(url);
            if (parsed.pathname.endsWith("/runs")) {
                const { query } = JSON.parse(options.body);
                startCalls.push(query);
                return Response.json({
                    data: {
                        id: `run-${query}`,
                        defaultDatasetId: `dataset-${query}`,
                        status: query === "still running" ? "RUNNING" : "SUCCEEDED",
                    },
                });
            }
            if (parsed.pathname.includes("/actor-runs/")) {
                const runId = decodeURIComponent(parsed.pathname.split("/").pop());
                return Response.json({
                    data: { id: runId, actId: ACTOR_ID, status: "RUNNING" },
                });
            }
            return Response.json([]);
        });
        vi.stubGlobal("fetch", fetchMock);
        const pending = searchNewsWithApify({
            keywords: ["still running", "already done", "not started"],
        });
        await vi.runAllTimersAsync();
        const result = await pending;
        expect(startCalls).toEqual(["still running", "already done", "not started"]);
        expect(result.status).toBe("running");
        expect(result.runs.map((run) => run.status)).toEqual(["RUNNING", "SUCCEEDED", "SUCCEEDED"]);
    });
    it("rejects ambiguous publication date strings from dataset items", async () => {
        vi.stubEnv("APIFY_API_TOKEN", "test-token");
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(Response.json({
            data: {
                id: "run-id",
                defaultDatasetId: "dataset-id",
                status: "SUCCEEDED",
            },
        }))
            .mockResolvedValueOnce(Response.json([
            {
                title: "Test news article",
                url: "https://news.example.org/article",
                publishedAt: "December 12, 2026",
            },
        ]));
        vi.stubGlobal("fetch", fetchMock);
        const result = await searchNewsWithApify({ keywords: ["RS Adam Malik"] });
        expect(result.articles[0].publishedAt).toBeNull();
    });
    it("bounds run creation when the Apify API does not respond", async () => {
        vi.stubEnv("APIFY_API_TOKEN", "test-token");
        vi.useFakeTimers();
        const fetchMock = vi.fn((_url, { signal }) => new Promise((_, reject) => {
            signal.addEventListener("abort", () => reject(new Error("request timed out")));
        }));
        vi.stubGlobal("fetch", fetchMock);
        const pending = searchNewsWithApify({ keywords: ["slow keyword"] });
        await vi.advanceTimersByTimeAsync(5000);
        const result = await pending;
        expect(result.runs[0].status).toBe("STATUS_UNKNOWN");
        expect(result.runs[0].error).toContain("timed out");
    });
    it("limits the size of Apify responses", async () => {
        vi.stubEnv("APIFY_API_TOKEN", "test-token");
        const fetchMock = vi
            .fn()
            .mockResolvedValue(new Response("{}", { headers: { "content-length": String(1024 * 1024 + 1) } }));
        vi.stubGlobal("fetch", fetchMock);
        const result = await searchNewsWithApify({ keywords: ["oversized response"] });
        expect(result.runs[0].status).toBe("STATUS_UNKNOWN");
        expect(result.runs[0].error).toContain("melebihi batas ukuran");
    });
});
