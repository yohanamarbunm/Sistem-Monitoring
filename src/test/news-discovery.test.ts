import { describe, expect, it } from "vitest";
import {
  assessInstitutionalRelevance,
  deduplicateDiscoveredArticles,
  isPublicArticleUrl,
  isRelevantNews,
  normalizeArticleUrl,
  normalizePublicationDate,
  parseGdeltArticles,
} from "@/lib/news-discovery";
import { validatePublicUrl } from "@/lib/server-url-safety.server";
import { buildQuery } from "@/lib/operations/discoverNews.server";

describe("news discovery utilities", () => {
  it("normalizes case, fragments, and known tracking parameters without merging distinct URLs", () => {
    expect(normalizeArticleUrl("https://WWW.Example.com/article/?utm_source=feed&id=7#top")).toBe(
      "https://www.example.com/article?id=7",
    );
    expect(normalizeArticleUrl("https://example.com/article?id=7")).not.toBe(
      normalizeArticleUrl("https://example.com/article?id=8"),
    );
    expect(normalizeArticleUrl("https://www.example.com/article")).not.toBe(
      normalizeArticleUrl("https://example.com/article"),
    );
    expect(normalizeArticleUrl("https://example.com/article/")).toBe(
      normalizeArticleUrl("https://example.com/article"),
    );
    expect(normalizeArticleUrl("https://example.com/")).toBe("https://example.com/");
    expect(normalizeArticleUrl("https://example.com/article?source=one")).not.toBe(
      normalizeArticleUrl("https://example.com/article?source=two"),
    );
  });

  it("parses GDELT article links without treating the seen time as publication time", () => {
    const articles = parseGdeltArticles(
      {
        articles: [
          {
            title: "Layanan kesehatan Sumatera Utara",
            url: "https://news.example.id/health",
            domain: "news.example.id",
            sourceCommonName: "Example News",
            seendate: "20261211T083000Z",
          },
        ],
      },
      ["kesehatan"],
    );

    expect(articles).toHaveLength(1);
    expect(articles[0]).toMatchObject({
      mediaName: "Example News",
      publishedAt: null,
      discoveredAt: "2026-12-11T08:30:00.000Z",
      provider: "GDELT",
    });
  });

  it("accepts only unambiguous ISO publication dates", () => {
    expect(normalizePublicationDate("2026-12-12")).toBe("2026-12-12T00:00:00.000Z");
    expect(normalizePublicationDate("2026-12-12T10:15:30+07:00")).toBe("2026-12-12T03:15:30.000Z");
    expect(normalizePublicationDate("2026-02-31")).toBeNull();
    expect(normalizePublicationDate("12/12/2026")).toBeNull();
    expect(normalizePublicationDate("December 12, 2026")).toBeNull();
    expect(normalizePublicationDate("2026-12-12T10:15:30")).toBeNull();
    expect(normalizePublicationDate("2026-12-12T10:15:30+15:00")).toBeNull();
  });

  it("deduplicates equivalent URLs while retaining provider and keyword metadata", () => {
    const result = deduplicateDiscoveredArticles([
      {
        url: "https://www.example.id/news?utm_medium=rss",
        provider: "Apify Google News",
        keywords: ["RS Adam Malik"],
      },
      { url: "https://www.example.id/news", provider: "GDELT", keywords: ["layanan kesehatan"] },
    ]);

    expect(result).toHaveLength(1);
    expect(result[0].providers).toEqual(["Apify Google News", "GDELT"]);
    expect(result[0].keywords).toEqual(["RS Adam Malik", "layanan kesehatan"]);
  });

  it("preserves hospital, regional, and national relevance behavior", () => {
    expect(
      isRelevantNews({ title: "RSUP H. Adam Malik membuka layanan baru" }, [], "hospital"),
    ).toBe(true);
    expect(
      isRelevantNews(
        { title: "Dokter spesialis jantung RSUP di Medan melayani pasien rujukan" },
        ["dokter spesialis jantung"],
        "sumut",
      ),
    ).toBe(true);
    expect(
      isRelevantNews(
        { title: "Direktur rumah sakit memperluas layanan kanker nasional" },
        ["layanan kanker"],
        "national",
      ),
    ).toBe(true);
    expect(isRelevantNews({ title: "Adam Malik menang pemilu" }, ["Adam Malik"], "national")).toBe(
      false,
    );
    expect(
      isRelevantNews({ title: "BPJS Medan memperluas pelayanan kesehatan" }, ["BPJS"], "sumut"),
    ).toBe(false);
    expect(
      isRelevantNews(
        { title: "RSUP H. Adam Malik mengkritik kebijakan pelayanan" },
        [],
        "national",
      ),
    ).toBe(true);
  });

  it("assesses institutional relevance specifically for RSUP H. Adam Malik", () => {
    // Specific RSUP H. Adam Malik references → relevant
    expect(assessInstitutionalRelevance("RSUP H. Adam Malik membuka layanan baru")).toMatchObject({
      level: "relevant",
    });
    expect(assessInstitutionalRelevance("RS Adam Malik raih penghargaan nasional")).toMatchObject({
      level: "relevant",
    });
    expect(
      assessInstitutionalRelevance("Rumah Sakit Umum Pusat H. Adam Malik tingkatkan kinerja"),
    ).toMatchObject({ level: "relevant" });
    expect(assessInstitutionalRelevance("RSUP Adam Malik Medan pelayanan prima")).toMatchObject({
      level: "relevant",
    });
    expect(assessInstitutionalRelevance("adam malik hospital jakarta")).toMatchObject({
      level: "relevant",
    });

    // "Adam Malik" alone without hospital context → uncertain
    expect(assessInstitutionalRelevance("Adam Malik menang pemilu")).toMatchObject({
      level: "uncertain",
    });
    expect(assessInstitutionalRelevance("Prof. Adam Malik memberikan pidato")).toMatchObject({
      level: "uncertain",
    });

    // Other hospitals → not_relevant
    expect(assessInstitutionalRelevance("RS Cipto Mangunkusumo raih penghargaan")).toMatchObject({
      level: "not_relevant",
    });
    expect(assessInstitutionalRelevance("RS Harapan Kita gelar seminar kesehatan")).toMatchObject({
      level: "not_relevant",
    });
    expect(assessInstitutionalRelevance("Puskesmas setempat raih akreditasi")).toMatchObject({
      level: "not_relevant",
    });
    expect(assessInstitutionalRelevance("Klinik swasta modern buka cabang baru")).toMatchObject({
      level: "not_relevant",
    });

    // Generic health news without hospital name → not_relevant
    expect(assessInstitutionalRelevance("Pemerintah luncurkan program sehat")).toMatchObject({
      level: "not_relevant",
    });
    expect(
      assessInstitutionalRelevance("Penyakit menular meluas di beberapa daerah"),
    ).toMatchObject({ level: "not_relevant" });
    expect(assessInstitutionalRelevance("Dokter dan pasien di sebuah fasilitas")).toMatchObject({
      level: "not_relevant",
    });

    // Evidence and reason are populated
    const result = assessInstitutionalRelevance("RSUP H. Adam Malik baru");
    expect(result.evidence).toContain("rsup h adam malik");
    expect(result.reason).toContain("Referensi spesifik");

    const uncertain = assessInstitutionalRelevance("Adam Malik menang");
    expect(uncertain.evidence).toContain("adam malik");
    expect(uncertain.reason).toContain("perlu verifikasi");
  });

  it("preserves the query behavior for all supported search scopes", () => {
    expect(buildQuery(["Adam Malik"], "hospital")).toContain("RSUP H. Adam Malik");
    expect(buildQuery(["Adam Malik"], "sumut")).toContain("Sumatera Utara");
    expect(buildQuery(["Adam Malik"], "national")).toContain("pelayanan kesehatan");
  });

  it("accepts public HTTP(S) sites but rejects private or non-web targets", () => {
    expect(isPublicArticleUrl("https://news.example.id/article")).toBe(true);
    expect(isPublicArticleUrl("https://8.8.8.8/article")).toBe(true);
    expect(isPublicArticleUrl("http://8.8.8.8/article")).toBe(true);
    expect(isPublicArticleUrl("http://127.0.0.1/admin")).toBe(false);
    expect(isPublicArticleUrl("http://0.0.0.0/admin")).toBe(false);
    expect(isPublicArticleUrl("http://192.168.1.20/article")).toBe(false);
    expect(isPublicArticleUrl("http://100.64.0.1/article")).toBe(false);
    expect(isPublicArticleUrl("http://198.19.0.1/article")).toBe(false);
    expect(isPublicArticleUrl("http://192.0.0.8/article")).toBe(false);
    expect(isPublicArticleUrl("http://192.0.2.1/article")).toBe(false);
    expect(isPublicArticleUrl("http://192.88.99.1/article")).toBe(false);
    expect(isPublicArticleUrl("http://198.51.100.1/article")).toBe(false);
    expect(isPublicArticleUrl("http://203.0.113.1/article")).toBe(false);
    expect(isPublicArticleUrl("http://240.0.0.1/article")).toBe(false);
    expect(isPublicArticleUrl("http://255.255.255.255/article")).toBe(false);
    expect(isPublicArticleUrl("http://192.31.196.1/article")).toBe(false);
    expect(isPublicArticleUrl("http://192.52.193.1/article")).toBe(false);
    expect(isPublicArticleUrl("http://192.175.48.1/article")).toBe(false);
    expect(isPublicArticleUrl("http://0177.1/admin")).toBe(false);
    expect(isPublicArticleUrl("http://0x7f000001/admin")).toBe(false);
    expect(isPublicArticleUrl("http://2130706433/admin")).toBe(false);
    expect(isPublicArticleUrl("http://[::1]/admin")).toBe(false);
    expect(isPublicArticleUrl("http://[::]/admin")).toBe(false);
    expect(isPublicArticleUrl("http://[fc00::1]/admin")).toBe(false);
    expect(isPublicArticleUrl("http://[fe80::1]/admin")).toBe(false);
    expect(isPublicArticleUrl("http://[fec0::1]/admin")).toBe(false);
    expect(isPublicArticleUrl("http://[2001:4860:4860::8888]/article")).toBe(true);
    expect(isPublicArticleUrl("http://[::ffff:8.8.8.8]/article")).toBe(true);
    expect(isPublicArticleUrl("http://[::ffff:7f00:1]/admin")).toBe(false);
    expect(isPublicArticleUrl("http://[::ffff:192.168.1.1]/admin")).toBe(false);
    expect(isPublicArticleUrl("http://[::ffff:8.8.8.8]/article")).toBe(true);
    expect(isPublicArticleUrl("http://[ff02::1]/admin")).toBe(false);
    expect(isPublicArticleUrl("http://[2001:db8::1]/admin")).toBe(false);
    expect(isPublicArticleUrl("http://localhost./admin")).toBe(false);
    expect(isPublicArticleUrl("http://localhost.localdomain/admin")).toBe(false);
    expect(isPublicArticleUrl("http://service.corp/admin")).toBe(false);
    expect(isPublicArticleUrl("http://service.internal./admin")).toBe(false);
    expect(isPublicArticleUrl("http://service.example.arpa/admin")).toBe(false);
    expect(isPublicArticleUrl("http://user:pass@news.example.id/article")).toBe(false);
    expect(isPublicArticleUrl("file:///C:/Windows/win.ini")).toBe(false);
  });

  it("rejects private URLs before server-side DNS resolution", async () => {
    await expect(validatePublicUrl("http://127.0.0.1/admin")).rejects.toThrow();
    await expect(validatePublicUrl("http://[::1]/admin")).rejects.toThrow();
  });
});
