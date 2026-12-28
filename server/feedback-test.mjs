// Feedback, end to end: what is kept, what is refused, who can read it, and that a restart loses nothing.
// Run: node feedback-test.mjs
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Feedback, KINDS, MAX_MESSAGES, MAX_TEXT, plain } from "./build/feedback.js";
import { copy, MAX_FEEDBACK } from "../website/lib/copy.mjs";

const here = path.dirname(fileURLToPath(import.meta.url)), tmp = mkdtempSync(path.join(tmpdir(), "hebanam-feedback-"));
const port = await new Promise((done) => { const s = createServer().listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => done(port)); }); });
const base = `http://127.0.0.1:${port}`, PASSWORD = "a long enough password", PERSON = "Mozilla/5.0 (Windows NT 10.0) Chrome/140.0 Safari/537.36", FORM = "application/x-www-form-urlencoded;charset=UTF-8";
const pass = (label) => console.log(`ok - ${label}`), wait = (ms) => new Promise((done) => setTimeout(done, ms)), today = new Date().toISOString().slice(0, 10);

const running = new Set();
async function start(env) {
  const child = spawn(process.execPath, [path.join(here, "build/http.js")], { env: { ...process.env, HOST: "127.0.0.1", PORT: String(port), PUBLIC_URL: base, STATE_DIR: "", NUMBERS_PASSWORD: PASSWORD, ...env }, stdio: ["ignore", "ignore", "pipe"] });
  child.log = ""; child.stderr.on("data", (d) => (child.log += d)); running.add(child);
  for (let i = 0; i < 80; i++) { try { if ((await fetch(`${base}/health`)).ok) return child; } catch { /* not yet */ } await wait(50); }
  throw new Error(`the server did not start: ${child.log}`);
}
const stop = (child, signal = "SIGTERM") => new Promise((done) => { child.once("exit", (code) => { running.delete(child); done(code); }); child.kill(signal); });
let caller = 0; // each message comes from another address, unless a test says which
const send = (fields, headers = {}) => fetch(`${base}/feedback`, { method: "POST", redirect: "manual", body: typeof fields === "string" ? fields : new URLSearchParams(fields).toString(), headers: { Origin: base, "User-Agent": PERSON, "Content-Type": FORM, "X-Forwarded-For": `198.51.100.${++caller % 250}`, ...headers } });
const key = (password) => (password === undefined ? {} : { Authorization: `Basic ${Buffer.from(`owner:${password}`).toString("base64")}` });
const open = (address = "", password = PASSWORD, headers = {}) => fetch(`${base}/feedback/private${address}`, { headers: { ...key(password), ...headers } });
const act = (fields, headers = {}) => fetch(`${base}/feedback/private`, { method: "POST", redirect: "manual", body: new URLSearchParams(fields).toString(), headers: { Origin: base, "Content-Type": FORM, ...key(PASSWORD), ...headers } });
/** The messages on the owner's page, by heading: { "New (2)": [{ about, text, id, can }] }. */
const bank = async () => Object.fromEntries((await (await open()).text()).split(/<h2>|<details><summary>/).slice(1).map((part) => [part.match(/^[^<]*/)[0], [...part.matchAll(/<li><p>(.*?)<\/p><p class="text">(.*?)<\/p>.*?value="([^"]*)">(.*?)<\/form>/gs)].map(([, about, text, id, buttons]) => ({ about, text, id, can: [...buttons.matchAll(/value="(\w+)"/g)].map(([, v]) => v).join() }))]));

try {
  // The website's form and the server agree.
  assert.deepEqual(Object.fromEntries(copy.tellKinds), KINDS); assert.equal(MAX_FEEDBACK, MAX_TEXT);
  assert.equal(plain("  one\r\n\r\n\r\n\r\ntwo\t \u0007three\u202e\ud800 \n"), "one\n\ntwo  three"); assert.equal(plain("heɓanam ₦5m 👩🏾‍🌾"), "heɓanam ₦5m 👩🏾‍🌾");
  pass("the form on the website and the server have the same choices and the same limit");

  // What is kept, and what is not.
  const folder = path.join(tmp, "state"); mkdirSync(folder);
  let server = await start({ STATE_DIR: folder });
  let sent = await send({ kind: "wrong", text: "Rhodes Scholarship: the <b>date</b> is \"old\" & wrong.\r\nPlease look." }); assert.deepEqual([sent.status, sent.headers.get("cache-control"), await sent.text()], [204, "no-store", ""]);
  sent = await send({ kind: "missing", text: "I looked for sign language grants." }, { Accept: "text/html,application/xhtml+xml" }); assert.deepEqual([sent.status, sent.headers.get("location")], [303, "/feedback/#thanks"], "a browser without scripts is shown the thanks");
  assert.equal((await send({ kind: "idea", text: "ẹ".repeat(MAX_TEXT) })).status, 204, "the longest message fits, in any alphabet");
  for (const [what, fields, headers, status] of [["no kind", { text: "x" }, {}, 400], ["a made-up kind", { kind: "constructor", text: "x" }, {}, 400], ["no words", { kind: "idea", text: " \n " }, {}, 400], ["too many words", { kind: "idea", text: "x".repeat(MAX_TEXT + 1) }, {}, 400], ["far too many words", { kind: "idea", text: "x".repeat(60_000) }, {}, 400],
    ["another site", { kind: "idea", text: "x" }, { Origin: "https://example.org" }, 400], ["no site", { kind: "idea", text: "x" }, { Origin: "null" }, 400], ["another format", '{"kind":"idea","text":"x"}', { "Content-Type": "application/json" }, 400], ["a robot", { kind: "idea", text: "x" }, { "User-Agent": "Googlebot/2.1" }, 403]]) assert.equal((await send(fields, headers)).status, status, what);
  let all = await bank();
  assert.deepEqual(Object.keys(all), ["New (3)"]); assert.deepEqual(all["New (3)"].map((m) => m.can), ["planned,done", "planned,done", "planned,done"]);
  assert.ok(all["New (3)"][0].about.startsWith("An idea · "), "the newest comes first"); assert.equal(all["New (3)"][2].text, "Rhodes Scholarship: the &#60;b&#62;date&#60;/b&#62; is &#34;old&#34; &#38; wrong.\nPlease look.", "what people write is shown as text and never run");
  pass("people's words are kept, and robots, other sites and anything odd are refused");

  for (let i = 0; i < 5; i++) assert.equal((await send({ kind: "idea", text: `again ${i}` }, { "X-Forwarded-For": "203.0.113.7" })).status, 204);
  assert.equal((await send({ kind: "idea", text: "again" }, { "X-Forwarded-For": "203.0.113.7" })).status, 429); assert.equal((await send({ kind: "idea", text: "from someone else" }, { "X-Forwarded-For": "203.0.113.8" })).status, 204);
  pass("one address can send five messages in 10 minutes, and nobody else has to wait");

  // What is saved, and that it is saved at once: the server is stopped without a chance to tidy up.
  await stop(server, "SIGKILL");
  const file = path.join(folder, "feedback.json"), saved = readFileSync(file, "utf8"), { messages } = JSON.parse(saved);
  assert.equal(messages.length, 9); assert.deepEqual(Object.keys(messages[0]).sort(), ["day", "id", "kind", "state", "text"]); assert.equal(messages[0].day, today);
  for (const secret of ["203.0.113", "198.51.100", "127.0.0.1", "Mozilla"]) assert.ok(!saved.includes(secret), `the saved file must not hold "${secret}"`);
  assert.equal(statSync(file).mode & 0o077, 0, "only the server can read it");
  server = await start({ STATE_DIR: folder }); assert.equal((await bank())["New (9)"].length, 9);
  pass("a message is saved at once, with the day and nothing about who sent it");

  // What the owner can do.
  all = await bank(); const [first] = all["New (9)"].slice(-1), second = all["New (9)"].at(-2);
  let done = await act({ do: "planned", id: first.id }); assert.deepEqual([done.status, done.headers.get("location")], [303, "/feedback/private"]); await act({ do: "done", id: second.id });
  assert.equal((await act({ do: "delete", id: first.id })).status, 400, "only what is done can be deleted");
  all = await bank(); assert.deepEqual(Object.keys(all), ["New (7)", "Planned (1)", "Done (1)"]); assert.deepEqual([all["Planned (1)"][0].id, all["Planned (1)"][0].can, all["Done (1)"][0].can], [first.id, "done,new", "new,delete"]);
  await act({ do: "new", id: second.id }); assert.deepEqual(Object.keys(await bank()), ["New (8)", "Planned (1)"]);
  await act({ do: "done", id: first.id }); await act({ do: "delete", id: first.id }); all = await bank(); assert.deepEqual(Object.keys(all), ["New (8)"]);
  await act({ do: "add", kind: "idea", text: "=HYPERLINK(\"https://example.org\") from WhatsApp" }); all = await bank(); assert.match(all["New (9)"][0].about, /^An idea · .* · Added by you$/);
  for (const [what, fields, headers] of [["another site", { do: "done", id: second.id }, { Origin: "https://example.org" }], ["nothing to do", { id: second.id }, {}], ["a made-up step", { do: "constructor", id: second.id }, {}], ["an empty note", { do: "add", kind: "idea", text: " " }, {}]]) assert.equal((await act(fields, headers)).status, 400, what);
  assert.deepEqual(await bank(), all, "and those change nothing");
  const numbers = await (await fetch(`${base}/numbers/private`, { headers: key(PASSWORD) })).text(); assert.match(numbers, /<a href="\/feedback\/private">Read the feedback<\/a> \(9 new\)/);
  pass("the owner can plan, finish, delete and add, and another site cannot do it for them");

  const sheet = await open(".csv"), csv = await sheet.text(), lines = csv.replace(/^\ufeff/, "").split("\r\n");
  assert.match(sheet.headers.get("content-type"), /^text\/csv/); assert.match(sheet.headers.get("content-disposition"), /attachment; filename="hebanam-feedback\.csv"/);
  assert.equal(lines[0], '"Day","About","Status","What they said"'); assert.equal(lines[1], `"${today}","An idea","New","'=HYPERLINK(""https://example.org"") from WhatsApp"`, "a formula stays text"); assert.equal(lines.length, 11);
  pass("the same list opens as a spreadsheet, and nothing in it can run");

  // Who can read it.
  for (const address of ["", ".csv"]) { const shut = await open(address, undefined, { Authorization: "" }); assert.deepEqual([shut.status, shut.headers.get("www-authenticate"), shut.headers.get("cache-control")], [401, 'Basic realm="Hebanam numbers", charset="UTF-8"', "no-store"]); assert.ok(!/WhatsApp/.test(await shut.text())); assert.equal((await open(address, "wrong")).status, 401); }
  assert.equal((await act({ do: "add", kind: "idea", text: "x" }, key("wrong"))).status, 401); assert.equal((await bank())["New (9)"].length, 9);
  const good = await open(); assert.deepEqual([good.headers.get("cache-control"), good.headers.get("x-robots-tag")], ["no-store", "noindex"]); assert.match(good.headers.get("content-security-policy"), /default-src 'none'.*form-action 'self'/);
  for (let i = 0; i < 20; i++) await (i % 2 ? open("", "guess", { "X-Forwarded-For": "203.0.113.9" }) : fetch(`${base}/numbers/private`, { headers: { ...key("guess"), "X-Forwarded-For": "203.0.113.9" } }));
  assert.equal((await open("", PASSWORD, { "X-Forwarded-For": "203.0.113.9" })).status, 429, "guesses on both pages count together"); assert.equal((await open("", PASSWORD, { "X-Forwarded-For": "203.0.113.10" })).status, 200);
  await stop(server);
  pass("only the owner can read it, and guessing is stopped");

  // Things that go wrong.
  writeFileSync(file, '{"messages":['); server = await start({ STATE_DIR: folder }); assert.deepEqual(await bank(), {}); assert.match(await (await open()).text(), /Nothing yet\./); assert.ok(readdirSync(folder).some((f) => f.startsWith("feedback.json.damaged-")), "a damaged file is put aside, not lost"); assert.match(server.log, /is damaged/); await stop(server);
  server = await start({}); assert.match(await (await open()).text(), /not being saved/); assert.equal((await send({ kind: "idea", text: "still works" })).status, 204); await stop(server);
  server = await start({ NUMBERS_PASSWORD: "short" }); assert.equal((await open("", "short")).status, 503); assert.equal((await send({ kind: "idea", text: "still works" })).status, 204); await stop(server);
  writeFileSync(file, JSON.stringify({ messages: Array.from({ length: MAX_MESSAGES }, (_, i) => ({ id: String(i), day: today, kind: "idea", state: "done", text: "x" })) })); server = await start({ STATE_DIR: folder });
  assert.equal((await send({ kind: "idea", text: "one more" })).status, 503); assert.match(await (await open()).text(), /This is full/); await act({ do: "delete", id: "0" }); assert.equal((await send({ kind: "idea", text: "one more" })).status, 204); await stop(server);
  const alone = new Feedback(); assert.equal(alone.add("idea", "x"), true); assert.equal(alone.saved, false);
  pass("a damaged file, no disk, no password or a full bank is said plainly, and the server still runs");
  console.log("\nAll feedback tests passed.");
} finally {
  for (const child of running) child.kill("SIGKILL");
  rmSync(tmp, { recursive: true, force: true });
}
