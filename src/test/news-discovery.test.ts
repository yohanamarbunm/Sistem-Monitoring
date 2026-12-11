import { describe, expect, it } from "vitest";
import {
  deduplicateDiscoveredArticles,
  isPublicArticleUrl,
  isRelevantNews,
  normalizeArticleUrl,
  parseGdeltArticles,
} from "@/lib/news-discovery";

describe("news discovery utilities", () => {
  it("normalizes canonical article URLs and removes tracking parameters", () => {
    expect(normalizeArticleUrl("https://WWW.Example.com/article/?utm_source=feed&id=7#top"))
      .toBe("https://example.com/article?id=7");
  });

  it("parses GDELT article links without treating the seen time as publication time", () => {
    const articles = parseGdeltArticles({
      articles: [{
        title: "Layanan kesehatan Sumatera Utara",
        url: "https://news.example.id/health",
        domain: "news.example.id",
        sourceCommonName: "Example News",
        seendate: "20261211T083000Z",
      }],
    }, ["kesehatan"]);

    expect(articles).toHaveLength(1);
    expect(articles[0]).toMatchObject({
      mediaName: "Example News",
      publishedAt: null,
      discoveredAt: "2026-12-11T08:30:00.000Z",
      provider: "GDELT",
    });
  });

  it("deduplicates equivalent URLs while retaining provider and keyword metadata", () => {
    const result = deduplicateDiscoveredArticles([
      { url: "https://www.example.id/news?utm_medium=rss", provider: "Apify Google News", keywords: ["RS Adam Malik"] },
      { url: "https://example.id/news", provider: "GDELT", keywords: ["layanan kesehatan"] },
    ]);

    expect(result).toHaveLength(1);
    expect(result[0].providers).toEqual(["Apify Google News", "GDELT"]);
    expect(result[0].keywords).toEqual(["RS Adam Malik", "layanan kesehatan"]);
  });

  it("filters by hospital, regional, and health relevance", () => {
    expect(isRelevantNews(
      { title: "RSUP H. Adam Malik membuka layanan baru" },
      ["pelayanan"],
      "hospital",
    )).toBe(true);
    expect(isRelevantNews(
      { title: "BPJS Medan memperluas pelayanan kesehatan" },
      ["BPJS"],
      "sumut",
    )).toBe(true);
    expect(isRelevantNews(
      { title: "Berita sepak bola Medan" },
      ["Medan"],
      "national",
    )).toBe(false);
  });

  it("accepts public HTTP(S) sites but rejects private or non-web targets", () => {
    expect(isPublicArticleUrl("https://news.example.id/article")).toBe(true);
    expect(isPublicArticleUrl("http://127.0.0.1/admin")).toBe(false);
    expect(isPublicArticleUrl("http://192.168.1.20/article")).toBe(false);
    expect(isPublicArticleUrl("file:///C:/Windows/win.ini")).toBe(false);
  });
});
