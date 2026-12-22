import { describe, it, expect } from "vitest";
import { classifyNewsTone } from "@/lib/local-tone-classifier.server";
import { articleNeedsToneAnalysis, articleNeedsReview, toneInputSignature, summarizeToneBatch } from "@/lib/tone-analysis";

describe("tone contextual regression", () => {
  it.each([
    ["Dokter RS Adam Malik berhasil menyelamatkan pasien melalui keberhasilan operasi. Pelayanan diberikan oleh tim medis selama perawatan.", "Positive"],
    ["RS Adam Malik menerima penghargaan nasional atas peningkatan kualitas pelayanan yang dirasakan masyarakat di wilayah Sumatera Utara.", "Positive"],
    ["Keluarga pasien RS Adam Malik mengeluhkan pelayanan lambat dan antrean panjang di instalasi farmasi pada hari Senin.", "Negative"],
    ["RS Adam Malik menerima kunjungan pejabat untuk membahas agenda kegiatan rumah sakit dan jadwal layanan masyarakat.", "Neutral"],
    ["RS Adam Malik memberikan edukasi kesehatan kepada warga mengenai pola makan dan prosedur pemeriksaan rutin pada hari Senin.", "Neutral"],
    ["Korban kecelakaan dibawa ke RS Adam Malik. Polisi menyelidiki kejadian kriminal di jalan raya dan korban menjalani perawatan intensif.", "Neutral"],
    ["RS Adam Malik menjadi lokasi pertemuan. Pasien di RS Bunda mengeluhkan pelayanan buruk dan kelalaian medis.", "Neutral"],
  ])("classifies institutional evidence responsibly: %s", (isi, expected) => {
    expect(classifyNewsTone({ judul: "Informasi kesehatan", isi }).tone).toBe(expected);
  });
  it("does not treat Jalan Adam Malik as the hospital", () => {
    expect(classifyNewsTone({ judul: "Jalan Adam Malik", isi: "Jalan Adam Malik mengalami kerusakan parah. Warga mengeluhkan jalan buruk dan meminta perbaikan fasilitas jalan raya." }).tone).toBeNull();
  });
  it("retains attribution for alleged negligence", () => {
    const result = classifyNewsTone({ judul: "Dugaan kelalaian RS Adam Malik", isi: "Keluarga pasien melaporkan dugaan kelalaian di RS Adam Malik. Kasus masih dalam penyelidikan dan belum ada kesimpulan otoritas." });
    expect(result.tone).toBe("Negative");
    expect(result.needs_review).toBe(true);
    expect(result.ai_raw_result.has_unconfirmed_allegation).toBe(true);
  });
  it("reports insufficient empty content without inventing neutral", () => {
    expect(classifyNewsTone({ judul: "Kemenkes buka pendidikan spesialisasi anestesiologi di RS Adam Malik", isi: "" })).toMatchObject({ status: "no_content", tone: null });
  });
  it("never queues human reviews or already classified articles", () => {
    expect(articleNeedsToneAnalysis({ tone: "Positive" })).toBe(false);
    expect(articleNeedsToneAnalysis({ tone_reviewed: true, tone_final: "Neutral" })).toBe(false);
    expect(articleNeedsReview({ tone: "Positive", confidence_score: 42 })).toBe(true);
    expect(articleNeedsReview({ tone: "Positive", confidence_score: 42, tone_final: "Neutral" })).toBe(false);
  });
  it("stops repeated no-content attempts and requeues changed input", () => {
    const article = { judul: "RS Adam Malik", isi: "" };
    const ai_raw_result = { status: "no_content", classificationAttempted: true, input_signature: toneInputSignature(article) };
    expect(articleNeedsToneAnalysis({ ...article, ai_raw_result })).toBe(false);
    expect(articleNeedsToneAnalysis({ ...article, isi: "Isi baru tersedia", ai_raw_result })).toBe(true);
  });
  it("counts missing results as failures and preserves all statuses", () => {
    const summary = summarizeToneBatch([{ id: "one", status: "no_content" }, { id: "two", status: "skipped_unclassified" }], ["one", "two", "missing"]);
    expect(summary.no_content).toBe(1);
    expect(summary.skipped).toBe(1);
    expect(summary.failed).toBe(1);
  });
});
