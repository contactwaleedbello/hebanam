// Tests what a search finds: it reads a phrase as a person means it, and says so when nothing has all of it.
// Run: npm run build && node find-test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { asWords, ideasIn, lookUp, understand } from "./build/find.js";
import { GROUPS, PLACES } from "./build/fit.js";
import { forMatching } from "./build/listing.js";
import { searchOpportunities } from "./build/search.js";

const pass = (what) => console.log(`ok - ${what}`), day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), WHERE = { places: PLACES, groups: GROUPS };
// Searches of the real listings run as if it were this day, when every listing they name was open. A passed deadline then fails nothing.
const CHECKED_ON = Date.parse("2027-01-01T12:00:00Z");
const whenChecked = (run) => { const Now = Date; globalThis.Date = class extends Now { constructor(...given) { super(...(given.length ? given : [CHECKED_ON])); } static now() { return CHECKED_ON; } }; try { run(); } finally { globalThis.Date = Now; } };
const real = JSON.parse(readFileSync(new URL("../data/opportunities.json", import.meta.url))).opportunities;
const listing = (id, fit, more = {}) => ({ id, title: id, type: "grant", organization: id, scope: "unknown", country: null, region: null, theme: [], category: "", description: "", eligibility: [], deadline: null, application_link: "https://example.org/", funding_amount: null, tips: [], tags: [], source: "https://example.org/", added_by: null, added_at: day(0), status: "active", fit, ...more });
const ids = (listings, query, options = {}) => { const { found, sure } = searchOpportunities(listings, { query, ...options }); return { ids: found.map((o) => o.id), sure }; };
const added = (listings, query, options = {}) => searchOpportunities(listings, { query, ...options }).near;
const waiting = (listings, query, options = {}) => searchOpportunities(listings, { query, ...options }).labs; // grants for research that match, and are left out

{
  const means = (query) => understand(query, WHERE).map(({ kind, who, place, to, about, rest }) => [kind?.types[0] ?? "", who, place + (to && ` to ${to}`), about.map((i) => i.name).join("+"), rest.join(" ")].join("|")).join(" or ");
  for (const [query, meant] of Object.entries({
    "grants in health": "grant|||health|", "grants for tfgbv": "grant|||online violence|", "TFGBV": "|||online violence|", "tf-gbv funding": "grant|||online violence|", "technology-facilitated gender-based violence": "|||online violence|",
    "gender based violence": "|||gender violence|", "GBV grants for NGOs in Kenya": "grant|nonprofit|Kenya|gender violence|", "scholarships for Nigerians": "fellowship||Nigeria||", "internships in health": "internship|||health|",
    "climate grants for nonprofits in Côte d'Ivoire": "grant|nonprofit|Côte d'Ivoire|climate|", "funding in the US": "grant||United States||", "help us find grants": "grant||||", "core funding": "|||core costs|", "peace building ethiopia": "||Ethiopia|peace|",
    "women's organisations": "|nonprofit||women|", "youth climate justice": "|||climate+youth|", "Mastercard": "||||mastercard", "small business grants": "grant|business|||",
    "opportunities that come through embassies": "|||embassies|", "High Commission grants in Lesotho": "grant||Lesotho|embassies|", "study in Hungary": "fellowship||Hungary||", "Swiss funding": "grant||Switzerland|| or grant|| to Switzerland||",
  })) assert.equal(means(query), meant, query);
  const from = (query) => { const [{ giver, place }] = understand(query, WHERE); return `${giver}|${place}`; };
  for (const [query, meant] of Object.entries({ "Japanese embassy grants in Kenya": "Japan|Kenya", "us embassy grants": "United States|", "U.S. Embassy grants in Malawi": "United States|Malawi", "embassy of the Netherlands": "Netherlands|", "embassy grants in Kenya": "|Kenya" })) assert.equal(from(query), meant, query);
  pass("a search is read as a kind, an applicant, a place and a subject");

  // Several places or subjects are several searches, and each takes what it lacks from the others.
  const both = "grant||Kenya|health| or grant||Uganda|health|";
  for (const query of ["health grants in Kenya or Uganda", "health grants in Kenya and Uganda", "health grants in Kenya & Uganda", "health grants in Kenya/Uganda", "health grants Kenya Uganda", "Kenya or Uganda health grants", "health grants in Kenya and in Uganda", "health grants for Kenyans and/or Ugandans"]) assert.equal(means(query), both, query);
  for (const [query, meant] of Object.entries({
    "internship at the UN or the African Union": "internship|||united nations| or internship|||african union|", "UN, AU internships": "internship|||united nations| or internship|||african union|", "U.N. internships in Africa": "internship||Africa|united nations|", "university grants": "grant||||university",
    "grants in Kenya, Uganda, and Trinidad and Tobago": "grant||Kenya|| or grant||Uganda|| or grant||Trinidad and Tobago||", "health or education grants in Kenya or Ghana": "grant||Kenya|health| or grant||Kenya|education| or grant||Ghana|health| or grant||Ghana|education|",
    "climate grants in Kenya or health grants in Uganda": "grant||Kenya|climate| or grant||Uganda|health|", "grants or scholarships for women": "grant|||women| or fellowship|||women|", "marine biology scholarships in Kenya or Uganda": "fellowship||Kenya||marine biology or fellowship||Uganda||marine biology",
    "health and education grants": "grant|||health+education|", "or": "||||", "grants in Bosnia and Herzegovina": "grant||Bosnia and Herzegovina||",
    // One place is where the applicant is, and the other is where the money or the course is.
    "scholarships in the UK for Nigerians": "fellowship||Nigeria to United Kingdom||", "UK scholarships for Nigerians": "fellowship||Nigeria to United Kingdom||", "Kenyan students in Germany": "|student|Kenya to Germany||", "scholarships for students from Ghana in China": "fellowship|student|Ghana to China||", "EU grants in Kenya": "grant||Kenya to European Union||", "grants from the US for Kenyan NGOs": "grant|nonprofit|Kenya to United States||", "scholarships for Nigerians in the UK or Canada": "fellowship||Nigeria to United Kingdom|| or fellowship||Nigeria to Canada||", "U.S. funding to Kenya": "grant||Kenya to United States||",
  })) assert.equal(means(query), meant, query);
  assert.deepEqual(understand("Japanese or Swiss embassy grants in Kenya", WHERE).map((ask) => `${ask.giver}|${ask.place}`), ["Japan|Kenya", "Switzerland|Kenya"]); assert.equal(from("Kenya US embassy grants"), "United States|Kenya");
  assert.ok(understand(PLACES.map((p) => p.place).join(" or "), WHERE).length <= 12, "a very long list must not hold up the search");
  pass("a search that names several places or subjects asks about each");
}

{
  const ngo = { who: ["nonprofit"], where: ["Worldwide"] }, student = { who: ["student"], where: ["Worldwide"] }, kenyan = { who: ["nonprofit"], where: ["Kenya"] };
  const set = [listing("japan", kenyan, { organization: "Embassy of Japan" }), listing("swiss", kenyan, { organization: "Embassy of Switzerland" }), listing("mission", kenyan, { organization: "U.S. Mission to Kenya" }), listing("other", ngo), listing("ghana", { ...kenyan, where: ["Ghana"] }, { tags: ["embassy"] })];
  assert.deepEqual(ids(set, "embassy grants in Kenya").ids.slice(0, 3).sort(), ["japan", "mission", "swiss"]); assert.equal(ids(set, "embassy grants in Kenya").sure, true);
  assert.equal(ids(set, "Japanese embassy grants").ids[0], "japan", "the country named is the one that gives"); assert.equal(ids(set, "us embassy grants in Kenya").ids[0], "mission");
  assert.equal(ids(set, "Ghana embassy grants").ids[0], "ghana", "no Ghanaian embassy gives any, so it asks about embassies in Ghana");
  pass("embassies are found by name, by who gives and by where they give");

  const china = listing("China scholarship", { ...student, not_where: ["China"] }, { type: "fellowship" }), anywhere = listing("anywhere", student, { type: "fellowship" }), both = [anywhere, china];
  for (const query of ["scholarships in China", "Chinese scholarships", "study in China"]) assert.equal(ids(both, query).ids[0], "China scholarship", query);
  for (const query of ["scholarships for Chinese students", "scholarships for China"]) assert.deepEqual(ids(both, query).ids, ["anywhere"], query);
  assert.deepEqual(ids([listing("China fund", { ...ngo, not_where: ["China"] })], "grants in China").ids, [], "money for work in a place still has to be open there");
  pass("a search for where to study finds a country's own scholarship");
}

{
  const ngo = { who: ["nonprofit"], where: ["Worldwide"] }, set = [
    listing("clinics", ngo, { theme: ["health"] }), listing("schools", ngo, { theme: ["education"], description: "Grants for schools. Good health is a plus." }),
    listing("lab", { ...ngo, who: ["researcher"], research: true }, { theme: ["health"] }), listing("shelter", ngo, { theme: ["rights"], description: "For groups that end gender-based violence." }),
    listing("kenya", { who: ["nonprofit"], where: ["Kenya"] }, { theme: ["health"] }), listing("ghana", { who: ["nonprofit"], where: ["Ghana"] }, { theme: ["health"] }), listing("not-kenya", { ...ngo, not_where: ["Kenya"] }, { theme: ["health"] }),
    listing("wards", ngo, { theme: ["health"] }),
    listing("shut", ngo, { theme: ["health"], deadline: day(-1) }), listing("course", { who: ["student"], where: ["Worldwide"] }, { type: "fellowship", theme: ["health"] }), listing("intern", { who: ["student"], where: ["Worldwide"] }, { type: "internship", theme: ["health"] }),
  ];
  const health = ids(set, "grants in health"); assert.equal(health.sure, true);
  for (const id of ["clinics", "wards", "kenya", "ghana", "not-kenya"]) assert.ok(health.ids.includes(id), id); for (const id of ["shut", "course", "intern", "schools", "lab"]) assert.ok(!health.ids.includes(id), id);
  assert.equal(waiting(set, "grants in health"), 1, "research money waits, and is counted"); assert.equal(ids(set, "health grants for researchers").ids[0], "lab");
  pass("a subject finds what is about it, and the word \"grants\" alone finds nothing extra");

  const either = ids(set, "health grants in Kenya or Ghana"); assert.deepEqual(either.ids.slice(0, 2).sort(), ["ghana", "kenya"], "what is open in only one of two places still counts"); assert.equal(either.sure, true); const alone = ["Kenya", "Ghana"].map((place) => ids(set, `health grants in ${place}`).ids); assert.ok(either.ids.every((id) => alone.flat().includes(id)), "two places find nothing that neither finds alone"); for (const id of ["clinics", "wards", "not-kenya"]) assert.ok(either.ids.includes(id), id); assert.equal(waiting(set, "health grants in Kenya or Ghana"), 1);
  const abroad = [listing("british", { who: ["student"], where: ["Worldwide"], not_where: ["United Kingdom"] }, { type: "fellowship" }), listing("local", { who: ["student"], where: ["United Kingdom"] }, { type: "fellowship" }), listing("elsewhere", { who: ["student"], where: ["Worldwide"] }, { type: "fellowship" })];
  assert.deepEqual(ids(abroad, "UK scholarships for Nigerians").ids, ["british", "elsewhere"], "one that only British people can win is left out"); assert.equal(added(abroad, "UK scholarships for Nigerians"), 1); assert.deepEqual(ids(abroad.slice(1), "UK scholarships for Nigerians"), { ids: ["elsewhere"], sure: false });
  assert.deepEqual(ids([listing("open", { ...ngo, where: ["Nigeria"] })], "Swiss funding for Nigerian NGOs"), { ids: ["open"], sure: false }, "with no Swiss money, what is open to them comes close");
  // "Swiss grants" may also be money from there. A listing that only mentions a country is not from there.
  const world = { ...ngo, where: ["Worldwide"] }, payers = [listing("world", world), listing("swiss", { ...ngo, where: ["Nigeria"] }, { organization: "Embassy of Switzerland" }), listing("geneva", world, { description: "A Swiss foundation in Geneva." }), listing("mentions", { ...ngo, where: ["Africa"] }, { description: "Not for work in Switzerland or India." }), listing("biolabs", { ...ngo, where: ["Africa"] }, { organization: "New England Labs" })];
  assert.deepEqual(ids(payers, "Swiss grants").ids, ["swiss", "geneva", "world", "mentions"]); for (const query of ["Indian grants", "grants in Switzerland", "England grants"]) assert.ok(["world", "geneva"].includes(ids(payers, query).ids[0]), query);
  assert.deepEqual(understand("Kenyan grants", WHERE).map((ask) => ask.place), ["Kenya"], "Kenyan grants are for Kenyans");
  const there = ids(set, "health grants in Kenya"); assert.equal(there.ids[0], "kenya"); assert.ok(!there.ids.includes("ghana")); assert.ok(!there.ids.includes("not-kenya")); assert.ok(there.ids.includes("clinics"), "what is open worldwide is open there");
  assert.deepEqual(ids(set, "internships").ids, ["intern"]);
  pass("a place leaves out what is not open to people there, and keeps what is open worldwide");

  const closest = ids(set, "grants for tfgbv"); assert.equal(closest.sure, false); assert.equal(closest.ids[0], "shelter", "the nearest subject comes first"); assert.deepEqual(ids(set, "asdfgh"), { ids: [], sure: false });
  assert.deepEqual(ids(set, "internships in marine biology"), { ids: ["intern"], sure: false }, "another internship is close"); assert.deepEqual(ids(set, "grants for volcanoes").ids, [], "any grant at all is not");
  assert.ok(ids(set, "shut", { openOnly: false }).ids.includes("shut")); assert.deepEqual(ids(set, "shut").ids, [], "a closed listing is not offered as open");
  pass("when nothing has all of it, the closest are shown and called that");

  const broad = listing("broad", ngo, { description: "For women.", tags: ["peace", "youth", "climate", "leadership"], deadline: day(5) }), focused = listing("focused", ngo, { description: "For women." });
  assert.deepEqual(ids([broad, focused], "grants for tfgbv").ids, ["focused", "broad"], "of two that come close, the one about fewer other things comes first");
  const online = listing("online", ngo, { description: "Help after online violence." }), named = [...set, online]; assert.deepEqual(ids(named, "grants for tfgbv").ids.slice(0, 2), ["online", "shelter"], "one new listing must not hide the ones that come close"); assert.equal(ids(named, "grants for tfgbv").sure, true);
  assert.equal(added(named, "grants for tfgbv"), ids(named, "grants for tfgbv").ids.length - 1); assert.equal(added(named, "online"), 0, "a name asks for one listing"); assert.equal(added(set, "grants for tfgbv"), 0, "with no match there is nothing to add to");
  const five = Array.from({ length: 5 }, (_, i) => listing(`n${i}`, ngo, { description: "Help after online violence." })); assert.equal(added([...set, ...five], "grants for tfgbv"), 0, "enough matches need no help"); assert.equal(added([...set, ...five.slice(1)], "grants for tfgbv") > 0, true);
  assert.equal(ids([...five.slice(1), ...Array.from({ length: 30 }, (_, i) => listing(`g${i}`, ngo, { description: "Ends domestic violence." }))], "tfgbv").ids.length, 10, "the close ones fill one page, no more");
  assert.ok(!ids([online, { ...set[3], id: "over", status: "closed" }], "tfgbv", { openOnly: false }).ids.includes("over"), "a closed listing is never offered as close");
  pass("when few have all of it, the closest follow them");

  // One difference at a time. The first of each pair must win, though it comes second in the file.
  const health2 = { theme: ["health"] }, wins = (query, better, worse, why) => assert.deepEqual(ids([worse, better], query).ids, [better.id, worse.id], why);
  wins("health grants", listing("ours", ngo, health2), listing("theirs", ngo, { ...health2, added_by: "government", deadline: day(9) }), "Hebanam's own come before a government's");
  wins("health grants", listing("africa", { ...ngo, where: ["Africa"] }, health2), listing("anywhere", ngo, health2), "what people in Africa can apply for comes first"); wins("health grants", listing("anywhere", ngo, health2), listing("france", { ...ngo, where: ["France"] }, health2));
  wins("health grants", listing("open", ngo, health2), listing("waiting", ngo, { ...health2, status: "upcoming" }), "one that nobody can start on yet comes later"); wins("health grants", listing("open", ngo, health2), listing("Health fund", ngo, { ...health2, status: "upcoming" }), "even with a better name");
  wins("health grants for researchers", listing("lab", { who: ["researcher"], where: ["Worldwide"], research: true }, health2), listing("prize", { who: ["researcher"], where: ["Worldwide"] }, health2), "a researcher sees research first");
  assert.equal(ids([listing("Animal health", ngo, { theme: ["food"] }), listing("doctors", ngo, health2)], "health").ids[0], "doctors", "a name does not beat what a grant is about");
  wins("grants for women", listing("fund", { ...ngo, only: ["women"] }), listing("mention", ngo, { description: "Women and men can apply." }), "a fund only for women comes first for women");
  wins("health futures fund", listing("Health Futures Fund", { who: ["researcher"], where: ["France"], research: true }, { type: "other" }), listing("Futures for health fund, a fund", ngo, health2), "a funder's own name wins");
  const near = ids([listing("closed", ngo, { status: "closed", description: "Ends domestic violence." }), listing("far", ngo, health2), listing("women", ngo, { description: "For girls." }), listing("violence", ngo, { description: "Ends domestic violence." })], "tfgbv", { openOnly: false }); assert.deepEqual(near, { ids: ["violence", "women"], sure: false }, "the closest leave out what is closed, and what has nothing to do with it");
  assert.equal(ids([listing("mentions", { who: ["student"], where: ["Worldwide"] }, { description: "Marine biology, with some scholarships." }), listing("course", { who: ["student"], where: ["Worldwide"] }, { type: "fellowship" })], "scholarships in marine biology for women").ids[0], "course", "a scholarship comes before a grant that mentions one");
  assert.deepEqual(ids([listing("schools", ngo, { theme: ["education"] }), listing("both", ngo, { theme: ["education"], description: "Ends domestic violence." })], "tfgbv education").ids, ["both"], "the closest are the closest, not all that share a word");
  pass("what fits better comes first");

  // Money for research is of no use to most nonprofits. However well it fits the words, it is counted and left out, until someone asks for it.
  const lab = (id, more) => listing(id, { who: ["nonprofit", "researcher"], where: ["Worldwide"], research: true }, { ...health2, ...more }), campus = listing("campus", { who: ["researcher"], where: ["Worldwide"] }, health2), clinics = Array.from({ length: 5 }, (_, i) => listing(`c${i}`, { ...ngo, where: ["France"] }, health2)), order = (set, query) => ids(set, query).ids;
  assert.deepEqual(order([lab("Health grants in Africa"), campus, ...clinics], "health").sort(), ["c0", "c1", "c2", "c3", "c4"]); assert.equal(waiting([lab("Health grants in Africa"), campus, ...clinics], "health"), 2, "what only universities can get waits too");
  assert.equal(waiting([lab("a"), lab("b", { status: "closed" }), ...clinics], "health"), 1, "closed ones are not counted"); assert.equal(waiting([lab("a"), ...clinics], "health research"), 0, "nothing waits when someone asks for research"); assert.deepEqual(order([lab("a"), campus, ...clinics], "health research").slice(0, 2).sort(), ["a", "campus"], "the word finds all that waited");
  const mind = { description: "Mental health." }, minds = [lab("Mental health trials", mind), listing("listeners", ngo, { ...health2, ...mind })]; assert.deepEqual(order(minds, "mental health"), ["listeners"], "a subject is not a name"); assert.equal(waiting(minds, "mental health"), 1); assert.deepEqual(order(minds, "mental health trials"), ["Mental health trials"]);
  { const count = (some) => lookUp(some.map((o) => ({ ...forMatching(o), name: asWords(o.title), text: asWords(o.title), about: [], closed: false })), "health", WHERE, day(0)); const both = count([lab("trial"), ...clinics]), alone = count([lab("trial")]); assert.deepEqual([both.open, both.list.length, both.labs.length], [5, 5, 1], "the count leaves them out"); assert.deepEqual([alone.open, alone.list.length, alone.labs.length], [1, 1, 0]); }
  for (const asked of ["health research", "health grants for researchers"]) assert.equal(order([...clinics, lab("trial")], asked)[0], "trial", asked);
  assert.equal(order([...clinics, lab("Healthy Hearts Research Award")], "healthy hearts research award")[0], "Healthy Hearts Research Award", "a grant's own name still finds it");
  assert.equal(order([listing("fellows", { who: ["person", "researcher"], where: ["Worldwide"], research: true }, { ...health2, type: "fellowship" }), listing("other", { who: ["person"], where: ["France"] }, { ...health2, type: "fellowship", status: "upcoming" })], "health fellowships")[0], "fellows", "a research fellowship is for a person, and keeps its place");
  const mix = [lab("Online violence study"), online, listing("close", ngo, { description: "Ends domestic violence." })]; assert.deepEqual(order(mix, "grants for tfgbv"), ["online", "close"], "it does not push down what comes close"); assert.equal(added(mix, "grants for tfgbv"), 1); assert.equal(waiting(mix, "grants for tfgbv"), 1);
  assert.deepEqual(order([mix[0]], "grants for tfgbv"), ["Online violence study"], "alone, it is still found"); assert.equal(waiting([mix[0]], "grants for tfgbv"), 0);
  pass("money for research waits, unless someone asks for it or nothing else fits");

  const work = [listing("a-uganda", { who: ["nonprofit"], where: ["Uganda", "Africa"], work: "Uganda" }, { theme: ["health"] }), listing("b-any", { who: ["nonprofit"], where: ["Africa"] }, { theme: ["health"] })];
  assert.deepEqual(ids(work, "health grants in Kenya").ids, ["b-any", "a-uganda"]); assert.deepEqual(ids(work, "health grants in Uganda").ids, ["a-uganda", "b-any"]);
  pass("work in one country comes first for that country, and lower for the others");

  const usa = { where: ["Worldwide"], not_where: ["United States"] }, study = [listing("a-journalists", { who: ["person"], ...usa }, { type: "fellowship", description: "Travel in the United States." }), listing("b-students", { who: ["student", "researcher"], ...usa }, { type: "fellowship", description: "A degree in the United States." })];
  assert.deepEqual(ids(study, "scholarships in the US for Kenyans").ids, ["b-students", "a-journalists"]); assert.deepEqual(ids(study, "fellowships in the US for Kenyans").ids, ["a-journalists", "b-students"]);
  pass("a scholarship is for study, so a fellowship for people at work comes after it");
}

{
  // What the check of 1 January 2027 found. Each of these showed listings that do not fit, or hid some that do.
  const ngo = { who: ["nonprofit"], where: ["Worldwide"] }, student = { who: ["student"], where: ["Worldwide"] }, course = (id, description, eligibility = []) => listing(id, student, { type: "fellowship", description, eligibility });
  const first = course("first", "Pays for a bachelor's degree."), second = course("second", "A full master's scholarship.", ["A bachelor's degree, or in the last year of one"]), third = course("third", "A paid PhD.", ["A master's degree"]), levels = [third, second, first];
  for (const [query, wanted] of [["undergraduate scholarships", "first"], ["scholarship for bsc", "first"], ["masters scholarships", "second"], ["phd scholarships", "third"]]) { const { found, near, sure } = searchOpportunities(levels, { query }); assert.ok(sure, query); assert.deepEqual(found.slice(0, found.length - near).map((o) => o.id), [wanted], `${query}: a degree that a listing asks for is not the one it pays for`); }
  const aid = listing("aid", ngo, { description: "Emergency help." }), slow = listing("slow", ngo, { description: "Tests new ideas.", eligibility: ["Not for emergency aid"] }), pay = listing("pay", ngo, { eligibility: ["Not only for emergency aid"] });
  assert.deepEqual(ids([slow, aid, pay], "emergency grants").ids.sort(), ["aid", "pay"], "what a listing does not pay for is no match");
  pass("a degree that is needed and a thing that is not paid for are no match");

  const plain = [listing("plain", ngo), listing("Small Grants Fund", ngo), listing("women", { who: ["person"], where: ["Worldwide"] })], all = ids(plain, "grants for NGOs").ids.sort();
  for (const query of ["grants for small NGOs", "grants for local NGOs", "grants for registered NGOs", "small grants for grassroots NGOs"]) { const { ids: some, sure } = ids(plain, query); assert.ok(sure, query); assert.deepEqual([...some].sort(), all, query); }
  assert.equal(ids(plain, "small grants for NGOs").ids[0], "Small Grants Fund", "a name that says it comes first"); assert.deepEqual(ids(plain, "small").ids, ["Small Grants Fund"], "alone, it is a word like any other");
  pass("the size of an organisation hides nothing");

  const campus = listing("campus", ngo, { theme: ["education"], description: "Capacity building for universities." }), rooms = listing("rooms", ngo, { theme: ["education"], description: "Pays for school buildings." });
  for (const query of ["grants to build a school", "funding to build new classrooms", "grants for building community schools"]) { assert.deepEqual(ids([campus, rooms], query).ids[0], "rooms", query); assert.equal(ids([campus], query).sure, false, query); }
  assert.ok(ids([campus], "capacity building").sure); assert.deepEqual(understand("building peace in Ghana", WHERE)[0].about.map((i) => i.name), ["peace"]);
  const contest = listing("contest", student, { description: "Clean water ideas." }), well = listing("well", ngo, { description: "Clean water." });
  { const { found, near } = searchOpportunities([contest, well], { query: "water project funding" }); assert.deepEqual(found.slice(0, found.length - near).map((o) => o.id), ["well"], "a contest for pupils is no grant for a project"); } assert.deepEqual(ids([contest, well], "grants").ids.sort(), ["contest", "well"], "someone who looks through every grant still finds it"); assert.ok(ids([contest], "water grants for students").sure);
  { const grants = [listing("one", ngo, { description: "For orphans." }), listing("course", { who: ["person"], where: ["Worldwide"] }, { type: "seminar", description: "For orphans." })]; assert.deepEqual(ids(grants, "grants for orphans").ids, ["one"], "a course is not close to a grant"); }
  pass("building a school is not capacity building, and only money is close to money");
}

{
  const ngo = { who: ["nonprofit"], where: ["Worldwide"] }, set = [listing("course", { who: ["student"], where: ["Worldwide"] }, { type: "fellowship" }), listing("intern", { who: ["student"], where: ["Worldwide"] }, { type: "internship" }), listing("Grand Begin Fund", ngo, { description: "For former miners." })];
  const meant = (query) => searchOpportunities(set, { query }).meant;
  for (const [typed, read] of Object.entries({
    "schoolarship for nigerians": "scholarship for nigerians", "Scolarships in Kenya": "scholarships in Kenya", intership: "internship", "fellowhsip for women": "fellowship for women", "grnats for NGOs": "grants for NGOs", "scholarship for ghanian students": "scholarship for ghanaian students", "Keyna grants": "kenya grants", "grants in Ugnada": "grants in uganda",
  })) assert.equal(meant(typed), read, typed);
  // A word that is spelled right, that a listing holds or that is only half typed stays as it is.
  for (const typed of ["scholarships for Nigerians", "grants in Niger", "grand", "begin", "former miners", "grants for volcanoes", "pottery", "asdfgh", "bourses pour étudiants au Sénégal", "scholarsh", "Botswana", "Rwandan students", "subvenciones", "Côte d'Ivoire", "UNICEF", "mining", ""]) assert.equal(meant(typed) ?? "", "", typed);
  assert.deepEqual(ids(set, "schoolarship for nigerians"), { ids: ["course"], sure: true }); assert.deepEqual(ids(set, "asdfgh"), { ids: [], sure: false });
  for (const { place } of PLACES) assert.equal(meant(`grants in ${place}`) ?? "", "", place);
  assert.ok(!searchOpportunities([listing("Fund for Commodities", ngo, { status: "closed" }), ...set], { query: "fund for commodities" }).meant, "a closed listing's words are spelled right too");
  for (const o of real) assert.ok(!searchOpportunities(real, { query: o.title }).meant, `${o.title} is spelled as its funder spells it`);
  pass("a misspelled word is put right, and every other word is left alone");
}

whenChecked(() => {
  // The real listings. These are the searches that used to fail. A visitor sees 10 at first.
  const top = (query, n = 10) => ids(real, query).ids.slice(0, n), hits = (query, ...wanted) => { const found = top(query); for (const id of wanted) assert.ok(found.includes(id), `"${query}" should find ${id}, not only ${found}`); };
  hits("grants for tfgbv", "west-african-feminist-fund-urgent-action", "sonke-gender-justice-civil-society-funding-2027", "urgent-action-fund-africa", "front-line-defenders-protection-grants"); hits("gender based violence", "amplifychange-network-grant", "sonke-gender-justice-civil-society-funding-2027"); assert.equal(top("gender based violence research")[0], "svri-early-career-research-fellowships-2027", "research comes first for someone who asks for it");
  hits("grants in health", "medicor-foundation-grants", "beit-trust-grants"); hits("hiv grants in Zambia", "aidsfonds-nawena-hiv-advocacy-grants", "aidsfonds-bridging-fund"); hits("gender based violence malawi", "sonke-gender-justice-civil-society-funding-2027"); hits("scholarships for Zimbabweans", "beit-trust-postgraduate-scholarships-2027"); hits("internships", "who-internship-programme", "unicef-internship-programme", "african-union-internship-programme"); hits("grants for nonprofits in Uganda", "eu-women-and-girls-uganda"); hits("peace building ethiopia", "eu-peace-justice-gender-ethiopia");
  { const some = top("internship at the UN or the African Union", 3).sort(); assert.deepEqual(some, ["african-union-internship-programme", "unicef-internship-programme", "who-internship-programme"]); assert.deepEqual(top("internships at the UN", 2).sort(), some.slice(1)); }
  hits("health grants in Kenya or Uganda", "safaricom-foundation", "world-diabetes-foundation-grants"); hits("grants for ngos in Kenya, Uganda and Tanzania", "safaricom-foundation", "eu-women-and-girls-uganda"); hits("scholarships in the UK for Nigerians", "gates-cambridge-scholarship"); assert.equal(top("scholarships in the US for Kenyans")[0], "fulbright-foreign-student-program"); for (const [query, id] of [["scholarships in the US for Kenyans", "mandela-washington-fellowship"], ["grants for tfgbv", "african-womens-development-fund"]]) assert.ok(!top(query, 50).includes(id), `${id} has closed`); assert.deepEqual(top("Japanese or Swiss embassy grants", 5).sort(), ["japan-embassy-grassroots-grants-botswana-2027", "japan-embassy-grassroots-grants-kenya", "swiss-embassy-small-action-fund-2027", "swiss-embassy-small-projects-cameroon-2027", "swiss-embassy-small-scale-projects-nigeria"]);
  { const { ids: some, sure } = ids(real, "Swiss funding for Nigerian NGOs"); assert.ok(sure); assert.deepEqual(some.slice(0, 3).sort(), ["addax-and-oryx-foundation-grants", "swiss-embassy-small-scale-projects-nigeria", "uefa-foundation-for-children-2027"]); } hits("Swiss foundations", "addax-and-oryx-foundation-grants", "uefa-foundation-for-children-2027"); hits("Danish funding", "wanep-denmark-women-youth-peace-2027");
  // What comes through embassies.
  hits("embassy grants", "canada-fund-for-local-initiatives-2027", "wanep-denmark-women-youth-peace-2027", "new-zealand-high-commission-fund-2027"); hits("embassy grants in Ghana", "wanep-denmark-women-youth-peace-2027", "canada-fund-for-local-initiatives-2027"); hits("scholarships through embassies", "mext-scholarship-embassy-2028", "chinese-government-scholarship-2027", "india-africa-maitri-scholarship-2027");
  for (const [query, id] of Object.entries({ "Canadian embassy grants": "canada-fund-for-local-initiatives-2027", "Swiss embassy": "swiss-embassy-small-projects-cameroon-2027", "High Commission of New Zealand": "new-zealand-high-commission-fund-2027", "Japanese embassy scholarship": "mext-scholarship-embassy-2028", "study in Hungary": "stipendium-hungaricum-2027", "training in India": "india-itec-training", "scholarship in Brunei": "brunei-government-scholarship-2027" })) assert.equal(top(query)[0], id, query);
  for (const query of ["embassy grants in Nigeria", "embassy grants in Kenya"]) assert.ok(!top(query, 50).includes("canada-fund-for-local-initiatives-2027"), "Canada's list does not have that country"); assert.ok(!top("scholarships for Kenyans", 50).includes("chinese-government-scholarship-2027"), "Kenya's round has closed");
  // Asia, and its parts under any of their names. People who name no place still see what Africans can apply for first.
  hits("grants in Southeast Asia", "30x30-southeast-asia-ocean-fund", "eyaa-local-partners-2027"); assert.deepEqual(top("grants for ngos in ASEAN"), top("grants for ngos in south-east Asia")); hits("youth volunteering in Southeast Asia", "eyaa-youth-volunteers-2027"); hits("scholarships for South Asians", "adb-japan-scholarship-program"); hits("scholarships for Kenyans", "taiwanicdf-scholarship-2027", "joint-japan-world-bank-scholarship-2027"); hits("grants for artists in Nigeria", "prince-claus-seed-award-2027"); hits("internships in Asia", "adb-internship-program-2027"); hits("ocean conservation grants Indonesia", "30x30-southeast-asia-ocean-fund");
  assert.ok(!top("scholarships for Nigerians").includes("taiwanicdf-scholarship-2027"), "Taiwan's scholarship is not open to Nigerians");
  { const open = (o) => (o.fit?.where ?? []).some((p) => p === "Worldwide" || /Africa/.test(p) || GROUPS.Africa.includes(p)) || o.scope === "global" || o.scope === "africa"; for (const query of ["scholarships", "youth grants", "grants for climate", "grants for ngos"]) assert.ok(top(query, 5).every((id) => open(real.find((o) => o.id === id))), `"${query}" should start with what Africans can apply for`); }
  for (const { place } of PLACES.filter((p) => p.groups.includes("Africa"))) assert.ok(ids(real, `grants for nonprofits in ${place}`).ids.length > 5, place);
  for (const o of real) { const found = ids(real, o.title, { openOnly: false }).ids.slice(0, 3); assert.ok(found.includes(o.id) || found.some((id) => real.find((x) => x.id === id).title === o.title), `its own title should find ${o.id}, not ${found}`); }
  // The questions of the check on 1 January 2027.
  { const names = (query) => ids(real, query).ids; for (const id of ["erasmus-mundus-joint-masters-scholarships", "joint-japan-world-bank-scholarship-2027", "australia-awards-africa-masters-2028", "queen-elizabeth-commonwealth-scholarships-2027"]) assert.ok(!names("undergraduate scholarship for Rwandan students").includes(id), `${id} is not for a first degree`);
    for (const id of ["turkiye-scholarships-2027", "chinese-government-scholarship-2027", "brunei-government-scholarship-2027"]) assert.ok(names("undergraduate scholarship for Rwandan students").includes(id), id);
    assert.deepEqual(names("grants for small NGOs in Nigeria").sort(), names("grants for NGOs in Nigeria").sort()); hits("grants for small NGOs in Nigeria", "ty-danjuma-foundation-discretionary-grants", "west-african-feminist-fund-urgent-action", "wanep-denmark-women-youth-peace-2027");
    assert.ok(!names("emergency grant for human rights defenders in Sudan").includes("fund-for-innovation-in-development")); assert.equal(ids(real, "grants to build a school in Uganda").sure, false); hits("funding to build classrooms in Botswana", "japan-embassy-grassroots-grants-botswana-2027"); }
  // Events, as on 1 January 2027: the soonest first, those held in the place that is asked about, and only the free ones when someone asks for those.
  { const names = (query) => ids(real, query), event = (id) => real.find((o) => o.id === id).event, country = (id) => event(id)?.place?.split(", ").at(-1);
    hits("events", "africa-prosperity-dialogues-2027", "gmhac-2027", "africa-tech-summit-nairobi-2027"); hits("conferences in Africa", "gmhac-2027", "sankalp-africa-summit-2027"); hits("expos", "africa-energy-indaba-exhibition-2027", "dihad-2027-exhibition"); hits("tech events", "africa-tech-summit-nairobi-2027"); hits("webinars", "nonprofit-learning-lab-fundraising-plan-2027");
    for (const [place, id] of [["Kenya", "gmhac-2027"], ["Rwanda", "ahaic-2027"], ["Nigeria", "drif27"]]) { const some = names(`events in ${place}`).ids; assert.ok(some.slice(0, 3).includes(id), place); for (const x of some) assert.ok(!event(x) || event(x).online || country(x) === place, `${x} is not held in ${place}`); }
    { const create = real.find((o) => o.title.startsWith("CREATE Regional")).id; for (const place of ["Zimbabwe", "Namibia"]) hits(`training for journalists in ${place}`, create); assert.ok(!names("training for journalists in Kenya").ids.slice(0, 5).includes(create), "it is not for journalists in Kenya"); assert.ok(!names("events in Zimbabwe").ids.includes(create), "the journey is paid, and it is still not held there"); }
    hits("IKI medium grants", "iki-medium-grants-2027"); assert.ok(!names("scholarships for Kenyans").ids.includes("asean-undergraduate-scholarships-at-national-university-of-singapore"), "it is for people from Southeast Asia"); hits("scholarships for Indonesians", "asean-undergraduate-scholarships-at-national-university-of-singapore");
    assert.ok(names("events for Kenyans").ids.includes("ahaic-2027"), "a Kenyan may go to an event in Rwanda");
    for (const x of names("free events").ids) assert.ok(!event(x) || /^Free/.test(event(x).cost) || real.find((o) => o.id === x).funding_amount, `${x} is not free`);
    for (const query of ["grants to attend conferences", "funded conferences", "grants for training"]) for (const x of names(query).ids) assert.ok(!event(x) || real.find((o) => o.id === x).funding_amount, `${x} gives nobody money`);
    assert.equal(names("career fairs").sure, false, "an expo is no career fair"); for (const query of ["exhibition grants", "fundraising grants"]) assert.ok(!names(query).ids.some(event), query); assert.ok(!names("training").ids.includes("africa-prosperity-dialogues-2027"), "a conference is no training"); assert.ok(names("grant writing webinar").ids.some(event)); }
  pass(`the real listings answer real searches, and each of the ${real.length} is found by its own title`);
});

{
  const pairs = real.map((o) => ({ o, name: asWords(o.title), about: ideasIn(o.title) })); assert.ok(pairs.every((p) => Array.isArray(p.about)));
  for (const odd of ["(", "[a-z]+", "\\", "  ", "$&", "a".repeat(5000), "грант", "منحة", "🎉", "n".repeat(80).split("").join(" ")]) assert.doesNotThrow(() => lookUp([], odd, WHERE, day(0)), odd.slice(0, 20));
  const start = performance.now(); ids(real, `${"health grants for ngos in kenya ".repeat(50_000)}`); assert.ok(performance.now() - start < 1500, "a very long search must not hold up the server");
  const again = performance.now(); for (const long of ["health or grants or ngos or kenya or ".repeat(200), "a or b or c or ".repeat(2000), `${"Kenya, Uganda ".repeat(2000)}grants`]) lookUp([], long, WHERE, day(0)); assert.ok(performance.now() - again < 1500, "nor may a very long list");
  pass("odd and very long searches are safe");
}
