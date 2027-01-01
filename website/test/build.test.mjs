// Builds the site from changed copies of the listings. A broken file must stop the build with a clear reason,
// and an unusual listing must be shown honestly. Run with `npm test`. It needs no browser. check.cjs tests the finished site.
import { strict as assert } from "node:assert";
import { execFile } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, test } from "node:test";
import { copy, fill } from "../lib/copy.mjs";

const repo = fileURLToPath(new URL("../../", import.meta.url)), json = (file) => JSON.parse(readFileSync(join(repo, file), "utf8"));
const plain = (html) => html.replace(/<(style|script)[\s\S]*?<\/\1>/g, " ").replace(/<!-- -->/g, "").replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/\s+/g, " ");

async function build(change, use) {
  const dir = mkdtempSync(join(tmpdir(), "hebanam-site-"));
  try {
    for (const part of ["data", "website"]) cpSync(join(repo, part), join(dir, part), { recursive: true, verbatimSymlinks: true, filter: (f) => !/website\/(out|\.next)$/.test(f) });
    const file = join(dir, "data/opportunities.json"), data = JSON.parse(readFileSync(file, "utf8")), text = change(data);
    writeFileSync(file, typeof text === "string" ? text : JSON.stringify(data));
    const result = await new Promise((done) => execFile("npm", ["run", "build"], { cwd: join(dir, "website"), maxBuffer: 1e8 }, (error, out, err) => done({ failed: !!error, log: out + err })));
    return use({ ...result, read: (page) => readFileSync(join(dir, "website/out", page, "index.html"), "utf8"), has: (page) => existsSync(join(dir, "website/out", page)) });
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

describe("the build", { concurrency: 3 }, () => {
  for (const [what, change, reason] of [
    ["cannot be read", () => '{"opportunities": [', /opportunities\.json cannot be read/],
    ["has no listings", (d) => { d.opportunities = []; }, /has no listings/],
    ["has no date", (d) => { d.updated_at = "soon"; }, /has no date in updated_at/],
    ["has a listing with no title", (d) => { d.opportunities[3].title = " "; }, /with no title/],
    ["has an unsafe link", (d) => { d.opportunities[3].application_link = "javascript:alert(1)"; }, /a link that is not a web address/],
    ["has an id that is not safe in an address", (d) => { d.opportunities[3].id = "../up"; }, /an id that cannot be used/],
    ["has the same id twice", (d) => { d.opportunities[3].id = d.opportunities[4].id; }, /two listings with the id/],
    ["has a type nobody has named", (d) => { d.opportunities[3].type = "prize"; }, /a type the site does not know/],
    ["says something odd about research", (d) => { d.opportunities[3].fit = { research: "yes" }; }, /a "fit" the site does not know \(research\)/],
    ["opens on a day that does not exist", (d) => { d.opportunities[3].opens = "2027-02-30"; }, /an opening date that is not a day or a month/],
    ["opens in a year and no month", (d) => { d.opportunities[3].opens = "2027"; }, /an opening date that is not a day or a month/],
    ["opens after it closes", (d) => { Object.assign(d.opportunities[3], { opens: "2027-05-01", deadline: "2027-04-01" }); }, /an opening date after its deadline/],
    ["lets a place that nobody knows lead", (d) => { d.opportunities[3].fit = { lead: ["Europe Union"] }; }, /a "fit" the site does not know \(Europe Union\)/],
    ["has an event in no country", (d) => { d.opportunities[3].event = { starts: "2027-05-01", place: "Nairobi" }; }, /an event with dates, a place or a cost/],
    ["has an event that is nowhere", (d) => { d.opportunities[3].event = { starts: "2027-05-01" }; }, /an event with dates, a place or a cost/],
    ["has an event that ends before it starts", (d) => { d.opportunities[3].event = { starts: "2027-05-01", ends: "2027-04-01", online: true }; }, /an event with dates, a place or a cost/],
    ["takes people after the event", (d) => { Object.assign(d.opportunities[3], { deadline: "2027-05-09", event: { starts: "2027-05-01", ends: "2027-05-02", online: true } }); }, /an event with dates, a place or a cost/],
    ["names a place nobody can choose", (d) => { d.opportunities[3].fit = { where: ["Nigera"] }; }, /a "fit" the site does not know \(Nigera\)/],
  ]) test(`stops with a clear reason when the data ${what}`, () => build(change, (r) => { assert.ok(r.failed, "the build passed"); assert.match(r.log, reason); }));

  test("shows unusual listings honestly", () => {
    const later = new Date(Date.now() + 40 * 864e5).toISOString().slice(0, 10), today = new Date().toISOString().slice(0, 10), tomorrow = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
    const review = { reviewer: "A", date: today, source: "https://example.org/", fields: ["funding_amount", "deadline", "eligibility"] };
    const extra = {
      checked: { review }, "odd-check": { review: { ...review, source: "x" } }, rolling: { deadline: null, rolling: true }, damaged: { deadline: "soon", funding_amount: { a: 1 } },
      "closed-early": { status: "closed" }, upcoming: { status: "upcoming" }, waiting: { status: "upcoming", deadline: null },
      "opens-day": { status: "upcoming", opens: tomorrow }, "opens-today": { status: "upcoming", opens: today }, "opens-month": { status: "upcoming", opens: later.slice(0, 7), deadline: null }, "opens-now": { status: "upcoming", opens: today.slice(0, 7), deadline: null }, unclear: { scope: "unknown", organization: "" }, region: { scope: "unknown", region: "Two regions" }, total: { funding_amount: "~$9,000 in total (estimated)" },
      fair: { type: "event", deadline: null, funding_amount: null, event: { starts: "2099-02-28", ends: "2099-03-03", place: "Kigali, Rwanda", cost: "$5" } }, talk: { type: "seminar", deadline: null, funding_amount: null, event: { starts: "2099-02-08", online: true, cost: "Free" } },
      both: { type: "event", funding_amount: null, event: { starts: "2099-02-08", ends: "2099-02-10", place: "Lomé, Togo", online: true } }, trip: { type: "event", funding_amount: "Flights", event: { starts: "2099-12-30", ends: "2100-01-02", place: "Lomé, Togo" } }, ended: { type: "event", deadline: null, event: { starts: "2026-01-05", online: true } },
      codes: { title: 'Odd &ndash; <img src=x onerror="hit()"> &amp; co', description: `Kept. [Read More] The post ${"A long title ".repeat(20)}first appeared on Example Feed.` }, private: { added_by: "local-mcp-user" },
    };
    return build((d) => {
      const blank = { ...d.opportunities[0], tips: [], theme: [], eligibility: [], tags: [], description: "Example.", country: null, region: null, scope: "global", status: "active", added_by: null, deadline: later, funding_amount: "£5", rolling: false };
      delete blank.review; delete blank.official_check;
      d.opportunities.push(...Object.entries(extra).map(([id, more]) => ({ ...blank, id: `x-${id}`, title: `Example ${id}`, ...more })));
    }, (r) => {
      assert.ok(!r.failed, r.log.slice(-900));
      const record = (id) => plain(r.read(`opportunity/x-${id}`)), browse = r.read("browse"), row = (id) => plain(browse.split('<li class="row"').find((x) => x.includes(`href="/opportunity/x-${id}/"`)).replace(/^[^>]*>/, ""));
      const date = new Date(today).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).replace("Sept", "Sep");
      const short = (day) => new Date(day).toLocaleDateString("en-GB", { day: day.length > 7 ? "numeric" : undefined, month: "short", year: "numeric", timeZone: "UTC" }).replace("Sept", "Sep");
      for (const [id, inRow, inRecord = inRow] of [
        ["checked", [fill(copy.checked, { date })], [fill(copy.checkedByPerson, { date })]], ["odd-check", [], [copy.unchecked]], ["rolling", [copy.rolling]], ["damaged", [copy.unclear]], ["closed-early", [copy.closed]],
        ["upcoming", [], [copy.upcoming]], ["waiting", [copy.notOpen]], ["opens-day", [fill(copy.opens, { date: short(tomorrow) }), fill(copy.closes, { date: short(later) })], [`${copy.opening} ${short(tomorrow)}`, `${copy.deadline} ${short(later)}`]], ["opens-today", [short(later)]], ["opens-month", [fill(copy.opens, { date: short(later.slice(0, 7)) })], [`${copy.opening} ${short(later.slice(0, 7))}`, copy.noDeadline]], ["opens-now", [copy.maybeOpen], [copy.noDeadline, copy.upcoming]], ["region", [], ["Where Two regions"]], ["total", ["~$9,000 in total (estimated)"]], ["codes", ['Odd – <img src=x onerror="hit()"> & co'], ["Kept."]],
        ["fair", ["28 Feb – 3 Mar 2099", "Kigali, Rwanda", fill(copy.costs, { cost: "$5" }), copy.noDeadline], [`${copy.when} 28 Feb – 3 Mar 2099`, `${copy.where} Kigali, Rwanda`, `${copy.cost} $5`, copy.calendar]],
        ["talk", ["8 Feb 2099", copy.online, copy.free]], ["both", ["8–10 Feb 2099", fill(copy.orOnline, { place: "Lomé, Togo" }), copy.noCost, short(later)]], ["trip", ["30 Dec 2099 – 2 Jan 2100", "Flights"], [`${copy.amount} Flights`]], ["ended", [copy.closed]],
      ]) { for (const want of inRow) assert.ok(row(id).includes(want), `the ${id} row lacks "${want}": ${row(id)}`); for (const want of inRecord) assert.ok(record(id).includes(want), `the ${id} page lacks "${want}"`); }
      for (const id of ["odd-check", "rolling", "damaged"]) assert.ok(!/Checked|matched the official/.test(row(id) + record(id)), `${id} must not look checked`);
      assert.ok(!record("unclear").includes(` ${copy.where} `) && !record("checked").includes(copy.upcoming), "a page says only what its listing says");
      assert.ok(!record("fair").includes(copy.amount) && !record("trip").includes(` ${copy.cost} `) && !row("fair").includes(copy.noAmount), "a cost is not an amount that people get");
      const saves = (id) => new URL(r.read(`opportunity/x-${id}`).match(/https:\/\/calendar\.google\.com[^"]+/)[0].replaceAll("&amp;", "&")).searchParams;
      assert.deepEqual(["text", "dates", "location"].map((x) => saves("fair").get(x)), ["Example fair", "20990228/20990304", "Kigali, Rwanda"], "an event is saved on its own days");
      assert.ok(saves("both").get("text") === `${copy.register}: Example both` && saves("both").get("dates").startsWith(later.replaceAll("-", "")), "and on its deadline, when it has one");
      for (const text of [row("codes"), record("codes")]) assert.ok(!/Read More|Example Feed/.test(text), "a collection source is named");
      const total = json("data/opportunities.json").opportunities.filter((o) => o.status !== "closed" && !((o.deadline ?? o.event?.ends ?? o.event?.starts) < today)).length + Object.keys(extra).length - 3; // all but the private one and the two closed ones
      assert.ok(plain(r.read("")).includes(copy.lede.join(total)), `the homepage must count the ${total} listings that have not closed`);
      assert.ok(!browse.includes("<img src=x"), "a title was read as code");
      assert.ok(!browse.includes("Example private") && !r.has("opportunity/x-private"), "a private listing was published");
    });
  });
});

test("the site and the connector agree on what a person has checked", async () => {
  process.chdir(join(repo, "website"));
  const { checkOf } = await import("../lib/register.js"), { hasReviewerEvidence } = await import("../../server/src/review.ts");
  const good = { reviewer: "A", date: "2026-12-20", source: "https://example.org/", fields: ["funding_amount", "deadline", "eligibility"] };
  assert.equal(checkOf({ review: good }).by, "person");
  for (const review of [{}, good, { ...good, reviewer: " " }, { ...good, reviewer: 7 }, { ...good, date: "2026-02-31" }, { ...good, date: "20 Dec" }, { ...good, source: "x" }, { ...good, source: "ftp://a.b" }, { ...good, source: "https://u:p@a.b" }, { ...good, source: undefined }, { ...good, fields: ["deadline"] }, { ...good, fields: "deadline" }])
    assert.equal(checkOf({ review }).by === "person", hasReviewerEvidence(review), JSON.stringify(review));
});

test("each example on the homepage names listings that exist, and has one to show", () => {
  const listings = json("data/opportunities.json").opportunities, today = new Date().toISOString().slice(0, 10);
  for (const [what, ids] of [...copy.questions.map((q) => [q.ask, q.finds]), ["the cards beside Browse", copy.deck]]) {
    const found = ids.map((id) => listings.find((o) => o.id === id) ?? assert.fail(`${what}: no listing has the id ${id}`));
    assert.ok(found.some((o) => o.status !== "closed" && !(o.deadline < today)), `${what}: every listing has closed`);
    assert.equal(new Set(ids).size, ids.length, `${what}: a listing is there twice`);
  }
});
