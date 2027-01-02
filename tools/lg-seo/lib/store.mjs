import { chmodSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"

/**
 * Login state per site origin, in ~/.config/lg-seo-cli (mode 600 files in a 700 folder).
 * @invariant tokens never go through argv or stdout
 */
const CONFIG_DIR = process.env.LG_SEO_CONFIG_DIR ?? join(homedir(), ".config", "lg-seo-cli")
const FILE = join(CONFIG_DIR, "auth.json")

function readAll() {
  try {
    return JSON.parse(readFileSync(FILE, "utf8"))
  } catch {
    return {}
  }
}

function writeAll(all) {
  mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 })
  chmodSync(CONFIG_DIR, 0o700)
  const tmp = `${FILE}.${process.pid}.tmp`
  writeFileSync(tmp, JSON.stringify(all, null, 1), { mode: 0o600 })
  renameSync(tmp, FILE)
}

export const readAuth = (origin) => readAll()[origin] ?? null

export function writeAuth(origin, value) {
  const all = readAll()
  if (value) all[origin] = value
  else delete all[origin]
  writeAll(all)
}

/**
 * Cross-process lock around token refresh.
 * @why the server rotates the refresh token on every use; two parallel refreshes would leave one process with a dead token
 */
export async function withLock(name, fn, { timeoutMs = 20_000, staleMs = 30_000 } = {}) {
  mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 })
  const dir = join(CONFIG_DIR, `${name.replace(/[^a-z0-9.-]/gi, "_")}.lock`)
  const start = Date.now()
  for (;;) {
    try {
      mkdirSync(dir)
      break
    } catch (error) {
      if (error.code !== "EEXIST") throw error
      try {
        if (Date.now() - statSync(dir).mtimeMs > staleMs) rmSync(dir, { recursive: true, force: true })
      } catch {}
      if (Date.now() - start > timeoutMs) throw new Error("waited too long for another lg-seo process to refresh the token")
      await new Promise((resolve) => setTimeout(resolve, 150))
    }
  }
  try {
    return await fn()
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
