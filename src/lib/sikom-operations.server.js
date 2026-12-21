import { createEntities } from "./entities";
import fetchNews from "./operations/fetchNewsFromApify.server";
import crawlArticle from "./operations/crawlArticleContentFromApify.server";
import discoverNews from "./operations/discoverNews.server";
import analyzeTone from "./operations/analyzeNewsTone.server";
export async function runOperation(name, body, context) {
  const handlers = {
    fetchNewsFromApify: fetchNews,
    crawlArticleContentFromApify: crawlArticle,
    discoverNews,
    analyzeNewsTone: analyzeTone,
  };
  const handler = handlers[name];
  if (!handler) throw new Error("Unknown operation");
  const base44 = {
    entities: createEntities(context.supabase),
    auth: { me: async () => ({ id: context.userId }) },
    supabase: context.supabase,
    userId: context.userId,
  };
  const response = await handler(
    new Request("https://sikom.internal/operation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
    base44,
  );
  return response.json();
}
