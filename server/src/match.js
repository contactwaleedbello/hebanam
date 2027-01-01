// Which listings fit someone, the best first, and why. The Search page runs it in the visitor's browser, on answers that never leave it.
// server/src/match.js is an exact copy, for the connector. server/match-test.mjs checks it.
//   you:     { who, place, groups, topics, want, only }  An empty answer asks for nothing.
//   listing: { who, where, not, only, topics, type, region, funder, end, soon, checked, research, team, lead, work, held, fee }  An empty part is not stated.
//   held: where an event happens: its country, and "Online" if people can join from anywhere.
//   fee: "free", "paid" or "unsaid" for an event that gives nobody money.
//   work: the country where the work must happen, when people elsewhere may apply too.
//   job: the work that a person must already do, such as "journalists".
//   team: "any", "abroad" or "host" when nobody can apply alone, and "local" when only those from outside the first place in `where` need a partner there. lead: the kinds of applicant, or the places, that may lead the team.
const WANTS = { money: ["grant", "other"], study: ["fellowship", "internship"], training: ["seminar", "event", "other"] };
const ALSO_A = { student: "person", researcher: "person" };

/** null when the listing says no. Otherwise how well it fits, and how many of the wishes it misses. */
export const rate = (l, you, today) => {
  const here = [you.place, ...you.groups].filter(Boolean), as = l.who.includes(you.who) ? you.who : ALSO_A[you.who];
  if (you.who && l.who.length && !l.who.includes(as)) return null;
  if (l.job && as && as !== you.who) return null; // a fellowship for journalists is not for every student
  if (l.only.some((rule) => !you.only.includes(rule))) return null;
  const everywhere = l.where.includes("Worldwide"), at = here.find((p) => l.where.includes(p));
  if (you.place && l.where.length && !everywhere && !at) return null;
  if (here.some((p) => l.not.includes(p))) return null;

  let score = 0;
  score += !l.who.length ? -2 : as === you.who ? 2 : 1;
  score += !l.where.length ? -2 : !at ? 1 : at === you.place ? 3 : 2;
  if (l.region) score -= 1; // only a part of the country
  if (l.who.length === 1) score += 1; // made for people like this
  score += 3 * l.only.length;
  l.topics.forEach((t, i) => { if (you.topics.includes(t)) score += i ? 1 : 2; });
  if (l.who.includes("researcher") && you.who !== "researcher") score -= l.research ? 3 : 2; // open to others on paper, and written for universities
  // A kind of applicant starts with a small letter, and a place with a capital. Without an answer, nothing is ruled out.
  const mayLead = (small, mine) => { const asked = l.lead.filter((x) => /^[a-z]/.test(x) === small); return !asked.length || !mine.length || mine.some((x) => asked.includes(x)); };
  const leads = mayLead(false, here) && mayLead(true, as ? [as] : []);
  const team = l.team === "local" && at === l.where[0] ? "" : l.team;
  if (team) score -= leads ? 1 : 2; // it takes others to apply
  if (l.job && as === "person") score -= 1; // for some people only
  if (l.work && you.place && l.work !== you.place) score -= 3; // open to you on paper, and the work is in another country
  if (l.held?.length && you.place && !l.held.includes("Online")) score += l.held.includes(you.place) ? 2 : -1; // no long journey, or one
  if (l.soon) score -= 2;
  if (!l.checked) score -= 1;
  if (l.end && Date.parse(l.end) - Date.parse(today) < 4 * 864e5) score -= 2; // hardly time to apply
  const misses = (you.topics.length && !l.topics.some((t) => you.topics.includes(t)) ? 1 : 0) + (WANTS[you.want] && !WANTS[you.want].includes(l.type) ? 1 : 0);
  return { score, misses, leads, team, as: l.who.length ? as ?? l.who[0] : null, at: at ?? (everywhere ? "Worldwide" : null) };
};

/** A grant that pays for research, or that only universities can get. Those come last for everyone else. A research fellowship that an organisation applies for is one too. */
export const forLabs = (l) => (l.type === "grant" ? l.research || (l.who.length > 0 && l.who.every((w) => w === "researcher")) : l.research && l.who.some((w) => ["nonprofit", "business", "public"].includes(w)));

/** Listings that meet every wish. When there are fewer than 3, those that miss the fewest follow. Nobody ever sees one that says no to them. */
export const matches = (listings, you, today) => {
  const last = (m) => you.who !== "researcher" && forLabs(m.l), better = (a, b) => a.misses - b.misses || last(a) - last(b) || b.score - a.score || (a.l.end || "9999").localeCompare(b.l.end || "9999");
  const all = listings.map((l) => ({ l, ...rate(l, you, today) })).filter((m) => "score" in m).sort(better);
  // One funder with ten grants should not fill the page.
  const seen = {}; for (const m of all) { const n = seen[m.l.funder] = (seen[m.l.funder] ?? 0) + 1; if (m.l.funder) m.score -= 1.5 * (n - 1); }
  all.sort(better);
  const whole = all.filter((m) => !m.misses);
  return whole.length < 3 ? all.slice(0, 3) : whole;
};

/**
 * How many of these to show first. Grants for research come after the rest, and wait until someone asks to see them.
 * All of them when the applicant is a researcher, or when nothing else fits.
 */
export const beforeLabs = (found, who) => (who === "researcher" ? 0 : found.findLastIndex((m) => !forLabs(m.l)) + 1) || found.length;

/** A place in a sentence: "the United States", "Kenya". */
export const inWords = (p) => (/^(United|European Union|Commonwealth|Netherlands|Gambia|Bahamas|Maldives|Philippines|Comoros|Seychelles|Midwest|Midlands)|(Islands|Republic)$|Republic of/.test(p) ? `the ${p}` : p);

/** Why a listing is there, such as "For nonprofits in Kenya." It says only what the listing states. */
export const reason = ({ l, as, at, leads, team }, words) => {
  const joined = (places) => places.map(inWords).join(", ").replace(/, ([^,]*)$/, " and $1");
  const rule = l.only.includes("women") ? "Women" : l.only.includes("under-35") ? "Young" : "Who", job = as === "person" && l.job;
  const who = as && (job ? words.forJob[rule].replace("{job}", job) : words[`for${rule}`][as]);
  const anywhere = l.where.includes("Worldwide"), there = l.region ? inWords(l.region) : anywhere ? joined(l.not) : joined(at ? [at] : l.where);
  const line = !who ? (there && !anywhere ? words.fitsPlace : words.fitsUnknown) : anywhere ? (there ? words.fitsOutside : words.fitsAnywhere) : there ? words.fits : words.fitsWho;
  return line.replace("{who}", who).replace("{place}", there) + (l.work && at !== l.work ? ` ${words.fitsWork.replace("{place}", inWords(l.work))}` : "") + (l.research && as !== "researcher" ? ` ${words.fitsResearch}` : "") + (!team ? "" : ` ${leads ? words.fitsTeam[team] : words.fitsJoin}`) + (l.soon ? ` ${words.fitsSoon}` : "");
};
