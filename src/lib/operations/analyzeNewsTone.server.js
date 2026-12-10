
// Analisis tone AI untuk artikel berita.
// Input: { articles: [{ id, judul, isi, media_name }] } (maks 10)
// Output: { results: [{ id, tone, confidence_score, analisis_isi, topik }] }
export default async function(req, base44) {
  try {
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const articles = Array.isArray(body.articles) ? body.articles.slice(0, 10) : [];
    if (articles.length === 0) {
      return Response.json({ results: [] });
    }

    const items = articles.map((a, i) => ({
      index: i,
      judul: (a.judul || "").slice(0, 300),
      isi: (a.isi || "").slice(0, 1500),
      media: a.media_name || ""
    }));

    const prompt = `Anda adalah asisten analisis pemberitaan media untuk rumah sakit (RSUP H. Adam Malik Medan).
Tugas: untuk SETIAP artikel pada daftar di bawah, tentukan:
1. tone: salah satu dari "Positive", "Neutral", "Negative".
   - Positive: pemberitaan yang memberikan citra/persepsi/informasi positif terhadap rumah sakit.
   - Neutral: pemberitaan informatif/faktual tanpa kecenderungan positif maupun negatif.
   - Negative: kritik, masalah, keluhan, kontroversi, dugaan pelanggaran, pelayanan buruk, atau berpotensi citra negatif.
2. confidence_score: angka 0-100 (keyakinan model terhadap tone).
3. analisis_isi: ringkasan BAHASA INDONESIA, MAKSIMAL 70 KATA, menjelaskan inti berita secara objektif. Jangan menambah fakta yang tidak ada, tidak membuat opini baru, tidak mengubah fakta. Jika isi tidak dapat diakses/kosong, isi dengan: "Ringkasan tidak tersedia karena isi artikel tidak dapat diakses."
4. topik: array berisi 1-3 kata kunci topik utama (string pendek).

Daftar artikel (JSON):
${JSON.stringify(items)}

Kembalikan JSON dengan skema: { "results": [ { "index", "tone", "confidence_score", "analisis_isi", "topik": [] } ] }
Pastikan urutan results sama dengan urutan input (gunakan index).`;

    const schema = {
      type: "object",
      properties: {
        results: {
          type: "array",
          items: {
            type: "object",
            properties: {
              index: { type: "number" },
              tone: { type: "string", enum: ["Positive", "Neutral", "Negative"] },
              confidence_score: { type: "number" },
              analisis_isi: { type: "string" },
              topik: { type: "array", items: { type: "string" } }
            },
            required: ["index", "tone", "confidence_score", "analisis_isi", "topik"]
          }
        }
      },
      required: ["results"]
    };

    const llmRes = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt,
      response_json_schema: schema
    });

    const results = (llmRes && llmRes.results) ? llmRes.results.map((r) => ({
      id: articles[r.index] ? articles[r.index].id : undefined,
      tone: r.tone,
      confidence_score: Math.round(Number(r.confidence_score) || 0),
      analisis_isi: (r.analisis_isi || "").slice(0, 600),
      topik: Array.isArray(r.topik) ? r.topik.slice(0, 3) : []
    })).filter(r => r.id) : [];

    return Response.json({ results });
  } catch (error) {
    return Response.json({ error: error.message, results: [] }, { status: 500 });
  }
}