// API tests with a fake Upstash server (no network, no real keys). Run: node tests/api.test.mjs
import assert from "node:assert/strict"; import http from "node:http";
const store = new Map(), sets = new Map();
const srv = http.createServer((q, s) => { let b = ""; q.on("data", (c) => (b += c)); q.on("end", () => { if (q.headers.authorization !== "Bearer tok") { s.statusCode = 401; return s.end(JSON.stringify({ error: "bad token" })); } const [c, ...a] = JSON.parse(b); let r = null;
  if (c === "SET") store.set(a[0], a[1]), (r = "OK"); else if (c === "SADD") { (sets.get(a[0]) || sets.set(a[0], new Set()).get(a[0])).add(a[1]); r = 1; } else if (c === "SMEMBERS") r = [...(sets.get(a[0]) || [])]; else if (c === "MGET") r = a.map((k) => store.get(k) ?? null); else if (c === "DEL") { store.delete(a[0]); r = 1; } else if (c === "SREM") { sets.get(a[0])?.delete(a[1]); r = 1; }
  s.setHeader("Content-Type", "application/json"); s.end(JSON.stringify({ result: r })); }); });
await new Promise((r) => srv.listen(0, r)); process.env.UPSTASH_REDIS_REST_URL = `http://127.0.0.1:${srv.address().port}`; process.env.UPSTASH_REDIS_REST_TOKEN = "tok"; process.env.ADMIN_PASSWORD = "correct horse";
const { default: config } = await import("../api/config.js"), { default: login } = await import("../api/login.js"), { default: sessions } = await import("../api/sessions.js"), { default: grade } = await import("../api/grade.js");
const call = async (h, { method = "GET", headers = {}, body, url = "/" } = {}) => new Promise(async (resolve) => { const res = { statusCode: 0, headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(d) { resolve({ code: this.statusCode, json: d ? JSON.parse(d) : null }); } }; await h({ method, headers, body, url }, res); });
let n = 0; const ok = (m) => { n++; console.log("  ok  " + m); };
assert.deepEqual((await call(config)).json, { remote: true, llm: false }); ok("config reports the remote store");
assert.equal((await call(login, { method: "POST", body: { password: "nope" } })).code, 401); ok("wrong password refused");
const L = await call(login, { method: "POST", body: { password: "correct horse" } }); assert.equal(L.code, 200); const tok = L.json.token; ok("correct password gives a token");
const rep = { sid: "ab12cd34", technical: { overall: 70 }, visual: { risk: "Low" }, meta: { name: "T" } };
assert.equal((await call(sessions, { method: "POST", body: rep })).code, 200); assert.equal((await call(sessions, { method: "POST", body: { sid: "../x", technical: 1, visual: 1, meta: 1 } })).code, 400); assert.equal((await call(sessions, { method: "POST", body: { sid: "ab12cd34" } })).code, 400); ok("a finished session is stored; malformed sessions are refused");
assert.equal((await call(sessions)).code, 401); assert.equal((await call(sessions, { headers: { authorization: "Bearer " + tok.slice(0, -2) + "xx" } })).code, 401); ok("listing without or with a tampered token is refused");
const list = await call(sessions, { headers: { authorization: "Bearer " + tok } }); assert.equal(list.json.sessions.length, 1); assert.equal(list.json.sessions[0].sid, "ab12cd34"); ok("admin lists sessions");
assert.equal((await call(sessions, { method: "DELETE", url: "/api/sessions?sid=ab12cd34", headers: { authorization: "Bearer " + tok } })).code, 200); assert.equal((await call(sessions, { headers: { authorization: "Bearer " + tok } })).json.sessions.length, 0); ok("admin deletes a session");
assert.equal((await call(grade, { method: "POST", body: { answer: "x" } })).code, 501); ok("grading endpoint reports 501 without an LLM key (browser falls back)");
srv.close(); console.log(`\n${n} checks passed`); console.log("PASSED");
