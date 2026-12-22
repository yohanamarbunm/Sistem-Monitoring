import { effectiveTone } from "./sikom";

export function toneInputSignature(article = {}) {
  const text = [article.judul, article.isi, article.ringkasan || article.summary || article.deskripsi].join("\n");
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return (hash >>> 0).toString(16);
}
export function hasClassifiedTone(article) {
  return ["Positive", "Negative", "Neutral"].includes(effectiveTone(article));
}
export function articleNeedsReview(article) {
  if (article?.tone_reviewed || article?.tone_final) return false;
  return hasClassifiedTone(article) && Boolean(article.ai_raw_result?.needs_review || article.tone_analysis_status === "needs_review" || (article.confidence_score != null && article.confidence_score < 60));
}
export function articleNeedsToneAnalysis(article) {
  if (hasClassifiedTone(article) || article?.tone_reviewed || article?.tone_final) return false;
  const ai = article?.ai_raw_result;
  if (ai?.classificationAttempted && ["unclassified", "no_content"].includes(ai.status)) {
    return Boolean(ai.input_signature && ai.input_signature !== toneInputSignature(article));
  }
  return true;
}
export function toneAnalysisStatus(article) {
  if (articleNeedsReview(article)) return "needs_review";
  if (hasClassifiedTone(article)) return effectiveTone(article);
  return article?.tone_analysis_status || article?.ai_raw_result?.status || "never_analyzed";
}
export function toneStatusLabel(article) {
  const status = toneAnalysisStatus(article);
  return ({ never_analyzed: "Belum pernah dianalisis", no_content: "Konten tidak tersedia", unclassified: "Unclassified", needs_review: "Needs review", failed: "Gagal diproses", save_failed: "Gagal diproses" })[status] || status;
}
export function summarizeToneBatch(results, ids = []) {
  const byId = new Map(results.map((result) => [result.id, result]));
  const complete = ids.length ? ids.map((id) => byId.get(id) || { id, status: "failed", reason: "Server tidak mengembalikan hasil artikel ini." }) : results;
  const count = (predicate) => complete.filter(predicate).length;
  return { results: complete, classified: count((r) => ["classified", "needs_review"].includes(r.status)), Positive: count((r) => ["classified", "needs_review"].includes(r.status) && r.tone === "Positive"), Negative: count((r) => ["classified", "needs_review"].includes(r.status) && r.tone === "Negative"), Neutral: count((r) => ["classified", "needs_review"].includes(r.status) && r.tone === "Neutral"), needs_review: count((r) => r.status === "needs_review"), unclassified: count((r) => r.status === "unclassified"), no_content: count((r) => r.status === "no_content"), failed: count((r) => ["failed", "save_failed"].includes(r.status)), skipped: count((r) => r.status?.startsWith("skipped_")) };
}
