import { readFileSync } from "node:fs"

/**
 * Turns `--key value`, `--key=value`, `--flag`, `--no-flag` and `--key-file path` into tool arguments,
 * coerced by the tool's JSON schema (numbers, booleans, arrays, objects).
 * @example parseToolArgs(["--id", "12", "--markdown-file", "a.md"], schema) → { id: 12, markdown: "<file>" }
 */
export function splitArgv(argv) {
  const positional = []
  const flags = new Map()
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === "--") {
      positional.push(...argv.slice(i + 1))
      break
    }
    if (!arg.startsWith("--")) {
      positional.push(arg)
      continue
    }
    const eq = arg.indexOf("=")
    if (eq > 0) {
      flags.set(arg.slice(2, eq), arg.slice(eq + 1))
      continue
    }
    const key = arg.slice(2)
    const next = argv[i + 1]
    if (next === undefined || next.startsWith("--")) flags.set(key, true)
    else {
      flags.set(key, next)
      i++
    }
  }
  return { positional, flags }
}

const camel = (key) => key.replace(/-([a-z])/g, (_, c) => c.toUpperCase())

function typeOf(prop) {
  if (!prop) return undefined
  if (prop.type) return Array.isArray(prop.type) ? prop.type.find((t) => t !== "null") : prop.type
  for (const option of prop.anyOf ?? prop.oneOf ?? []) {
    const t = typeOf(option)
    if (t && t !== "null") return t
  }
  return undefined
}

function coerce(key, value, prop) {
  const type = typeOf(prop)
  if (type === "boolean") {
    if (value === true || value === "true") return true
    if (value === false || value === "false") return false
    throw new Error(`--${key} expects true or false`)
  }
  if (value === true) throw new Error(`--${key} needs a value`)
  if (type === "number" || type === "integer") {
    const n = Number(value)
    if (!Number.isFinite(n)) throw new Error(`--${key} expects a number`)
    return n
  }
  if (type === "array" || type === "object") {
    try {
      return JSON.parse(value)
    } catch {
      throw new Error(`--${key} expects JSON`)
    }
  }
  return value
}

export function parseToolArgs(flags, schema = {}) {
  const props = schema.properties ?? {}
  const out = {}
  if (flags.has("json")) Object.assign(out, JSON.parse(String(flags.get("json"))))
  for (const [rawKey, rawValue] of flags) {
    if (rawKey === "json" || rawKey === "origin" || rawKey === "yes" || rawKey === "raw") continue
    let key = rawKey
    let value = rawValue
    if (key.endsWith("-file")) {
      key = key.slice(0, -5)
      if (value === true) throw new Error(`--${rawKey} needs a path`)
      value = value === "-" ? readFileSync(0, "utf8") : readFileSync(value, "utf8")
    }
    if (key.startsWith("no-") && value === true && typeOf(props[camel(key.slice(3))]) === "boolean") {
      out[camel(key.slice(3))] = false
      continue
    }
    const name = camel(key)
    if (!(name in props)) throw new Error(`unknown option --${rawKey} (see: lg-seo help <tool>)`)
    out[name] = rawKey.endsWith("-file") && typeOf(props[name]) === "string" ? value : coerce(key, value, props[name])
  }
  return out
}
