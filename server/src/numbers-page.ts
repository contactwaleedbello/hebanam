import type { RequestHandler } from "express";
import type { HebanamAuthProvider } from "./auth.js";
import type { Feedback } from "./feedback.js";
import { limiter } from "./limiter.js";
import { ASSISTANTS, FROM_PAGES, type Numbers } from "./numbers.js";
import { page } from "./private.js";

export const NAMES: Record<string, string> = { claude: "Claude", chatgpt: "ChatGPT", gemini: "Gemini", "claude-code": "Claude Code", cursor: "Cursor", other: "Other" };
const RELEASES = "https://api.github.com/repos/contactwaleedbello/hebanam/releases?per_page=100";

/** Takes one word from one of our own pages. It always answers the same, so it tells nobody what was counted. */
export function countFromPages(numbers: Numbers, origin: string): RequestHandler {
  const limit = limiter(120);
  return async (req, res) => {
    let word = "";
    const size = Number(req.headers["content-length"]);
    if (size > 0 && size <= 40) for await (const chunk of req) word += chunk;
    const person = !/bot|crawl|spider|headless|preview|monitor/i.test(req.headers["user-agent"] ?? "bot");
    if (person && req.headers.origin === origin && FROM_PAGES.has(word) && !limit.over(req)) {
      limit.spend(req);
      numbers.add(word);
    }
    res.sendStatus(204);
  };
}

const cell = (n: number | string) => `<td>${typeof n === "number" ? n.toLocaleString("en-GB") : n}</td>`;

const SPANS = [1, 7, 30, Infinity];
export const row = (label: string, count: (days: number) => number, inner = false) => `<tr${inner ? ' class="inner"' : ""}><th scope="row">${label}</th>${SPANS.map((d) => cell(count(d))).join("")}</tr>`;
export const table = (heading: string, rows: string) => `<h2>${heading}</h2><div class="wide" tabindex="0" role="region" aria-label="${heading}"><table><thead><tr><td></td><th scope="col">Today</th><th scope="col">7 days</th><th scope="col">30 days</th><th scope="col">All time</th></tr></thead><tbody>${rows}</tbody></table></div>`;

/** The Claude Desktop file is downloaded from GitHub, which keeps its own count. Asked for at most once an hour. */
export const downloads = (() => {
  let known: { n?: number; at: number } | undefined;
  return async (): Promise<number | undefined> => {
    if (known && Date.now() - known.at < 60 * 60 * 1000) return known.n;
    try {
      const answer = await fetch(RELEASES, { headers: { "User-Agent": "hebanam" }, signal: AbortSignal.timeout(3_000) });
      const releases = (await answer.json()) as { assets: { download_count: number }[] }[];
      known = { n: releases.flatMap((r) => r.assets).reduce((sum, a) => sum + a.download_count, 0), at: Date.now() };
    } catch {
      known = { n: known?.n, at: Date.now() }; // GitHub did not answer: show the last count, or none, and try again in an hour
    }
    return known.n;
  };
})();

/** The owner's numbers. They have more than the public page: how assistants are used, and what finds nothing. */
export function numbersPage(numbers: Numbers, provider: HebanamAuthProvider, feedback: Feedback): RequestHandler {
  return async (_req, res) => {
    const of = (label: string, name: string, inner = false) => row(label, (d) => numbers.total(name, d), inner);
    const each = (prefix: string, ids: readonly string[]) => ids.filter((id) => numbers.total(`${prefix}:${id}`)).map((id) => of(NAMES[id], `${prefix}:${id}`, true)).join("");
    const files = await downloads();
    const daily = Array.from({ length: 14 }, (_, ago) => {
      const date = new Date(Date.now() - ago * 86_400_000).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
      return `<tr><th scope="row">${date}</th>${["visit", "copy", "search", "answer:search"].map((name) => cell(numbers.on(ago, name))).join("")}</tr>`;
    }).join("");

    res.send(page("Numbers", `<h1>Numbers</h1>
<p>Counting since ${new Date(numbers.since).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}.${numbers.saved ? "" : " <strong>These are not being saved. A restart will empty them.</strong>"}</p>
<p><a href="/feedback/private">Read the feedback</a>${feedback.with("new").length ? ` (${feedback.with("new").length} new)` : ""}</p>
${table("Assistants", [
  row("In use", (d) => (d === Infinity ? numbers.total("used") : provider.inUse(d))),
  of("Came back another day", "used-again"),
  of("Matches for a person", "answer:match"),
  of("Matches with nothing that fits", "answer:match-none"),
  of("Searches", "answer:search"),
  of("Searches with no match", "answer:search-none"),
  of("Listings read", "answer:details"),
  of("Tips given", "answer:tips"),
  of("Connections", "connect") + each("connect", [...ASSISTANTS, "other"]),
].join(""))}
${table("Website", [
  of("Visits", "visit"),
  of("New visitors", "new"),
  of("Came back another day", "returned"),
  of("Copied the link", "copy"),
  of("Opened an assistant", "open") + each("open", ASSISTANTS),
  of("Searches", "search"),
  of("Searches with no full match", "search-none"),
  of("Used a CV", "read-cv"),
  of("Used a website", "read-site"),
  of("Finished the five questions", "matched"),
  of("Went on to a listing's own page", "official"),
].join(""))}
<p>Claude Desktop file: ${files === undefined ? "GitHub did not answer" : `${files.toLocaleString("en-GB")} downloads`}.</p>
<h2>Last 14 days</h2><div class="wide" tabindex="0" role="region" aria-label="Last 14 days"><table><thead><tr><td></td><th scope="col">Visits</th><th scope="col">Copies</th><th scope="col">Searches</th><th scope="col">Assistant searches</th></tr></thead><tbody>${daily}</tbody></table></div>
<p>A visit is one browser on one day. One person with a phone and a laptop counts twice. Someone who reconnects an assistant counts as a new connection. Days change at midnight UTC.</p>`));
  };
}
