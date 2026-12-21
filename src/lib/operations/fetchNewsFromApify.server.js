import discoverNews from "./discoverNews.server";

export { resumeNewsWithApify, searchNewsWithApify } from "./apifyNewsProvider.server.js";

export default async function fetchNewsFromApify(req, base44) {
  return discoverNews(req, base44, { providerSelection: "apify" });
}
