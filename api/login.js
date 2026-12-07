import { env, remoteReady, safeEqual, signToken, send, body } from "./_lib.js";
export default async function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "POST only" }); if (!remoteReady()) return send(res, 503, { error: "remote store not configured" });
  let b; try { b = await body(req); } catch (e) { return send(res, 400, { error: "bad request" }); }
  if (!safeEqual(b.password || "", env().admin)) { await new Promise((r) => setTimeout(r, 600)); return send(res, 401, { error: "wrong password" }); }
  send(res, 200, signToken(12));
}
