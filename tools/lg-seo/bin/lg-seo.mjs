#!/usr/bin/env node
import { splitArgv, parseToolArgs } from "../lib/args.mjs"
import { AuthError, login, logout, resolveOrigin, rpc, status, VERSION } from "../lib/client.mjs"

/**
 * lg-seo: the SEO back office from a terminal, through the same MCP server Claude uses.
 * Every tool the server lists is a subcommand (`lg-seo list_articles --status DRAFT`), so new server tools need no CLI change.
 * @invariant publishing needs --yes, because it makes an article public on the website
 */
const HELP = `lg-seo ${VERSION} — LG Subscribe SEO articles from the terminal

Usage:
  lg-seo login                     sign in to the back office in the browser and allow the CLI
  lg-seo logout                    revoke this computer's access
  lg-seo status                    show whether this computer is signed in
  lg-seo tools                     list every tool the server offers
  lg-seo help <tool>               show a tool's options
  lg-seo <tool> [--option value]   run a tool, for example:
      lg-seo list_articles --status DRAFT
      lg-seo get_article --id 42 --format markdown
      lg-seo create_article --title "..." --meta-description "..." --keywords '["เครื่องกรองน้ำ"]' \\
        --markdown-file draft.md --sources-file sources.json
      lg-seo publish_article --id 42 --yes

Options:
  --json '{...}'       pass all arguments as JSON (other options are merged over it)
  --<name>-file path   read an option from a file ("-" reads stdin)
  --raw                print the raw MCP result as JSON
  --origin URL         site to talk to (default ${"$"}LG_SEO_ORIGIN or https://www.lgthailand-subscribe.com)
`


async function fetchTools(origin) {
  const result = await rpc(origin, "tools/list", {})
  return result.tools ?? []
}

function printTool(tool) {
  console.log(`${tool.name}\n  ${tool.description?.split("\n").join("\n  ") ?? ""}\n`)
  const props = tool.inputSchema?.properties ?? {}
  const required = new Set(tool.inputSchema?.required ?? [])
  for (const [name, prop] of Object.entries(props)) {
    const flag = name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)
    const type = prop.type ?? (prop.enum ? prop.enum.join("|") : "value")
    console.log(`  --${flag} <${Array.isArray(type) ? type.join("|") : type}>${required.has(name) ? " (required)" : ""}${prop.description ? `  ${prop.description}` : ""}`)
  }
}

function printResult(result, raw) {
  if (raw) return void console.log(JSON.stringify(result, null, 2))
  for (const part of result.content ?? []) if (part.type === "text") console.log(part.text)
  if (result.isError) process.exitCode = 1
}

async function main() {
  const { positional, flags } = splitArgv(process.argv.slice(2))
  const command = positional[0]
  if (!command || command === "help" && !positional[1] || flags.has("help")) return void console.log(HELP)
  if (command === "version" || flags.has("version")) return void console.log(VERSION)
  const origin = resolveOrigin(flags.get("origin") === true ? undefined : flags.get("origin"))

  if (command === "login") {
    await login(origin, { open: !flags.has("no-browser") })
    return void console.log(`Signed in to ${origin}.`)
  }
  if (command === "logout") return void console.log((await logout(origin)) ? "Signed out and revoked." : "Was not signed in.")
  if (command === "status") {
    const s = status(origin)
    return void console.log(s ? `Signed in to ${origin}.` : `Not signed in to ${origin}. Run: lg-seo login`)
  }

  const tools = await fetchTools(origin)
  if (command === "tools") {
    for (const tool of tools) console.log(`${tool.name.padEnd(20)} ${tool.description?.split("\n")[0] ?? ""}`)
    return
  }
  if (command === "help") {
    const tool = tools.find((t) => t.name === positional[1])
    if (!tool) throw new Error(`no tool named ${positional[1]} (see: lg-seo tools)`)
    return printTool(tool)
  }
  const tool = tools.find((t) => t.name === command)
  if (!tool) throw new Error(`unknown command ${command} (see: lg-seo tools)`)
  const args = parseToolArgs(flags, tool.inputSchema)
  if (command === "publish_article" && !flags.has("yes"))
    throw new Error("publishing makes the article public on the website; add --yes to confirm")
  if (["update_article", "set_sources"].includes(command) && args.allowLiveEdit && !flags.has("yes"))
    throw new Error("--allow-live-edit changes a published article immediately; add --yes to confirm")
  printResult(await rpc(origin, "tools/call", { name: command, arguments: args }), flags.has("raw"))
}

main().catch((error) => {
  console.error(error instanceof AuthError ? `lg-seo: ${error.message}` : `lg-seo: ${error.message ?? error}`)
  process.exitCode = error instanceof AuthError ? 2 : 1
})
