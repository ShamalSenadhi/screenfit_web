import { remoteReady, send } from "./_lib.js";
export default function handler(req, res) { send(res, 200, { remote: remoteReady(), llm: !!process.env.LLM_API_KEY }); }
