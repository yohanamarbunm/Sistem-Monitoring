export const TABLES = {
  AppSettings: "app_settings",
  AuditLog: "audit_logs",
  Keyword: "keywords",
  KeywordTemplate: "keyword_templates",
  MediaSource: "media_sources",
  MonitoringReport: "monitoring_reports",
  NewsArticle: "news_articles",
  ReportExport: "report_exports",
  SocialContent: "social_contents",
  SyncLog: "sync_logs",
};
export function createEntities(client) {
  const checked = async (q) => {
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    return data;
  };
  return Object.fromEntries(
    Object.entries(TABLES).map(([name, table]) => [
      name,
      {
        list: (sort = "-created_date", limit = 500) =>
          checked(
            client
              .from(table)
              .select("*")
              .order(sort.replace(/^-/, "") || "created_date", { ascending: !sort.startsWith("-") })
              .limit(Math.min(Math.max(limit, 1), 1000)),
          ),
        listAll: async (sort = "-created_date", pageSize = 1000) => {
          const normalizedPageSize = Number.isInteger(pageSize) && pageSize > 0 ? pageSize : 1000;
          const column = sort.replace(/^-/, "") || "created_date";
          const ascending = !sort.startsWith("-");
          const fetchPage = async (offset) => {
            const { data, error } = await client
              .from(table)
              .select("*")
              .order(column, { ascending })
              .order("id", { ascending: true })
              .range(offset, offset + normalizedPageSize - 1);
            if (error) throw new Error(error.message);
            return data || [];
          };
          let all = [];
          let offset = 0;
          let page;
          do {
            page = await fetchPage(offset);
            all = all.concat(page);
            offset += normalizedPageSize;
          } while (page.length === normalizedPageSize);
          return all;
        },
        get: (id) => checked(client.from(table).select("*").eq("id", id).single()),
        create: (data) => checked(client.from(table).insert(data).select().single()),
        bulkCreate: (data) => checked(client.from(table).insert(data).select()),
        update: (id, data) =>
          checked(
            client
              .from(table)
              .update({ ...data, updated_date: new Date().toISOString() })
              .eq("id", id)
              .select()
              .single(),
          ),
        delete: (id) => checked(client.from(table).delete().eq("id", id)),
        filter: (filters, sort = "-created_date", limit = 500) =>
          checked(
            client
              .from(table)
              .select("*")
              .match(filters)
              .order(sort.replace(/^-/, ""), { ascending: !sort.startsWith("-") })
              .limit(Math.min(limit, 1000)),
          ),
      },
    ]),
  );
}
