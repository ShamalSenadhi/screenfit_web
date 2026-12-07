// Shared helpers for the optional Vercel functions. Storage is Upstash Redis (REST); auth is a signed, expiring admin token.
import crypto from "node:crypto";
// Works with Upstash Redis added from the Vercel Marketplace (UPSTASH_REDIS_REST_* or the older KV_REST_API_* names)
export const env = () => ({ url: process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL, token: process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN, admin: process.env.ADMIN_PASSWORD });
export const remoteReady = () => { const e = env(); return !!(e.url && e.token && e.admin); };
export async function redis(cmd) {
  const e = env(); const r = await fetch(e.url, { method: "POST", headers: { Authorization: `Bearer ${e.token}`, "Content-Type": "application/json" }, body: JSON.stringify(cmd) });
  const j = await r.json(); if (!r.ok || j.error) throw new Error(j.error || "storage error"); return j.result;
}
const b64 = (b) => Buffer.from(b).toString("base64url");
const mac = (data) => crypto.createHmac("sha256", "screenfit:" + (env().admin || "")).update(data).digest();
export function signToken(hours = 12) { const exp = Date.now() + hours * 3600e3, body = b64(JSON.stringify({ exp, role: "admin" })); return { token: body + "." + b64(mac(body)), exp }; }
export function verifyToken(tok) { try { const [body, sig] = String(tok || "").split("."); if (!body || !sig) return false; const a = mac(body), b = Buffer.from(sig, "base64url"); if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false; return JSON.parse(Buffer.from(body, "base64url").toString()).exp > Date.now(); } catch (e) { return false; } }
export const isAdmin = (req) => verifyToken(String(req.headers.authorization || "").replace(/^Bearer /, ""));
export function safeEqual(a, b) { const x = crypto.createHash("sha256").update(String(a)).digest(), y = crypto.createHash("sha256").update(String(b)).digest(); return crypto.timingSafeEqual(x, y); }
export const send = (res, code, obj) => { res.statusCode = code; res.setHeader("Content-Type", "application/json"); res.setHeader("Cache-Control", "no-store"); res.end(JSON.stringify(obj)); };
export async function body(req) { if (req.body && typeof req.body === "object") return req.body; let s = ""; for await (const c of req) { s += c; if (s.length > 1.6e6) throw new Error("too large"); } return s ? JSON.parse(s) : {}; }
