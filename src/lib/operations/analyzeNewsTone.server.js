import { classifyNewsTone } from "../local-tone-classifier.server";

import { articleNeedsToneAnalysis, toneInputSignature } from "../tone-analysis";

const MAX_BATCH_SIZE = 10;
const ANALYSIS_FIELDS =
  "id,tone,confidence_score,analisis_isi,topik,ai_raw_result,tone_reviewed,tone_final";

function isReviewed(article) {
  return article?.tone_reviewed === true || Boolean(String(article?.tone_final || "").trim());
}

function existingTone(article) {
  return String(article?.tone || "").trim();
}

function isAlreadyAttemptedUnclassified(article) {
  const ai = article?.ai_raw_result;
  return Boolean(
    ai &&
    typeof ai === "object" &&
    !Array.isArray(ai) &&
    ai.status === "unclassified" &&
    ai.classificationAttempted === true,
  );
}

function mergeAnalysisMetadata(previous, next) {
  const prior =
    previous && typeof previous === "object" && !Array.isArray(previous) ? previous : {};
  return { ...prior, ...next };
}

function responseForCurrentArticle(article, status, reason = "") {
  return {
    id: article?.id,
    status,
    reason,
    tone: article?.tone || null,
    confidence_score: article?.confidence_score ?? null,
    analisis_isi: article?.analisis_isi || "",
    topik: Array.isArray(article?.topik) ? article.topik : [],
    ai_raw_result: article?.ai_raw_result || null,
    tone_reviewed: article?.tone_reviewed === true,
    tone_final: article?.tone_final || null,
  };
}

async function updateOnlyUnclassified(base44, id, fields) {
  return base44.supabase
    .from("news_articles")
    .update(fields)
    .eq("id", id)
    .or('tone.is.null,tone.eq.""')
    .or("tone_reviewed.is.null,tone_reviewed.eq.false")
    .or('tone_final.is.null,tone_final.eq.""')
    .select(ANALYSIS_FIELDS)
    .maybeSingle();
}

async function classifyOne(base44, id, force = false) {
  let article;
  try {
    article = await base44.entities.NewsArticle.get(id);
  } catch {
    return responseForCurrentArticle({ id }, "failed", "Artikel tidak dapat dibaca dari database.");
  }

  if (isReviewed(article)) {
    return responseForCurrentArticle(
      article,
      "skipped_reviewed",
      "Artikel sudah direview manusia dan tidak diubah.",
    );
  }
  if (existingTone(article)) {
    return responseForCurrentArticle(
      article,
      "skipped_existing",
      "Artikel sudah memiliki tone dan tidak diproses ulang.",
    );
  }
  if (!force && !articleNeedsToneAnalysis(article)) {
    return responseForCurrentArticle(
      article,
      "skipped_unclassified",
      "Artikel sudah dicoba sebelumnya tetapi hasilnya unclassified; tidak diproses ulang otomatis.",
    );
  }

  const classification = classifyNewsTone({
    isi: article.isi,
    judul: article.judul,
    ringkasan: article.ringkasan || article.summary || article.deskripsi || "",
    topik: article.topik,
  });
  const aiRawResult = mergeAnalysisMetadata(article.ai_raw_result, {
    ...classification.ai_raw_result,
    tone: classification.tone,
    confidence: classification.confidence_score,
    status: classification.status,
    reason: classification.reason,
    classificationAttempted: true,
    attemptedAt: new Date().toISOString(),
    input_signature: toneInputSignature(article),
  });
  const fields = classification.tone
    ? {
        tone: classification.tone,
        confidence_score: classification.confidence_score,
        analisis_isi: article.analisis_isi || classification.analisis_isi,
        topik:
          Array.isArray(article.topik) && article.topik.length
            ? article.topik
            : classification.topik,
        ai_raw_result: aiRawResult,
      }
    : {
        ai_raw_result: {
          ...aiRawResult,
          classificationAttempted: true,
          attemptedAt: new Date().toISOString(),
        },
      };

  try {
    const { data, error } = await updateOnlyUnclassified(base44, id, fields);
    if (error) throw error;
    if (data) return responseForCurrentArticle(data, classification.status, classification.reason);

    const currentArticle = await base44.entities.NewsArticle.get(id);
    if (isReviewed(currentArticle)) {
      return responseForCurrentArticle(
        currentArticle,
        "skipped_reviewed",
        "Artikel telah direview selama proses; hasilnya tidak ditimpa.",
      );
    }
    if (existingTone(currentArticle)) {
      return responseForCurrentArticle(
        currentArticle,
        "skipped_existing",
        "Artikel telah memiliki tone selama proses; hasilnya tidak ditimpa.",
      );
    }
    return responseForCurrentArticle(
      currentArticle,
      "save_failed",
      "Klasifikasi tidak tersimpan; pembaruan kondisional tidak mengembalikan artikel.",
    );
  } catch (error) {
    return responseForCurrentArticle(
      article,
      "save_failed",
      `Klasifikasi gagal disimpan: ${String(error?.message || "").slice(0, 180)}`,
    );
  }
}

export default async function analyzeNewsTone(req, base44) {
  const user = await base44.auth.me();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const requestedIds = body?.article_ids;
  if (
    !Array.isArray(requestedIds) ||
    requestedIds.length === 0 ||
    requestedIds.length > MAX_BATCH_SIZE ||
    requestedIds.some((id) => typeof id !== "string" || !id.trim())
  ) {
    return Response.json(
      { error: `article_ids harus berisi 1 sampai ${MAX_BATCH_SIZE} ID artikel.` },
      { status: 400 },
    );
  }

  const ids = [...new Set(requestedIds.map((id) => id.trim()))];
  const results = [];
  for (const id of ids) {
    results.push(await classifyOne(base44, id, body.force === true));
  }
  return Response.json({ results });
}
