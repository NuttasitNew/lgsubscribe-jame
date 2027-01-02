import { spawn } from "node:child_process"
import { createHash, randomBytes } from "node:crypto"
import { createServer } from "node:http"
import { readAuth, withLock, writeAuth } from "./store.mjs"

export const VERSION = "0.1.0"
const UA = `lg-seo-cli/${VERSION} (node ${process.version})`
export const DEFAULT_ORIGIN = "https://www.lgthailand-subscribe.com"

/**
 * @why the server matches redirect_uri exactly, so the ports are fixed; the first free one is used
 * @invariant changing this list registers a new client (server matches name + redirect_uris) and needs a new login
 */
const LOOPBACK_PORTS = [53170, 53171, 53172]
const REDIRECT_PATH = "/callback"
const redirectFor = (port) => `http://127.0.0.1:${port}${REDIRECT_PATH}`

export class AuthError extends Error {
  name = "AuthError"
}
export class ServerError extends Error {
  name = "ServerError"
}

export function resolveOrigin(flag) {
  const raw = flag ?? process.env.LG_SEO_ORIGIN ?? DEFAULT_ORIGIN
  const url = new URL(raw)
  if (url.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(url.hostname))
    throw new Error("origin must be https (or http://localhost for development)")
  return url.origin
}

const netError = (origin, error) => new ServerError(`cannot reach ${origin}: ${error.cause?.code ?? error.message}`)

async function postForm(url, params) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": UA },
    body: new URLSearchParams(params),
  })
  const body = await res.json().catch(() => ({}))
  return { ok: res.ok, status: res.status, body }
}

async function metadata(origin) {
  const res = await fetch(`${origin}/.well-known/oauth-authorization-server/`, { headers: { "user-agent": UA } }).catch((error) => {
    throw netError(origin, error)
  })
  if (!res.ok) throw new ServerError(`${origin} has no OAuth metadata (HTTP ${res.status}) — is the MCP feature deployed?`)
  return res.json()
}

async function registerClient(meta) {
  const res = await fetch(meta.registration_endpoint, {
    method: "POST",
    headers: { "content-type": "application/json", "user-agent": UA },
    body: JSON.stringify({ client_name: "LG SEO CLI", redirect_uris: LOOPBACK_PORTS.map(redirectFor) }),
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok || !body.client_id) throw new ServerError(`client registration failed: ${body.error_description ?? res.status}`)
  return body.client_id
}

function openBrowser(url) {
  const cmd = process.platform === "darwin" ? "open" : process.platform === "win32" ? "explorer" : "xdg-open"
  try {
    spawn(cmd, [url], { stdio: "ignore", detached: true }).unref()
  } catch {}
}

const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c])
const callbackPage = (ok, title, message) => `<!doctype html><html lang="th"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>body{font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;background:#eef0f2;color:#1d1f22}
main{text-align:center;max-width:28rem;padding:2rem}h1{font-size:1.3rem;color:${ok ? "#15803d" : "#b91c1c"}}</style></head>
<body><main><h1>${escapeHtml(title)}</h1><p>${escapeHtml(message)}</p><p>ปิดแท็บนี้ได้</p></main></body></html>`

async function listenLoopback(handler) {
  for (const port of LOOPBACK_PORTS) {
    const server = createServer(handler)
    const ok = await new Promise((resolve) => {
      server.once("error", () => resolve(false))
      server.listen(port, "127.0.0.1", () => resolve(true))
    })
    if (ok) return { server, port }
  }
  throw new ServerError(`ports ${LOOPBACK_PORTS.join(", ")} are all busy`)
}

const b64url = (buf) => Buffer.from(buf).toString("base64url")

/**
 * OAuth 2.1 + PKCE login through a loopback redirect (RFC 8252): sign in to the back office and press อนุญาต in the browser.
 * @usedBy `lg-seo login`
 */
export async function login(origin, { open = true, timeoutMs = 300_000 } = {}) {
  const meta = await metadata(origin)
  const clientId = readAuth(origin)?.clientId ?? (await registerClient(meta))
  const verifier = b64url(randomBytes(48))
  const challenge = b64url(createHash("sha256").update(verifier).digest())
  const state = b64url(randomBytes(24))
  const resource = `${origin}/api/mcp/`
  const page = (res, status, ok, title, message) =>
    res.writeHead(status, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" }).end(callbackPage(ok, title, message))

  let finish
  const done = new Promise((resolve, reject) => (finish = { resolve, reject }))
  const { server, port } = await listenLoopback((req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1")
    if (url.pathname !== REDIRECT_PATH) return void res.writeHead(404).end()
    if (url.searchParams.get("state") !== state)
      return void page(res, 400, false, "ลิงก์ไม่ตรง", "ลิงก์นี้ไม่ได้มาจากการเข้าสู่ระบบรอบนี้ของ CLI")
    const error = url.searchParams.get("error")
    if (error) {
      page(res, 200, false, "ไม่ได้อนุญาต", "ยกเลิกการเชื่อมต่อแล้ว")
      return void finish.reject(new AuthError(`not allowed (${error})`))
    }
    finish.resolve({ code: url.searchParams.get("code"), res })
  })
  const redirectUri = redirectFor(port)
  const auth = new URL(meta.authorization_endpoint)
  for (const [key, value] of Object.entries({
    response_type: "code",
    client_id: clientId,
    redirect_uri: redirectUri,
    code_challenge: challenge,
    code_challenge_method: "S256",
    state,
    scope: "seo",
    resource,
  }))
    auth.searchParams.set(key, value)

  console.error(`Opening the browser to sign in and allow access:\n  ${auth}\n(waiting up to ${Math.round(timeoutMs / 60000)} minutes)`)
  if (open) openBrowser(auth.toString())
  const timer = setTimeout(() => finish.reject(new AuthError("timed out — run lg-seo login again")), timeoutMs)
  try {
    const { code, res } = await done
    const result = await postForm(meta.token_endpoint, {
      grant_type: "authorization_code",
      code,
      client_id: clientId,
      redirect_uri: redirectUri,
      code_verifier: verifier,
      resource,
    }).catch((error) => ({ ok: false, body: { error_description: error.message } }))
    if (!result.ok) {
      const why = result.body.error_description ?? result.body.error ?? result.status
      page(res, 200, false, "เชื่อมต่อไม่สำเร็จ", String(why))
      throw new AuthError(`token exchange failed: ${why}`)
    }
    saveTokens(origin, clientId, meta, result.body)
    page(res, 200, true, "เชื่อมต่อ CLI แล้ว", "เรียกใช้หลังบ้านบทความ SEO จาก terminal ได้แล้ว")
  } finally {
    clearTimeout(timer)
    server.close()
  }
}

function saveTokens(origin, clientId, meta, body) {
  writeAuth(origin, {
    clientId,
    access: body.access_token,
    refresh: body.refresh_token,
    accessExp: Date.now() + (Number(body.expires_in) || 3600) * 1000,
    tokenEndpoint: meta.token_endpoint,
    revocationEndpoint: meta.revocation_endpoint,
  })
}

export async function logout(origin) {
  const auth = readAuth(origin)
  if (auth?.refresh)
    await postForm(auth.revocationEndpoint ?? `${origin}/api/oauth/revoke/`, { token: auth.refresh, client_id: auth.clientId }).catch(() => {})
  if (auth) writeAuth(origin, { clientId: auth.clientId })
  return Boolean(auth?.refresh)
}

export function status(origin) {
  const auth = readAuth(origin)
  return auth?.refresh ? { accessExp: auth.accessExp } : null
}

async function refresh(origin, stale) {
  return withLock(`refresh-${new URL(origin).host}`, async () => {
    const current = readAuth(origin)
    if (!current?.refresh) throw new AuthError("not signed in — run lg-seo login")
    if (current.access !== stale && current.accessExp - Date.now() > 60_000) return current.access
    const result = await postForm(current.tokenEndpoint, {
      grant_type: "refresh_token",
      refresh_token: current.refresh,
      client_id: current.clientId,
    }).catch((error) => {
      throw netError(origin, error)
    })
    if (!result.ok) {
      if (result.status >= 500) throw new ServerError(`could not refresh the token (HTTP ${result.status})`)
      writeAuth(origin, { clientId: current.clientId })
      throw new AuthError(`the connection expired or was revoked (${result.body.error_description ?? result.body.error ?? result.status}) — run lg-seo login`)
    }
    saveTokens(origin, current.clientId, { token_endpoint: current.tokenEndpoint, revocation_endpoint: current.revocationEndpoint }, result.body)
    return result.body.access_token
  })
}

async function accessToken(origin) {
  const auth = readAuth(origin)
  if (!auth?.refresh) throw new AuthError("not signed in — run lg-seo login")
  if (auth.accessExp - Date.now() > 60_000) return auth.access
  return refresh(origin, auth.access)
}

let rpcId = 0

/** one JSON-RPC call to /api/mcp/; a 401 refreshes the token and retries once */
export async function rpc(origin, method, params) {
  let token = await accessToken(origin)
  for (let attempt = 0; ; attempt++) {
    const id = ++rpcId
    const res = await fetch(`${origin}/api/mcp/`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        "mcp-protocol-version": "2025-06-18",
        "user-agent": UA,
      },
      body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
    }).catch((error) => {
      throw netError(origin, error)
    })
    if (res.status === 401) {
      if (attempt === 0) {
        token = await refresh(origin, token)
        continue
      }
      throw new AuthError("the token was refused (revoked, expired, or the account lost seo.manage) — run lg-seo login")
    }
    const text = await res.text()
    let body
    try {
      body = JSON.parse(text)
    } catch {
      throw new ServerError(`the server did not answer JSON (HTTP ${res.status}): ${text.slice(0, 300)}`)
    }
    if (body.error) throw new ServerError(`${body.error.message ?? "error"} (code ${body.error.code})`)
    return body.result
  }
}
