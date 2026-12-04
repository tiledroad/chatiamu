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
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.

<!-- LOVABLE:END -->

## Linting

The `lint` script runs ESLint, then Oxlint with the strict rule set in
`tools/oxlint/strict.ts`, which `oxlint.config.ts` loads. Run it after
changing code and fix each finding in the code: do not disable a rule, add an
ignore, or add a cast to make it pass. The set is stricter than a usual React
setup: no `as` casts, `any` or `console`; named imports, not `import * as`;
return types on exports; braces on every `if`; explicit conditions
(`value !== null`, not `value`). Some rules read types, so fix type errors
first. `oxlint.config.ts` turns off the rules the starter files and
`src/components/ui/` break as shipped: add nothing to those lists. Oxlint
skips the files Lovable Cloud and Lovable Auth generate under
`src/integrations/`. Both tools skip the Lovable Emails files
(`src/routes/lovable/email/`, `src/routes/email/unsubscribe.ts`,
`src/lib/email-templates/`), companion apps (`expo/`, `mobile/`, `desktop/`),
`.lovable/` and agent tooling folders. The script reports ESLint errors only;
formatting is a warning, which `bunx eslint .` shows and `bunx eslint --fix .`
applies. Oxlint runs only after ESLint passes. When Lovable reports a `lint`
build error, that is this script failing after your last edit. The rules
belong to this project, so change one only when the user asks for a different
standard. Only Oxlint loads `tools/oxlint/`, `@cloudflare/oxlint-config`,
`@oxlint/plugins` and `oxlint-tsgolint`, so keep them even when a tool reports
them unused.

## App structure

- Keep custom chat names owner-private and use durable sender history with database-checked membership to unlock naming only after two-way messages; inbox search uses contact names, never message bodies.

- Keep CHATIAMU's initial experience as a frontend-only discovery prototype with navigation and screen state local to the home page; add persistence or sign-in only when requested, so the first release stays easy to explore without account setup.
- While a conversation is open, lock the document and size the chat from the visible mobile viewport so the message scroller alone moves when the keyboard appears.
- Keep chat persistence in `src/lib/chat-data.ts` and account gating in `src/components/ChatAuthGate.tsx` so private storage stays separate from discovery screens.
- Keep existing app sections in one persistent route layout with individual section URLs, preserving local screen state while supporting browser history and refresh.
- Keep PWA registration in one preview-guarded client wrapper with shared offline-path privacy rules; allowlist public network-first navigation and static assets so private data never enters the offline cache.
- Keep logo rendering and motion in a shared mark component and show the launch splash from the root shell, so branding and startup behavior stay consistent across sections.
- Keep real one-to-one chat membership and match eligibility in shared conversation data, preserve legacy owner-only messages because they have no safe recipient mapping, and authorize every shared mutation in the database; separate personal/shared pins and deletes, and allow Delete for Everyone only for the sender to protect message ownership.
- Coalesce real-time invalidations without dropping active-thread refresh intent when user and conversation events arrive together, so open chats stay synchronized.
- Keep username sign-in, identity lookup, and recovery in dedicated server functions with database-enforced privacy and rate limits, so sensitive member data never enters public screens.
- Keep profile editing and gallery persistence in dedicated profile modules with owner-only storage and table access, so personal profile details and media remain private.

- Keep Likes inside the existing messaging workspace, derive Matched cards from authorized threads, and leave Portfolio empty until payments are requested, so navigation does not create a second messaging or payment system.
- Handle failed lazy-module downloads and missing live-update factories in the persistent root shell through runtime, rejection, and preload listeners; parse string/serialized/cross-realm error messages and keep a session-scoped reload cooldown and full-page manual retry so recovery survives route-boundary failures without reload loops.
- Route all signed-in chat and like database mutations through authenticated TanStack Start server functions calling service-role-only SQL functions, and keep RLS helper functions in the non-exposed `chat_internal` schema so no `SECURITY DEFINER` function in `public` is directly callable by browser clients.
- Keep visitor records and preferences server-only, redact anonymous identities in SQL and response mapping, and separate explicit profile-opening calls from photo-preview reads so previews never record visits.
- Keep Visitors as a peer of Chat and Likes; filter already-redacted visit snapshots client-side and search subsequent pages before showing an empty category, so filtering never changes historical privacy or misses later visits.
