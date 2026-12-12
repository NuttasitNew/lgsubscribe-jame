# SEO back office MCP server and CLI

Lets an AI agent (Claude, through a custom connector) or a person in a terminal (`tools/lg-seo`) read, write,
fix and publish SEO articles with the same rules as the back office editor.

- MCP endpoint: `https://www.lgthailand-subscribe.com/api/mcp/` (Streamable HTTP, JSON responses, stateless)
- Auth: OAuth 2.1 with dynamic client registration and PKCE. The person signs in to the back office and presses
  อนุญาต on `/backoffice/oauth/authorize/`. Only active users with the `seo.manage` permission can connect.
- Tokens: 1-hour access token (JWT signed with a key derived from `BACKOFFICE_SESSION_SECRET`), 60-day rotating
  refresh token stored hashed in `McpOAuthGrant`. Revoking the grant, deactivating the user or removing
  `seo.manage` cuts access within 5 minutes.

## Before the first deploy

The feature adds the `MCP` article origin and three OAuth tables. Apply the migration to production before the
code that uses it goes live:

```bash
ALLOW_PRODUCTION_DATABASE=yes pnpm prisma migrate deploy
```

No new environment variables are needed.

## Connect Claude

In Claude: Settings > Connectors (or Plugins) > Add custom connector, URL
`https://www.lgthailand-subscribe.com/api/mcp/`. Claude opens the back office sign-in and the consent page.

## Tools

| Tool | What it does |
| --- | --- |
| `list_articles` | Articles by status, with a publish check and review notes (sources, keyword, tone) |
| `get_article` | One article as Markdown (or blocks) |
| `get_writing_guide` | The same writing rules the generator uses, the site's products and today's date |
| `get_site_context` | Products, prices and categories to link and quote |
| `list_keywords` / `get_keyword_brief` | Keywords to write next and their SERP brief and verified comparison data |
| `create_article` | New draft from Markdown (origin `MCP`); disallowed links become plain text |
| `update_article` | Edit; published articles need `allowLiveEdit`, unsaved editor drafts need `discardEditorDraft` |
| `set_sources` | Replace the แหล่งอ้างอิง section; bare host titles and competitor sites are refused |
| `publish_article` / `unpublish_article` | Go live (same validation as the editor) or back to draft |
| `reject_article` / `delete_article` | Reject with a reason / soft delete |

Articles written through MCP are always created as drafts. Publishing is a separate call.

## CLI

```bash
node tools/lg-seo/bin/lg-seo.mjs login           # browser sign-in, token saved in ~/.config/lg-seo-cli (mode 600)
node tools/lg-seo/bin/lg-seo.mjs tools
node tools/lg-seo/bin/lg-seo.mjs list_articles --status DRAFT
node tools/lg-seo/bin/lg-seo.mjs get_article --id 42 > article.md
node tools/lg-seo/bin/lg-seo.mjs publish_article --id 42 --yes
```

Every server tool is a CLI command, so new tools need no CLI change. `LG_SEO_ORIGIN=http://localhost:3000` points it
at a local dev server.
