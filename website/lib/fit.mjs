// Who a listing can be for, and where. See CONTRIBUTING.md.
// server/src/fit.js is an exact copy, because the server runs without website/. server/match-test.mjs checks it.
const AFRICA = "Algeria, Angola, Benin, Botswana, Burkina Faso, Burundi, Cameroon, Cape Verde, Central African Republic, Chad, Comoros, Côte d'Ivoire, Democratic Republic of the Congo, Djibouti, Egypt, Equatorial Guinea, Eritrea, Eswatini, Ethiopia, Gabon, Gambia, Ghana, Guinea, Guinea-Bissau, Kenya, Lesotho, Liberia, Libya, Madagascar, Malawi, Mali, Mauritania, Mauritius, Morocco, Mozambique, Namibia, Niger, Nigeria, Republic of the Congo, Rwanda, São Tomé and Príncipe, Senegal, Seychelles, Sierra Leone, Somalia, South Africa, South Sudan, Sudan, Tanzania, Togo, Tunisia, Uganda, Zambia, Zimbabwe";
const LATIN = "Antigua and Barbuda, Argentina, Bahamas, Barbados, Belize, Bolivia, Brazil, Chile, Colombia, Costa Rica, Cuba, Dominica, Dominican Republic, Ecuador, El Salvador, Grenada, Guatemala, Guyana, Haiti, Honduras, Jamaica, Mexico, Nicaragua, Panama, Paraguay, Peru, Saint Kitts and Nevis, Saint Lucia, Saint Vincent and the Grenadines, Suriname, Trinidad and Tobago, Uruguay, Venezuela";
const REST = "Afghanistan, Albania, Andorra, Armenia, Australia, Austria, Azerbaijan, Bahrain, Bangladesh, Belarus, Belgium, Bhutan, Bosnia and Herzegovina, Brunei, Bulgaria, Cambodia, Canada, China, Croatia, Cyprus, Czechia, Denmark, Estonia, Fiji, Finland, France, Georgia, Germany, Greece, Hong Kong, Hungary, Iceland, India, Indonesia, Iran, Iraq, Ireland, Israel, Italy, Japan, Jordan, Kazakhstan, Kiribati, Kosovo, Kuwait, Kyrgyzstan, Laos, Latvia, Lebanon, Liechtenstein, Lithuania, Luxembourg, Malaysia, Maldives, Malta, Marshall Islands, Micronesia, Moldova, Monaco, Mongolia, Montenegro, Myanmar, Nauru, Nepal, Netherlands, New Zealand, North Korea, North Macedonia, Norway, Oman, Pakistan, Palau, Palestine, Papua New Guinea, Philippines, Poland, Portugal, Qatar, Romania, Russia, Samoa, San Marino, Saudi Arabia, Serbia, Singapore, Slovakia, Slovenia, Solomon Islands, South Korea, Spain, Sri Lanka, Sweden, Switzerland, Syria, Taiwan, Tajikistan, Thailand, Timor-Leste, Tonga, Türkiye, Turkmenistan, Tuvalu, Ukraine, United Arab Emirates, United States, Uzbekistan, Vanuatu, Vatican City, Vietnam, Yemen";
// Cyprus is not here, because it is in the European Union, whose grants would then count as grants in Asia.
const ASIA = "Afghanistan, Armenia, Azerbaijan, Bahrain, Bangladesh, Bhutan, Brunei, Cambodia, China, Georgia, Hong Kong, India, Indonesia, Iran, Iraq, Israel, Japan, Jordan, Kazakhstan, Kuwait, Kyrgyzstan, Laos, Lebanon, Malaysia, Maldives, Mongolia, Myanmar, Nepal, North Korea, Oman, Pakistan, Palestine, Philippines, Qatar, Saudi Arabia, Singapore, South Korea, Sri Lanka, Syria, Taiwan, Tajikistan, Thailand, Timor-Leste, Türkiye, Turkmenistan, United Arab Emirates, Uzbekistan, Vietnam, Yemen";
const list = (names) => names.split(", ");

const UK = "United Kingdom", NATIONS = ["England", "Scotland", "Wales", "Northern Ireland"];
export const GROUPS = {
  Africa: list(AFRICA),
  "Latin America and the Caribbean": list(LATIN),
  "Sub-Saharan Africa": list(AFRICA).filter((place) => !["Algeria", "Egypt", "Libya", "Morocco", "Tunisia"].includes(place)),
  "Southern Africa": list("Angola, Botswana, Comoros, Democratic Republic of the Congo, Eswatini, Lesotho, Madagascar, Malawi, Mauritius, Mozambique, Namibia, Seychelles, South Africa, Tanzania, Zambia, Zimbabwe"),
  Asia: list(ASIA),
  "South Asia": list("Afghanistan, Bangladesh, Bhutan, India, Maldives, Nepal, Pakistan, Sri Lanka"),
  "Southeast Asia": list("Brunei, Cambodia, Indonesia, Laos, Malaysia, Myanmar, Philippines, Singapore, Thailand, Timor-Leste, Vietnam"),
  Commonwealth: [...NATIONS, ...list("Antigua and Barbuda, Australia, Bahamas, Bangladesh, Barbados, Belize, Botswana, Brunei, Cameroon, Canada, Cyprus, Dominica, Eswatini, Fiji, Gabon, Gambia, Ghana, Grenada, Guyana, India, Jamaica, Kenya, Kiribati, Lesotho, Malawi, Malaysia, Maldives, Malta, Mauritius, Mozambique, Namibia, Nauru, New Zealand, Nigeria, Pakistan, Papua New Guinea, Rwanda, Saint Kitts and Nevis, Saint Lucia, Saint Vincent and the Grenadines, Samoa, Seychelles, Sierra Leone, Singapore, Solomon Islands, South Africa, Sri Lanka, Tanzania, Togo, Tonga, Trinidad and Tobago, Tuvalu, Uganda, Vanuatu, Zambia")],
  "European Union": list("Austria, Belgium, Bulgaria, Croatia, Cyprus, Czechia, Denmark, Estonia, Finland, France, Germany, Greece, Hungary, Ireland, Italy, Latvia, Lithuania, Luxembourg, Malta, Netherlands, Poland, Portugal, Romania, Slovakia, Slovenia, Spain, Sweden"),
  [UK]: NATIONS,
};

const inside = (place) => Object.keys(GROUPS).filter((g) => GROUPS[g].includes(place));
/** Each country, with the groups it is in. The four nations stand under U, because a grant is often for one of them. */
export const PLACES = [...list(AFRICA), ...list(LATIN), ...list(REST), ...NATIONS]
  .map((place) => ({ place, label: NATIONS.includes(place) ? `${UK}: ${place}` : place, groups: inside(place) }))
  .sort((a, b) => a.label.localeCompare(b.label, "en"));

/** The places that a listing may name. */
export const KNOWN = new Set(["Worldwide", ...Object.keys(GROUPS), ...PLACES.map((p) => p.place)]);

/** The words a listing may use to say who it is for. */
export const FIT = { who: ["person", "student", "researcher", "nonprofit", "business", "public"], where: [...KNOWN], not_where: [...KNOWN], only: ["women", "under-35"], team: ["any", "abroad", "host", "local"], lead: ["person", "student", "researcher", "nonprofit", "business", "public", ...KNOWN],
  job: ["journalists", "artists", "lawyers", "human rights defenders", "health workers", "business owners", "nonprofit leaders", "people with work experience"] };
export const TOPICS = ["education", "business", "community", "climate", "health", "arts", "media", "science", "food", "rights", "leadership"];

/** The countries that an event can name: one place, and no group. */
export const COUNTRIES = new Set(PLACES.map((p) => p.place));
/** Where an event happens: its country, which ends its place, and "Online" if people can join from anywhere. @returns {string[]} */
export const heldIn = (event) => [event?.place?.split(", ").at(-1), event?.online && "Online"].filter(Boolean);
/** The last day that a listing is of use: its deadline, or the day its event ends. @param {{ deadline: string | null, event?: any }} listing @returns {string | null} */
export const lastDayOf = ({ deadline, event }) => deadline ?? event?.ends ?? event?.starts ?? null;
/** What people may type to find an event: its place, its months and its price. @returns {string} */
export const eventWords = (event) => {
  if (!event) return "";
  const month = (day) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", timeZone: "UTC" });
  return [event.place, event.online && "online virtual", month(event.starts), event.ends && month(event.ends), event.cost].filter(Boolean).join(" ");
};

/**
 * Who a listing is for and what it is about, for matching. Where it is open can also follow from its scope.
 * @param {{ fit?: any, scope?: string, country?: string | null, theme?: string[], event?: any, funding_amount?: string | null }} listing
 */
export const fitOf = ({ fit, scope, country, theme, event, funding_amount }) => ({
  who: fit?.who ?? [], not: fit?.not_where ?? [], only: fit?.only ?? [], topics: (theme ?? []).filter((t) => TOPICS.includes(t)), research: !!fit?.research, team: fit?.team ?? "", lead: fit?.lead ?? [], work: fit?.work ?? "", job: fit?.job ?? "", held: heldIn(event), fee: !event || funding_amount ? "" : !event.cost ? "unsaid" : event.cost.startsWith("Free") ? "free" : "paid",
  where: fit?.where ?? (scope === "global" ? ["Worldwide"] : scope === "africa" ? ["Africa"] : country && KNOWN.has(country) ? [country] : []),
});

/** What a listing needs from people. A line such as "Not for buildings" names what it does not pay for, so a search must not find it there. */
export const needsOf = ({ eligibility }) => (eligibility ?? []).filter((line) => !/^not (?!only\b)/i.test(line)).join(" ");
