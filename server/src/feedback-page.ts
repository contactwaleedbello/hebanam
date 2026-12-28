import type { Request, RequestHandler } from "express";
import { isKind, isState, KINDS, MAX_TEXT, STATES, type Feedback, type Message, type State } from "./feedback.js";
import { limiter } from "./limiter.js";
import { page } from "./private.js";

// A form writes one letter as up to 9 bytes, such as "%E1%BA%B9".
const MAX_FORM = MAX_TEXT * 9 + 200;

/** What a form sent. Undefined when it is too big, or did not come from one of our own pages. */
async function formFrom(req: Request, origin: string): Promise<URLSearchParams | undefined> {
  const size = Number(req.headers["content-length"]);
  if (req.headers.origin !== origin || !/^application\/x-www-form-urlencoded/i.test(req.headers["content-type"] ?? "") || !(size > 0 && size <= MAX_FORM)) return;
  const parts: Buffer[] = [];
  for await (const chunk of req) parts.push(chunk as Buffer);
  return new URLSearchParams(Buffer.concat(parts).toString());
}

/** POST /feedback, from our own pages only. Without scripts the browser sends the form itself, and is shown the thanks. */
export function takeFeedback(feedback: Feedback, origin: string): RequestHandler {
  const limit = limiter(5);
  return async (req, res) => {
    res.set("Cache-Control", "no-store");
    if (/bot|crawl|spider|headless|preview|monitor/i.test(req.headers["user-agent"] ?? "bot")) return void res.sendStatus(403);
    const form = await formFrom(req, origin), kind = form?.get("kind");
    if (!isKind(kind)) return void res.sendStatus(400);
    if (limit.over(req)) return void res.sendStatus(429);
    if (feedback.full) return void res.sendStatus(503);
    if (!feedback.add(kind, form?.get("text") ?? "")) return void res.sendStatus(400);
    limit.spend(req);
    if (/\btext\/html\b/.test(req.headers.accept ?? "")) res.redirect(303, "/feedback/#thanks");
    else res.sendStatus(204);
  };
}

const safe = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const date = (day: string) => new Date(day).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const button = (value: string, label: string) => `<button name="do" value="${value}">${label}</button>`;
// Only what is done can be deleted, so one wrong press loses nothing.
const NEXT: Record<State, string> = { new: button("planned", "Plan it") + button("done", "Done"), planned: button("done", "Done") + button("new", "Back to new"), done: button("new", "Back to new") + button("delete", "Delete") };
const item = (m: Message) => `<li><p>${KINDS[m.kind]} · ${date(m.day)}${m.by ? " · Added by you" : ""}</p><p class="text">${safe(m.text)}</p><form method="post"><input type="hidden" name="id" value="${safe(m.id)}">${NEXT[m.state]}</form></li>`;

/** The feedback bank: what people sent, and what the owner added. */
export function feedbackPage(feedback: Feedback): RequestHandler {
  return (_req, res) => {
    const some = (Object.keys(STATES) as State[]).map((state) => ({ state, messages: feedback.with(state) })).filter(({ messages }) => messages.length);
    res.send(page("Feedback", `<h1>Feedback</h1>
${feedback.saved ? "" : "<p><strong>This is not being saved. A restart will empty it.</strong></p>"}${feedback.full ? "<p><strong>This is full, so nobody can send more. Download it, then delete what is done.</strong></p>" : ""}
<p><a href="/numbers/private">Numbers</a>${some.length ? ' · <a href="/feedback/private.csv">Download as a spreadsheet</a>' : ""}</p>
<details class="add"><summary>Add what someone told you</summary><form method="post"><label for="kind">What is it about?</label><select id="kind" name="kind">${Object.entries(KINDS).map(([kind, label]) => `<option value="${kind}">${label}</option>`).join("")}</select><label for="text">What did they say? Leave out their name.</label><textarea id="text" name="text" maxlength="${MAX_TEXT}" required></textarea>${button("add", "Add")}</form></details>
${some.map(({ state, messages }) => { const list = `<ul class="said">${messages.map(item).join("")}</ul>`, heading = `${STATES[state]} (${messages.length})`; return state === "done" ? `<details><summary>${heading}</summary>${list}</details>` : `<h2>${heading}</h2>${list}`; }).join("\n") || "<p>Nothing yet.</p>"}`));
  };
}

/** Moves, deletes or adds a message, then shows the page again. */
export function manageFeedback(feedback: Feedback, origin: string): RequestHandler {
  return async (req, res) => {
    const form = await formFrom(req, origin), what = form?.get("do"), id = form?.get("id") ?? "", kind = form?.get("kind");
    if (what === "add" && isKind(kind) && feedback.add(kind, form?.get("text") ?? "", "owner")) { /* added */ }
    else if (what === "delete" && feedback.with("done").some((m) => m.id === id)) feedback.remove(id);
    else if (isState(what)) feedback.move(id, what);
    else return void res.status(400).send(page("Feedback", '<h1>That did not work</h1><p><a href="/feedback/private">Go back to the feedback</a></p>'));
    res.redirect(303, "/feedback/private");
  };
}

/** The same, as a file for a spreadsheet. A cell that starts like a formula gets a mark in front, so it stays text. */
export function feedbackSheet(feedback: Feedback): RequestHandler {
  const cell = (text: string) => `"${(/^[=+\-@]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
  return (_req, res) => {
    const rows = [["Day", "About", "Status", "What they said"], ...feedback.with().map((m) => [m.day, KINDS[m.kind], STATES[m.state], m.text])];
    res.type("csv").set("Content-Disposition", 'attachment; filename="hebanam-feedback.csv"').send(`\ufeff${rows.map((r) => r.map(cell).join(",")).join("\r\n")}\r\n`);
  };
}
