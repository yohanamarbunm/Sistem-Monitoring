<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## SISHUM migration architecture
- Keep imported screens under `src/features/sikom` and route them through TanStack file routes; the navigation adapter preserves source query-tab links without introducing another router.
- Keep the source-compatible entity facade backed exclusively by Cloud tables and RLS; source SDK credentials and platform bootstrap code must never return.
- Keep roles in `user_roles` and require server-side administrator checks for invitations and account changes; hiding a navigation item is not authorization.
- Preserve Apify operation contracts in server-only modules and run tone analysis exclusively through local contextual rules; the source platform runtime cannot run after migration.
- Keep migration capabilities and outstanding data, identity, credential, and cutover checks in the migration ledger; missing exports never imply the production database is empty.
- Validate active profiles on every sign-in completion and sanitize both query and stored return destinations; this prevents inactive-account and authentication-page redirect loops without replacing server authorization.

- Keep dynamically mocked integration suites in JavaScript/JSX and typed rule tests in TypeScript; this preserves runtime assertions without misleading inferred fixture types.
