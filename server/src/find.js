// Reads a search the way a person means it: what kind of funding, who it's for, where, and what it's about.
// The Search page runs it in the visitor's browser, and the connector on the server. server/src/find.js is an exact copy, and server/find-test.mjs checks it.
//   listing: what match.js needs, and { name, text, about, own }  name and text come from asWords. about: the ideas its full text holds.
//   where:   { places: [{ place, groups }], groups: { name: [places] }, you }  you: the answers someone has kept, or nothing.
import { forLabs, rate } from "./match.js";

/** Small letters, no accents, and one space around each word. */
export const asWords = (text) => ` ${text.toLowerCase().normalize("NFD").replace(/[\p{M}'’]/gu, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
// The space before is part of the match. A look-behind would stop the whole page in Safari before 16.4.
const whole = (words) => new RegExp(` (?:${words})(?= )`, "g");

// Each kind: its types, the words people type for it, the words that mark one in a listing of another type, and who most often asks for it.
const KINDS = [
  [["internship"], "interns?|internships?|traineeships?|(?:work )?placements?", "interns?|internships?|traineeships?", ["student", "person"]],
  [["fellowship"], "scholarships?|bursar(?:y|ies)|study abroad|tuition|study(?:ing)?(?= (?:in|at) )", "scholarships?|bursar(?:y|ies)", ["student"]],
  [["fellowship"], "fellowships?|fellows?", "fellowships?", ["person", "student"]],
  [["seminar"], "seminars?|webinars?", "seminars?|webinars?"], [["event"], "events?|summits?|conferences?|conventions?", "events?|summits?|conferences?"],
  [["seminar", "event", "other"], "trainings?|courses?|workshops?|bootcamps?", "trainings?|courses?|workshops?|bootcamps?"],
  [["grant", "other"], "grants?|funds?|funding|funders?|money|financ(?:e|ing)|donors?|donations?", "grants?|funds?|funding"],
].map(([types, typed, words, lean]) => ({ types, typed: whole(typed), words: whole(words), lean: lean ?? ["nonprofit", "person"] }));
// An expo or a fair is an event. "Exhibition" stays a subject, because there are grants for those.
const GRANTS = KINDS.at(-1), SEMINARS = KINDS.find((k) => k.types.join() === "seminar"), EVENTS = KINDS.find((k) => k.types[0] === "event"), TRAINING = KINDS.find((k) => k.types.includes("seminar") && k.types.includes("event"));
const TRADE = "trade (?:shows?|fairs?)", FAIRS = "(?:science|education|study|careers?|jobs?) fairs?", SHOWS = whole(`expos?|showcases?|fairs|${TRADE}|${FAIRS}`);

const WHO = [
  ["nonprofit", "ngos?|npos?|non ?profits?(?: organi[sz]ations?)?|not for profits?|charit(?:y|ies)|csos?|cbos?|civil society(?: organi[sz]ations?| groups?)?|(?:community|grassroots|womens|youth) (?:groups?|organi[sz]ations?)|organi[sz]ations?"],
  ["business", "start ?ups?|(?:small )?business(?:es)?|compan(?:y|ies)|m?smes?|entrepreneurs?|founders?|social enterprises?"],
  ["student", "students?"], ["researcher", "researchers?|academics?|scientists?|universities"],
  ["public", "councils?|local (?:governments?|authorit(?:y|ies))|municipalit(?:y|ies)|public bod(?:y|ies)"],
  ["person", "individuals?|professionals?|freelancers?"],
].map(([who, words]) => ({ who, words: whole(words) }));

// Each idea: its name, the words that a listing uses for it, other words that people type, its topic in the questions, and the ideas closest to it.
const IDEAS = [
  ["online violence", "tfgbv|technology facilitated (?:gender based )?violence(?: against women(?: and girls)?)?|(?:online|digital|cyber) ?(?:gender based )?(?:violence|abuse|harassment|bullying)|image based abuse", "tf ?gbv|tf ?vawg?|ogbv|(?:online|digital) (?:s?gbv|vawg?)", "", ["gender violence", "digital rights", "women", "rights"]],
  ["gender violence", "s?gbv|vawg?|gender based violence|violence against (?:women|girls|children)(?: and (?:girls|children))?|(?:domestic|economic) (?:violence|abuse)|(?:child )?sexual (?:violence|abuse|assault|exploitation|harassment)|intimate partner violence|femicide|fgm|female genital \\w+|child marriage|human trafficking", "gender violence|rape|anti trafficking", "", ["women", "online violence"]],
  ["digital rights", "(?:digital|internet|online) (?:rights|safety|security|freedoms?|privacy|protection)|cyber ?security|(?:dis|mis)information", "", "", ["online violence", "rights"]],
  ["core costs", "core (?:funding|support|costs)|unrestricted|flexible (?:funding|support|grants?|small grants?|core support)|operating (?:grants?|costs|support)|general support", "(?:unrestricted|flexible) funds?", "", ["capacity"]],
  ["capacity", "capacity (?:building|strengthening|development)|institutional strengthening|organi[sz]ational development", "", "", ["core costs"]],
  ["reproductive health", "srhr?|(?:sexual and )?reproductive (?:health(?: and rights)?|rights)|sexual health|family planning|contracepti\\w+|matern\\w+|menstrua\\w+|midwi\\w+", "", "", ["health", "women"]],
  ["mental health", "mental (?:health|illness)|mhpss|psychosocial|suicide|depression|trauma", "", "", ["health"]],
  ["hiv", "hiv(?: aids)?|aids", "", "", ["health"]],
  ["disability", "disab\\w+|deaf\\w*|blind\\w*|autis\\w+|special needs", "pwds?|people with disabilities|persons with disabilities", "", ["rights"]],
  ["lgbt", "lgbt\\w*|queer|transgender|sexual orientation|homophob\\w+", "gay|lesbian|trans", "", ["rights"]],
  ["refugees", "refugees?|(?:internally )?displace\\w+|migrants?|migration|asylum(?: seekers?)?|idps?", "", "", ["humanitarian", "rights"]],
  ["humanitarian", "humanitarian|emergenc\\w+|disasters?(?: relief)?|crisis|rapid response|urgent \\w+", "relief|urgent", "", ["refugees", "peace"]],
  ["peace", "peace ?(?:building|keeping|making)|peace\\w*|conflicts?|extremism", "", "", ["rights"]],
  ["water", "water|sanitation|hygiene|boreholes?|latrines?", "wash", "", ["health", "climate"]],
  ["energy", "energy|solar|renewables?|electric\\w*|hydrogen", "", "", ["climate"]],
  ["ai", "ai|artificial intelligence|machine learning", "", "", ["technology"]],
  ["women", "wom[ae]ns?|girls?|gender|femini\\w+|females?|mothers?", "ladies|gender (?:equality|justice)|womens rights", "", ["gender violence", "rights"]],
  ["children", "child(?:ren|hood)?|orphans?|early years", "kids?", "", ["youth", "education"]],
  ["youth", "youths?|young|under 35s?|adolescen\\w+|teen\\w*", "", "", ["children", "leadership"]],
  ["phd", "phds?|dphil|doctora\\w+", "", "", ["masters"]], ["postdoc", "post ?doc\\w*", "", "", ["phd"]],
  ["masters", "masters?|msc|mba|postgraduate|graduate (?:degrees?|stud(?:y|ies)|programmes?|programs?)", "", "", ["phd"]],
  ["expo", `expos?|exhibitions?|${TRADE}`, "showcases?|fairs", "", []], ["fair", FAIRS, "", "", ["expo"]],
  ["undergraduate", "undergraduates?|bachelors?|first degrees?", "bsc", "", []],
  // "Build a school" is not "capacity building".
  ["buildings", "(?:school|clinic|hospital|community) buildings?|buildings? (?:and equipment|for (?:an? )?(?:schools?|clinics?|hospitals?|hostels?))|classrooms?|(?:building|construction of) (?:schools?|clinics?|hospitals?)", "(?:build(?:ing)?|construct(?:ing)?)(?=(?: (?:an?|the|new|our|my|more|and|community|primary|secondary|nursery|village|rural|small|\\d+))* (?:schools?|classrooms?|clinics?|hospitals?|health cent(?:re|er)s?|cent(?:re|er)s?|librar(?:y|ies)|houses?|homes?|toilets?|latrines?|wells?|boreholes?|roads?|bridges?|halls?|church(?:es)?|orphanages?|shelters?|dormitor(?:y|ies)|facilit(?:y|ies)|laborator(?:y|ies)) )|(?:school|classroom|clinic) buildings?", "", []],
  ["health", "health\\w*|medic\\w+|disease|hospitals?|patients?|clinic\\w*", "", "health", []],
  ["climate", "climate\\w*|environment\\w*|conservation|biodivers\\w+|nature|carbon|forest\\w*|wildlife", "climate (?:change|action|justice)|green", "climate", ["energy"]],
  ["education", "educat\\w+|schools?|teach\\w+|literacy|learning", "", "education", []],
  ["food", "agri\\w+|farm\\w*|foods?|nutrition|crops?|livestock|fisher\\w+", "food security", "food", []],
  ["rights", "human rights(?: defenders?)?|rights|justice|democra\\w+|governance|accountability|civic(?: space)?|equality", "advocacy|activis\\w+", "rights", ["peace"]],
  ["arts", "arts?|artists?|cultur\\w+|heritage|creativ\\w+", "", "arts", []],
  ["media", "media|journalis\\w+|newsrooms?|reporters?", "", "media", []],
  ["technology", "technolog\\w+|innovat\\w+|digital|software|engineer\\w+", "tech|stem|science", "science", ["ai"]],
  ["livelihoods", "entrepreneurship|livelihoods?|economic empowerment|employment|small business\\w*|microfinance|jobs?", "income generation", "business", []],
  ["community", "communit\\w+|poverty|volunteer\\w*|housing", "community development", "community", []],
  ["leadership", "leader\\w*", "", "leadership", []],
  ["research", "research", "", "", ["technology"]],
  ["embassies", "embass(?:y|ies)|high commissions?|u s mission|ambassadors fund", "consulates?|diplomatic missions?|ambassadors? funds?", "", []],
].map(([name, words, typed, topic, near]) => ({ name, topic, near, words: whole(words), typed: whole(typed ? `${typed}|${words}` : words) }));
// The longest words are read first, so "climate justice" is not read as "justice".
// A listing asks for one degree and pays for another, so these are read only in what it offers.
const LEVELS = ["undergraduate", "masters", "phd", "postdoc"];
const ideaNamed = (name) => IDEAS.find((idea) => idea.name === name);
const holds = (words, text) => { words.lastIndex = 0; return words.test(text); };
/**
 * The ideas in what a listing offers, and in what it needs from people. The server sends them with each grant, in place of the text.
 * @returns {string[]}
 */
export const ideasIn = (offers, needs = "") => { const offer = asWords(offers), both = `${offer}${asWords(needs)}`; return IDEAS.filter((idea) => holds(idea.words, LEVELS.includes(idea.name) ? offer : both)).map((idea) => idea.name); };

// Bodies that people name. "UN" is not the start of "university", and the African Union is not all of Africa. Each is read as one word.
const BODIES = [
  ["united nations", " (?:un|u n|united nations)(?= )", "un|united nations|unicef|unesco|undp|unhcr|unfpa|unaids|unep|world health organi[sz]ation|world food programme|food and agriculture organi[sz]ation|international labour organi[sz]ation"],
  ["african union", " african union(?= )", "african union"],
].map(([name, said, words]) => ({ name, topic: "", near: [], said: new RegExp(said, "g"), token: name.replace(" ", ""), words: whole(words) }));

// Other names for a place, and the people from it when that isn't a simple ending.
const ALIASES = { "united kingdom": "uk|britain|british|great britain", "united states": "usa|america|american|americans", "democratic republic of the congo": "drc|dr congo|congolese", "republic of the congo": "congo|congo brazzaville", "cote divoire": "ivory coast|ivorian", turkiye: "turkey|turkish", ghana: "ghanaians?", togo: "togolese", niger: "nigeriens?", "burkina faso": "burkinabes?", madagascar: "malagasy", mauritius: "mauritians?", botswana: "batswana", lesotho: "basotho", scotland: "scottish", wales: "welsh", france: "french", germany: "germans?", ireland: "irish", spain: "spanish", morocco: "moroccans?", mozambique: "mozambicans?", philippines: "filipin[oa]s?", "european union": "eu|europe|europeans?", "latin america and the caribbean": "latin america|caribbean", africa: "(?:east|west|central|north|northern|eastern|western)(?:ern)? africans?|africans?", asia: "(?:east|west|central|eastern|western)(?:ern)? asia(?:ns?)?|asians?", "south asia": "south asians?", "southeast asia": "south east(?:ern)? asians?|south east(?:ern)? asia|southeast(?:ern)? asians?|asean", "sub saharan africa": "sub saharan africans?", "southern africa": "southern africans?", eswatini: "swaziland", gambia: "the gambia", netherlands: "dutch|holland", "cape verde": "cabo verde", canada: "canadians?", china: "chinese", denmark: "danish", switzerland: "swiss", norway: "norwegians?", sweden: "swedish", finland: "finnish", poland: "polish", hungary: "hungarians?", belgium: "belgians?", "south korea": "koreans?|korea" };
// "Japanese embassy" names who gives the money. It does not say where the applicant is.
const EMBASSY = "embass(?:y|ies)|high commissions?|consulates?";
const formsOf = (name) => `${name}(?:(?:n|an|ian|ese|i)s?)?${ALIASES[name] ? `|${ALIASES[name]}` : ""}`;
const SMALL = whole("a|an|and|any|all|are|as|at|based|be|best|by|can|currently?|do|does|find|for|from|fully|funded|get|give|have|help|how|i|im|in|into|is|it|latest|list|looking|me|my|near|need|new|now|of|on|open|opening|opportunit(?:y|ies)|or|our|please|programs?|programmes?|projects?|search|show|someone|support|that|the|their|there|they|this|to|upcoming|up|us|want|we|what|which|who|with|work|working|year|you|your|apply|applying|applications?|through|via|comes?|coming|available|eligible|calls?|proposals?|attend(?:ing)?|join|register|registration|202\\d");

// These say how big or how near an organisation is. Few listings say it back, so they lift a name that has them, and rule nothing out.
const SOFT = new Set("small smaller local grassroots registered unregistered big large medium sized scale".split(" "));

// Every form of every place, the longest names first. It is made once, because there are many.
const atlas = new WeakMap(), oneOf = (forms) => new RegExp(` (?:the )?(?:${forms.join("|")})(?= )`, "g"), bodies = oneOf(BODIES.map((b) => b.token)), atEmbassy = whole(EMBASSY);
const mapOf = ({ places, groups }) => {
  if (!atlas.has(places)) {
    const all = [...Object.keys(groups), ...places.map((p) => p.place)].map((place) => ({ place, name: asWords(place).trim() })).sort((a, b) => b.name.length - a.name.length).map((p) => ({ ...p, forms: formsOf(p.name) }));
    atlas.set(places, { all: all.map((p) => ({ ...p, words: oneOf([p.forms]), giving: oneOf([`(?:${p.forms})(?= (?:${EMBASSY}) )`]), of: new RegExp(` (${EMBASSY}) of (?:the )?(${p.forms})(?= )`) })), any: oneOf(all.map((p) => p.forms)) });
  }
  return atlas.get(places);
};
const MOST = 12, LINK = /^(?:(?: ,| and| or)+(?: (?:in|at|for|from))?)?$/;
/** The same search once for each one in a list: "grants in Kenya or Uganda" becomes "grants in Kenya" and "grants in Uganda". */
const spread = (text, any) => {
  const lists = []; any.lastIndex = 0; // matchAll starts where the last search with it stopped
  for (const m of text.matchAll(any)) {
    const start = m.index, end = start + m[0].length, last = lists.at(-1), link = last && text.slice(last.end, start);
    // "Kenya US embassy" is the American embassy in Kenya, and no list.
    if (last && LINK.test(link) && (link || !new RegExp(`^ (?:${EMBASSY}) `).test(text.slice(end)))) { last.end = end; last.each.add(m[0]); } else lists.push({ start, end, each: new Set([m[0]]) });
  }
  let made = [""], from = 0;
  for (const { start, end, each } of lists) { made = made.flatMap((t) => [...each].map((one) => t + text.slice(from, start) + one)).slice(0, MOST); from = end; }
  return made.map((t) => t + text.slice(from));
};

const PAYERS = "(?:small )?(?:grants?|funding|funds?|funders?|money|donors?|aid|foundations?|charit(?:y|ies)|governments?)";
const PEOPLE = "students?|citizens?|nationals?|people|wom[ae]n|girls|youths?|graduates?|professionals?";
/** One thing that someone asks for. Each part is taken out as it is read, and `rest` holds the words that are left. */
const read = (words, { all, any }) => {
  let text = words;
  const take = (words, fits = () => true) => { let took = false; text = text.replace(words, (found) => { if (!fits(found.trim())) return found; took = true; return " , "; }).replace(/ +/g, " "); return took; };
  const about = BODIES.filter((b) => take(whole(`(?:the )?${b.token}`)));
  const embassy = holds(atEmbassy, text); if (embassy) text = all.reduce((s, p) => s.replace(p.of, " $2 $1"), text);
  const giver = (embassy && all.find((p) => take(p.giving))?.place) || "", before = text, next = () => (holds(any, text) ? all.find((p) => take(p.words)) : undefined), first = next(), second = first && next();
  const asked = KINDS.find(({ typed }) => holds(typed, before)), money = !asked || asked.types[0] === "grant";
  // "For Nigerians" and "Kenyan students" say who applies. "Scholarships in China" and "Turkish scholarships" ask where to go.
  const says = (p, words) => new RegExp(words.replace(/@/g, `(?:${p.forms})`)).test(before), people = (p, from) => says(p, ` (?:${from}) (?:the )?@ | ${p.name}(?:n|an|ian|i)s | @ (?:${PEOPLE}) `);
  // Of two places, one is where the applicant is. The other is where the money or the course is: "UK scholarships for Nigerians", "EU grants in Kenya".
  const isHome = (p) => (people(p, "for") ? 4 : says(p, " to (?:the )?@ ") ? (money ? 2 : -2) : says(p, " from (?:the )?@ ") ? (money ? -1 : 3) : says(p, " (?:in|at) (?:the )?@ ") ? (money ? 2 : 0) : money ? 0 : 1);
  const [home, away] = second && isHome(second) > isHome(first) ? [second, first] : [first, second];
  // A name such as "women's organisations" says both who and what.
  about.push(...IDEAS.filter((idea) => /^(?:women|youth)$/.test(idea.name) && holds(whole(idea.name === "women" ? "womens (?:groups?|organi[sz]ations?)" : "youth (?:groups?|organi[sz]ations?)"), text)));
  // Ideas of several words come before single words, so "core funding" is not read as "funding". "Small business" says who is asking.
  for (const idea of IDEAS) if (idea.name !== "livelihoods" && take(idea.typed, (found) => found.includes(" ")) && !about.includes(idea)) about.push(idea);
  const who = WHO.find(({ words }) => take(words))?.who ?? "";
  const kind = KINDS.find(({ typed }) => take(typed)) ?? (holds(SHOWS, text) ? EVENTS : undefined);
  // "Grants to attend conferences" asks for money, and "a webinar on grant writing" does not.
  const cash = holds(GRANTS.typed, before.replace(/ (?:grants?|funding|funds?) (?:writing|applications?|proposals?|management)(?= )/g, "")) || / (?:funded|sponsored) /.test(before);
  for (const { typed } of KINDS) if (kind) take(typed); // "funding grants" asks for one kind
  const free = !!kind && /seminar|event/.test(kind.types[0]) && take(whole("free|no (?:cost|fees?)"));
  for (const idea of IDEAS) if (take(idea.typed) && !about.includes(idea)) about.push(idea);
  const left = text.replace(/,/g, " ").replace(/ +/g, " ").replace(SMALL, "").split(" ").filter(Boolean), alone = !kind && !who && !home && !about.length && left.every((w) => SOFT.has(w)), rest = alone ? left : left.filter((w) => !SOFT.has(w)), soft = alone ? [] : left.filter((w) => SOFT.has(w));
  const there = !!home && !away && says({ forms: `${home.name}${ALIASES[home.name] ? `|${ALIASES[home.name]}` : ""}` }, " (?:in|at)(?: the)? @ "); // "in the UK", not "for British"
  const pays = !!home && !away && says(home, ` @ ${PAYERS} `); // "Swiss grants"
  return { kind, who, cash, free, place: home?.place ?? "", to: away?.place ?? "", giver, pays, there, people: !!home && (!!away || people(home, "for|from")), about, rest, soft };
};

// The parts that one side of an "or" can take from the other: "health or education grants in Kenya" asks for grants in Kenya twice.
const SHARED = [["kind"], ["who"], ["place", "to", "there", "people"], ["about", "rest", "giver"]], said = (ask, part) => part.some((key) => (Array.isArray(ask[key]) ? ask[key].length : ask[key]));
/** What someone asks for: one reading, or one for each place or subject when they name several. */
export const understand = (query, where) => {
  const map = mapOf(where), phrase = asWords(query).trimEnd();
  let text = ` ${query.split(/[,;/&+|]+/).map((t) => asWords(t).trim()).filter(Boolean).join(" , ")} `;
  // "US" is a country, and "us" is mostly not.
  text = text.replace(/ u s /g, " usa ").replace(new RegExp(` us (?=(?:${EMBASSY}) )`), " usa ");
  if (/\bU\.?S\.?\b/.test(query) || / (?:in|from) (?:the )?us /.test(text)) text = text.replace(/ us /, " usa ");
  if (/\bAU\b/.test(query)) text = text.replace(/ au /g, " african union ");
  for (const b of BODIES) text = text.replace(b.said, ` ${b.token}`);
  // "Swiss grants" may be for someone in Switzerland, or money from there for someone elsewhere. "Kenyan grants" are for Kenyans.
  const bothWays = (ask) => (ask.pays && !/Africa|Asia|Latin/.test(ask.place) && !where.groups.Africa?.includes(ask.place) ? [ask, { ...ask, place: "", to: ask.place, there: false, people: false }] : [ask]);
  const readings = spread(text, bodies).flatMap((t) => spread(t, map.any)).slice(0, MOST).flatMap((t) => {
    const sides = t.replace(/ ,(?= )/g, "").split(/ or(?= )/).slice(0, MOST).map((side) => read(`${side.trimEnd()} `, map)), full = sides.filter((side) => SHARED.some((part) => said(side, part)));
    if (full.length < 2) return [full[0] ?? sides[0]];
    return full.flatMap((side) => SHARED.reduce((made, part) => {
      const from = said(side, part) ? [] : full.filter((other) => said(other, part));
      return from.length ? made.flatMap((ask) => from.map((other) => ({ ...ask, ...Object.fromEntries(part.map((key) => [key, other[key]])) }))) : made;
    }, [side]));
  }).flatMap(bothWays);
  const seen = new Set(), same = (ask) => JSON.stringify([ask.kind?.types, ask.who, ask.place, ask.to, ask.giver, ask.about.map((i) => i.name), ask.rest]);
  return readings.filter((ask) => !seen.has(same(ask)) && seen.add(same(ask))).slice(0, MOST).map((ask) => ({ ...ask, phrase }));
};

// Each word must begin a word in the listing, so "ngo" does not find "ongoing". "Films" also finds "film".
const has = (text, w) => text.includes(` ${w}`) || (w.length > 3 && w.endsWith("s") && text.includes(` ${w.slice(0, -1)} `));

// The words that people type most, for putting a misspelled one right.
const SPELT = "scholarship scholarships events webinar webinars exhibition exhibitions showcase bursary bursaries fellowship fellowships internship internships grant grants funding funder funders training trainings workshop workshops conference conferences seminar seminars nonprofit nonprofits organisation organisations organization organizations charity charities business businesses startup startups entrepreneur entrepreneurs company companies student students researcher researchers undergraduate undergraduates postgraduate masters bachelors doctoral postdoctoral women youth children education school schools teachers health medical mental disability disabilities agriculture agricultural farmers farming climate environment environmental conservation energy solar water sanitation technology digital innovation science engineering research journalism journalist journalists media culture cultural artist artists rights democracy governance justice gender violence peace refugee refugees humanitarian emergency community communities leadership volunteer volunteering embassy embassies international".split(" ");
/** How many letters apart two words are. Two letters that changed places count as one. */
const apart = (a, b) => {
  let before = [], last = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
    }
    before = last; last = row;
  }
  return last[b.length];
};
const letters = (w) => [...w].sort().join("");
/** The same search with its misspelled words put right. A word that any listing holds, that the search knows or that is half typed stays as it is. */
const respell = (query, listings, where) => {
  const { any } = mapOf(where), names = [...Object.keys(where.groups), ...where.places.map((p) => p.place)].map((p) => asWords(p).trim()).filter((p) => !p.includes(" ")), africa = new Set((where.groups.Africa ?? []).map((p) => asWords(p).trim()));
  // "Kenyans" is a word, and "Chinans" is not.
  const people = names.filter((p) => africa.has(p) && p.endsWith("a")).flatMap((p) => { const one = p === "ghana" ? "ghanaian" : `${p}n`; return [one, `${one}s`]; });
  const all = [...new Set([...SPELT, ...names, ...people])], known = [any, SMALL, ...KINDS.map((k) => k.typed), ...WHO.map((w) => w.words), ...IDEAS.map((i) => i.typed)];
  let looked = 0;
  return query.replace(/[\p{L}\p{M}'’]+/gu, (typed) => {
    const word = asWords(typed).trim();
    if (word.length < 5 || word.length > 20 || all.some((w) => w.startsWith(word)) || SOFT.has(word) || known.some((words) => holds(words, ` ${word} `)) || ++looked > 12 || listings.some((l) => has(l.text, word) || has(l.name, word))) return typed;
    // A short word is close to many others, so it may only have lost a letter, or have two that changed places.
    const near = all.filter((w) => w[0] === word[0] && Math.abs(w.length - word.length) < 3).map((w) => ({ w, n: word.length < 6 && w.length <= word.length && letters(w) !== letters(word) ? 9 : apart(word, w) })).sort((a, b) => a.n - b.n || b.w.length - a.w.length)[0];
    return near && near.n <= (word.length > 8 ? 2 : 1) ? near.w : typed;
  });
};

const FEW = 5, PAGE = 10;
/**
 * The listings that fit a search, the best first. `sure` is false when none has all of it, and these are only the closest.
 * `list` has the open ones, or the closed ones when nothing is open. `all` has both. The last `near` of each don't have all of it, but come close.
 * `meant` is the search with its spelling put right, when a word in it was misspelled. `every` holds the words that are spelled right, those of closed listings too.
 * `labs` has the grants for research that match too. They stay out of the lists and out of `open`, unless someone asks for research or nothing else fits.
 */
export const lookUp = (listings, typed, where, today, every = listings) => {
  const query = respell(typed, every, where), asks = understand(query, where), judges = asks.map((ask) => judge(ask, listings, where, today)), researching = judges.some((j) => j.researching), money = judges.every((j) => j.money), asked = judges.some((j) => j.asked);
  // Someone who names two places wants what is open in either, so a listing is judged by the one it fits best.
  const found = listings.map((l) => judges.map((j) => j.of(l)).filter(Boolean).sort((a, b) => b.full - a.full || (a.full ? 0 : b.close - a.close) || b.score - a.score)[0]).filter(Boolean);
  const sure = found.filter((m) => m.full), open = sure.filter((m) => !m.l.closed);
  // The closest also hold what is near to near, such as a women's fund for someone who asks about online violence.
  const closest = () => {
    const others = found.filter((m) => !m.full && !m.l.closed), best = Math.max(0, ...others.map((m) => m.close)), some = best >= 0.4 || (!asked && best) ? others.filter((m) => m.close >= Math.max(0.4, best - (money ? 0.45 : 1))) : [];
    for (const m of some) m.score += 10 * m.close;
    return some;
  };
  // Money for research waits, unless someone asks for it or types its name. "Mental health" is a subject, and no name.
  const byName = asks.some((ask) => ask.rest.length), last = (m) => !researching && !(m.exact && byName) && forLabs(m.l);
  // Of two that only come close, the closer one wins, then the one about more of what is near, then the one about fewer other things.
  // A women's rights fund is nearer to online violence than a training grant that puts women first.
  const wide = (m) => (m.full ? 0 : m.l.about.length);
  const better = (a, b) => last(a) - last(b) || b.score - a.score || (a.full || b.full ? 0 : b.close - a.close || b.kin - a.kin) || wide(a) - wide(b) || (a.l.end || "9999").localeCompare(b.l.end || "9999"), seen = {};
  // One funder with ten grants should not fill the page.
  const sorted = (some) => {
    for (const m of some.sort(better)) { const n = seen[m.l.funder] = (seen[m.l.funder] ?? 0) + 1; if (m.l.funder) m.score -= Math.min(n - 1, 4); }
    return some.sort(better).map((m) => m.l);
  };
  const plain = open.filter((m) => !last(m)), few = plain.length > 0 && plain.length < FEW && asks.every((ask) => (ask.about.length > 0 || ask.to) && !ask.rest.length) && !open.some((m) => m.exact);
  const waits = new Set(found.filter(last).map((m) => m.l)), fits = sorted(sure.length ? sure : closest()), shown = open.length ? fits.filter((l) => !l.closed) : fits, some = shown.some((l) => !waits.has(l));
  const without = (list) => (some ? list.filter((l) => !waits.has(l)) : list), labs = some ? shown.filter((l) => waits.has(l)) : [];
  // Few listings name a narrow subject. The closest follow them, up to a page, so that one new listing never hides the rest.
  const near = few ? sorted(closest().filter((m) => m.right && !last(m))).slice(0, PAGE - plain.length) : [];
  return { list: [...without(shown), ...near], all: [...without(fits), ...near], labs, near: near.length, sure: sure.length > 0, open: plain.length || open.length, asks, meant: query === typed ? "" : query };
};

/** How well a listing fits one reading of a search. */
const judge = (ask, listings, where, today) => {
  const money = !ask.kind || ask.kind.types[0] === "grant", { kind, who, cash, free, there, about, rest, soft, phrase } = ask, EVERY = ["women", "under-35"];
  const namesOf = (name, more = "", after = "") => { const at = asWords(name).trim(); return whole(`(?:${at}\\w*${ALIASES[at] ? `|${ALIASES[at]}` : ""}${more})${after}`); }, sourceOf = (name) => name && namesOf(name, name === "United States" ? "|u s" : ""), givers = sourceOf(ask.giver);
  // "Kenya embassy grants" asks about embassies in Kenya, because no Kenyan embassy gives any here.
  const giver = givers && listings.some((l) => level(l, ideaNamed("embassies")) && holds(givers, l.name)) ? givers : null, place = ask.place || (giver ? "" : ask.giver);
  const inside = where.groups[place], home = where.places.find((p) => p.place === place), names = place && namesOf(place);
  const said = about.map((idea) => (idea.name === "women" ? "women" : idea.name === "youth" ? "under-35" : "")), kept = where.you ?? {}, researching = (who || kept.who) === "researcher" || about.some((idea) => ["research", "phd", "postdoc"].includes(idea.name));
  const many = phrase.trim().includes(" ") && phrase.length > 6, schooling = about.some((idea) => LEVELS.includes(idea.name) || ["youth", "children", "education"].includes(idea.name));

  // How well a listing is about one idea: 3 in its name, 2 as its main topic, 1 in its text.
  function level(l, { name, words, topic }) {
    const off = topic && l.topics.length && !l.topics.includes(topic); // "Animal health" is about food and farming
    if (holds(words, l.name)) return off ? 1 : 3;
    if (name === "women" && l.only.includes("women")) return 3;
    if (LEVELS.includes(name)) return l.about.includes(name) ? 1 : 0;
    if (name === "research" && forLabs(l)) return 1; // not every one says the word
    if (topic && l.topics.length) return l.topics[0] === topic ? 2 : l.topics.includes(topic) ? 1.5 : 0; // a funder's name, such as "Department of Health", is not what a grant is about
    return l.about.includes(name) || holds(words, l.text) ? 1 : 0;
  }
  // "Events in Kenya" asks for events that happen there. One online is near enough, and one in another country is not.
  const meeting = !!kind && /seminar|event/.test(kind.types[0]), visiting = !!place && !ask.people && meeting, heldHere = (l) => l.held?.some((p) => p === place || inside?.includes(p));
  /** null when it is not open to people there. A group of countries also finds what is open in one of them. */
  const placed = (l) => {
    if (visiting && heldHere(l)) return 5;
    const named = holds(names, l.name) ? 2 : holds(names, l.text) ? 1 : 0;
    if (goThere && !l.where.includes(place) && (named === 2 || (named && l.not.includes(place)))) return 3 + named; // China's scholarship is not for Chinese people
    if (l.not.includes(place)) return null;
    if (!l.where.length) return named ? named - 1 : null;
    if (inside) { const n = l.where.includes(place) ? 3 : l.where.some((p) => inside.includes(p) || (where.groups[p] ?? []).some((q) => inside.includes(q))) ? 2 : l.where.includes("Worldwide") ? 1 : 0; return n ? n + (named === 2 ? 2 : 0) : named ? -3 : null; }
    if (l.where.includes(place)) return 4;
    return [...home.groups, "Worldwide"].some((p) => l.where.includes(p)) && !home.groups.some((p) => l.not.includes(p)) ? 1 + named : named ? -3 : null;
  };

  const goThere = !!place && !money && !ask.people && kept.place !== place, toward = sourceOf(ask.to), payer = ask.to && ask.pays && namesOf(ask.to, "", ` ${PAYERS}`);
  const plain = (text) => text.replace(/ (?:latin america|new england)/g, "");
  const asked = about.length + rest.length + (giver ? 1 : 0) + (toward ? 1 : 0) + (free ? 1 : 0);
  const of = (l) => {
    // A funder's or a programme's own name always counts.
    const exact = many && l.name.includes(phrase);
    if (cash && l.fee && !exact && kind !== SEMINARS) return null; // an event that gives nobody money
    let score = exact ? 40 : 0, hits = 0, near = 0, kin = 0;
    // A conference is no training, unless it says that it has some.
    const typed = !!kind && kind.types.includes(l.type) && !(kind === TRAINING && l.type === "event" && l.held?.length && !holds(kind.words, l.text));
    const named = !kind || typed || holds(kind.words, l.name) || (kind === EVENTS && !!l.held?.length), right = named || (!money && holds(kind.words, l.text));
    if (typed) score += 2; else if (!money) score -= named ? 0 : 7; // it only mentions scholarships
    if (kind?.lean.join() === "student" && l.who.length && !l.who.includes("student") && !holds(kind.words, l.text)) score -= 4; // a scholarship is for study, and a fellowship for journalists is not
    const spot = place ? placed(l) : 0;
    if (!exact && spot === null) return null;
    score += 1.5 * (spot ?? 0);
    if (l.work && l.work !== place && !inside?.includes(l.work)) score -= 4; // the work is somewhere else
    if (there && kind?.lean[0] !== "nonprofit" && !holds(names, l.name) && !holds(names, l.text)) score -= 3; // "scholarships in the UK" asks where to study
    const asks = (as) => rate(l, { who: as, place: "", groups: [], topics: [], want: "", only: EVERY }, today);
    // Someone who says nothing about themselves is most likely with a nonprofit, or on their own.
    const mine = who ? [who] : kept.who ? [kept.who] : kind?.lean ?? ["nonprofit", "person"], rated = mine.map(asks).filter(Boolean).sort((a, b) => b.score - a.score)[0];
    if (!exact && who && !rated && !(who === "business" && l.topics.includes("business"))) return null;
    // Most events are for everyone, so their dates decide the order. The long journeys come later.
    const dated = meeting && kind !== TRAINING && l.held?.length > 0;
    score += !rated ? -5 : dated ? 3 : rated.score - 3 * l.only.length;
    if (dated && !place && !kept.place && l.held.some((p) => p === "Online" || where.groups.Africa.includes(p))) score += 2;
    if (l.research) score += researching ? 4 : -5;
    l.only.forEach((rule) => { if (said.includes(rule)) score += 3; });
    if (!place) {
      // Without a place, what people in Africa can apply for comes first, then the rest. Kept answers say it better.
      const here = kept.place ? [kept.place, ...(where.places.find((p) => p.place === kept.place)?.groups ?? [])] : null, africa = where.groups.Africa;
      if (here ? here.some((p) => l.where.includes(p)) : l.where.some((p) => /Africa/.test(p) || africa.includes(p))) score += 3;
      else if (l.where.includes("Worldwide")) score += 2; else if (l.where.length) score -= 5;
      if (here?.some((p) => l.not.includes(p))) score -= 4;
    }
    if (l.own) score += 1.5;
    if (l.soon && !l.end) score -= 3; // nobody can start on it yet
    for (const idea of about) {
      const n = level(l, idea);
      if (n) { hits++; score += 2 * n; continue; }
      const beside = idea.near.map((name, i) => (level(l, ideaNamed(name)) ? 0.9 - 0.2 * i : 0)).filter(Boolean);
      near = Math.max(near, ...beside); kin += beside.length;
    }
    if (giver) { const n = holds(giver, l.name) ? 3 : holds(giver, l.text) ? 1 : 0; if (n) hits++; score += 2 * n; }
    if (toward) { const n = holds(toward, plain(l.name)) || (!money && l.not.includes(ask.to)) ? 3 : payer ? +holds(payer, plain(l.text)) : l.work === ask.to || holds(toward, plain(l.text)) ? 1 : 0; if (n) hits++; else near = Math.max(near, 0.5); score += 2 * n + (ask.pays && n ? 4 : 0); } // a British scholarship is not for British people. One that is only open to them comes close
    if (free && (l.fee ? l.fee === "free" : l.held?.length || has(l.text, "free"))) hits++;
    for (const w of rest) { const n = has(l.name, w) ? 3 : has(l.text, w) ? 1 : 0; if (n) hits++; score += 2 * n; }
    for (const w of soft) if (has(l.name, w)) score += 3;
    // A contest for pupils is no grant for a water project, unless the search is about the young or about study. Someone who looks through every grant still finds it.
    const pupils = asked > 0 && !!kind && money && !who && !schooling && l.who.length > 0 && l.who.every((w) => w === "student");
    const full = exact || (right && !pupils && hits === asked && !(visiting && l.held?.length && !l.held.includes("Online") && !heldHere(l) && !(kind === TRAINING && !l.fee))); // a course that pays for the journey may be elsewhere
    return { l, score, exact, full, right, kin, close: money ? hits + near + (right ? 0.05 : kind ? -0.5 : 0) : named ? hits + near + 0.8 : Math.min(hits + near, 0.8) }; // with no scholarship on a subject, other scholarships are close. Any grant is not, and a scholarship is not close to a grant
  };
  return { of, asked, money, researching };
};
