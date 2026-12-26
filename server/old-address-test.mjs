// The site was called Posivio. An assistant that has the old link must be able to go on using it, and to connect with it.
// This runs both apps, with a stand-in for Fly's proxy that passes on a request when the old app asks for that.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, writeFileSync } from "node:fs";
import { createServer, request } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url)), site = mkdtempSync(path.join(tmpdir(), "hebanam-old-"));
writeFileSync(path.join(site, "index.html"), "<h1>Hebanam</h1>");
const freePort = () => new Promise((done) => { const s = createServer().listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => done(port)); }); });
const [newPort, oldPort, flyPort] = [await freePort(), await freePort(), await freePort()];
const NEW = `http://127.0.0.1:${newPort}`, OLD = `http://localhost:${flyPort}`, pass = (what) => console.log(`ok - ${what}`);

const run = (file, env) => spawn(process.execPath, [path.resolve(here, file)], { env: { ...process.env, HOST: "127.0.0.1", ...env }, stdio: ["ignore", "ignore", "inherit"] });
const apps = [
  run("build/http.js", { PORT: newPort, PUBLIC_URL: NEW, OLD_URL: OLD, WEBSITE_PATH: site, STATE_DIR: site }),
  run("../old-address/server.mjs", { PORT: oldPort, NEW_URL: NEW }),
];
// As Fly's guide describes it: the first app's answer is dropped, and the same request goes to the app it names, with a note of who sent it.
const ask = (port, req, body, extra = {}) => new Promise((done, fail) => request({ host: "127.0.0.1", port, method: req.method, path: req.url, headers: { ...req.headers, ...extra } }, done).on("error", fail).end(body));
let keepsHost = true; // the guide does not say whether the other app sees the old address or its own, so both are tried
const fly = createServer(async (req, res) => {
  const parts = []; for await (const part of req) parts.push(part);
  const body = Buffer.concat(parts); let answer = await ask(oldPort, req, body);
  const to = answer.headers["fly-replay"];
  if (to) {
    assert.match(to, /^app=hebanam;state=old$/); answer.resume();
    answer = await ask(newPort, req, body, { "fly-replay-src": "instance=1;region=iad;t=1;state=old", ...(keepsHost ? {} : { host: `127.0.0.1:${newPort}` }) });
  }
  res.writeHead(answer.statusCode, answer.headers); answer.pipe(res);
}).listen(flyPort, "localhost");

const json = (address, body, headers = {}) => fetch(address, { method: "POST", redirect: "manual", headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", ...headers }, body: JSON.stringify(body) });
const call = async (home, token, method, params) => {
  const answer = await json(`${home}/mcp`, { jsonrpc: "2.0", id: 1, method, params }, { Authorization: `Bearer ${token}`, "MCP-Protocol-Version": "2025-06-18" });
  assert.equal(answer.status, 200); return JSON.parse((await answer.text()).split("\n").find((line) => line.startsWith("data: ")).slice(6)).result;
};
/** Connects as an assistant does, from the link alone. */
const connect = async (home) => {
  const refused = await json(`${home}/mcp`, {}); assert.equal(refused.status, 401);
  const about = /resource_metadata="([^"]+)"/.exec(refused.headers.get("www-authenticate"))[1]; assert.ok(about.startsWith(`${home}/`), about);
  const resource = await (await fetch(about)).json(); assert.equal(resource.resource, `${home}/mcp`); assert.equal(resource.resource_name, "Hebanam");
  assert.equal(new URL(resource.authorization_servers[0]).origin, home);
  const at = await (await fetch(`${home}/.well-known/oauth-authorization-server`)).json();
  for (const name of ["issuer", "authorization_endpoint", "token_endpoint", "registration_endpoint"]) assert.equal(new URL(at[name]).origin, home, name);
  const back = "http://127.0.0.1/back", { client_id } = await (await json(at.registration_endpoint, { client_name: "Claude", redirect_uris: [back], token_endpoint_auth_method: "none" })).json();
  const secret = "a".repeat(64), challenge = createHash("sha256").update(secret).digest("base64url");
  // A person's browser opens this one, so it asks for a page.
  const approved = await fetch(`${at.authorization_endpoint}?${new URLSearchParams({ client_id, redirect_uri: back, response_type: "code", code_challenge: challenge, code_challenge_method: "S256", resource: resource.resource })}`, { redirect: "manual", headers: { Accept: "text/html" } });
  const code = new URL(approved.headers.get("location")).searchParams.get("code"); assert.ok(code);
  const form = (fields) => fetch(at.token_endpoint, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id, ...fields }) }).then((r) => r.json());
  const tokens = await form({ grant_type: "authorization_code", code, redirect_uri: back, code_verifier: secret, resource: resource.resource });
  assert.ok(tokens.access_token && tokens.refresh_token); return { ...tokens, renew: () => form({ grant_type: "refresh_token", refresh_token: tokens.refresh_token }) };
};
const HELLO = { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "0" } };

try {
  for (const address of [`${NEW}/health`, `http://127.0.0.1:${oldPort}/up`]) for (let i = 0; ; i++) { try { if ((await fetch(address)).ok) break; } catch { assert.ok(i < 100, `${address} did not start`); } await new Promise((r) => setTimeout(r, 100)); }

  for (keepsHost of [true, false]) {
    const old = await connect(OLD), hello = await call(OLD, old.access_token, "initialize", HELLO);
    assert.equal(hello.serverInfo.name, "hebanam"); assert.match(hello.instructions, /was called Posivio/);
    assert.match(JSON.stringify(await call(OLD, old.access_token, "tools/call", { name: "search_opportunities", arguments: { query: "education" } })), /listing/i);
    const { access_token } = await old.renew(); assert.ok(access_token); await call(OLD, access_token, "tools/list", {});
  }
  pass("the old link connects, stays signed in, answers, and tells the assistant about the new name");

  const now = await connect(NEW); assert.equal((await call(NEW, now.access_token, "initialize", HELLO)).instructions, undefined);
  pass("the new link knows only the new address");

  const go = async (page, accept = "text/html") => { const r = await fetch(OLD + page, { redirect: "manual", headers: { Accept: accept } }); assert.equal(r.status, 301, page); assert.equal(r.headers.get("cache-control"), "no-store"); return r.headers.get("location"); };
  assert.equal(await go("/"), `${NEW}/#posivio`); assert.equal(await go("/browse/?q=health"), `${NEW}/browse/?q=health#posivio`); assert.equal(await go("/mcp"), `${NEW}/#posivio`);
  assert.equal(new URL(await go("//example.com/")).origin, NEW); assert.equal(new URL(await go("/more.json", "*/*")).origin, NEW);
  const odd = await new Promise((done, fail) => request({ host: "127.0.0.1", port: oldPort, path: "http://example.com/" }, done).on("error", fail).end()); assert.equal(new URL(odd.headers.location).origin, NEW); odd.resume();
  pass("a page at the old address opens the same page at the new one, and nowhere else");
} finally { for (const app of apps) app.kill(); fly.close(); fly.closeAllConnections(); }
