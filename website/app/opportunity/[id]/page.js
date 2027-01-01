import { after, amountOf, before, costOf, deadlineOf, placeOf } from "../../../components/listing";
import { Header, Main } from "../../../components/parts";
import { lastDayOf } from "../../../lib/fit.mjs";
import { copy, fill } from "../../../lib/copy.mjs";
import { all, calendarUrl, checkOf, describe, formatDate, formatDays, isClosed, isDay, isMonth, isPublicListing, shorten } from "../../../lib/register";

export const dynamicParams = false; // an address that is not in the register gets the not-found page
export const generateStaticParams = () => all.map((o) => ({ id: o.id }));
const find = async (params) => { const { id } = await params; return all.find((o) => o.id === id); };

export async function generateMetadata({ params }) {
  const o = await find(params);
  return { title: `${o.title} · ${copy.brand}`, description: shorten(describe(o), 160) };
}

const Fact = ({ name, value, missing, day, note, over, ...rest }) => (
  <div {...rest}><dt>{name}</dt><dd className={missing ? "quiet" : undefined} data-over={over}>{value}{note && <span className="quiet" data-day={day}>{note}</span>}</dd></div>
);
const List = ({ heading, items, otherwise }) => (
  <section><h2>{heading}</h2>{items?.length ? <ul>{items.map((item, i) => <li key={i}>{item}</li>)}</ul> : <p>{otherwise}</p>}</section>
);

export default async function OpportunityPage({ params }) {
  const o = await find(params), check = checkOf(o), place = placeOf(o), elsewhere = isPublicListing(o);
  const checked = { person: copy.checkedByPerson, system: copy.checkedByMatch, assistant: copy.checkedByAssistant }[check.by];
  return (
    <>
      <Header />
      <Main>
        <article>
          <h1 className="title">{o.title}</h1>
          {o.organization && <p className="lede">{o.organization}</p>}
          <dl>
            {o.event && <><Fact name={copy.when} value={formatDays(o.event)} /><Fact name={copy.where} value={place} />{(o.event.cost || !o.funding_amount) && <Fact name={copy.cost} {...costOf(o.event)} />}</>}
            {o.opens && !isClosed(o) && <Fact name={copy.opening} value={formatDate(o.opens)} {...before(o)} />}
            <Fact name={copy.deadline} {...deadlineOf(o)} />
            {(!o.event || o.funding_amount) && <Fact name={copy.amount} {...amountOf(o)} />}
            {place && !o.event && <Fact name={copy.where} value={place} />}
          </dl>
          <p className="actions">
            <a className="button filled" data-official href={o.application_link} target="_blank" rel="noopener noreferrer">{elsewhere ? copy.openListing : copy.openOfficial}</a>
            {(isDay(o.deadline) || o.event) && !isClosed(o) && <a data-until={lastDayOf(o)} href={calendarUrl(o)} target="_blank" rel="noopener noreferrer">{copy.calendar}</a>}
          </p>
          <p className="quiet">{checked ? fill(checked, { date: formatDate(check.date ?? check.read) }) : copy.unchecked}{elsewhere && ` ${copy.publicListing}`}{o.status === "upcoming" && o.deadline && !o.opens && ` ${copy.upcoming}`}{isMonth(o.opens) && !isClosed(o) && <span {...after(o)} data-until={o.event && lastDayOf(o)}>{` ${copy.upcoming}`}</span>} <a href={`/feedback/#${new URLSearchParams({ kind: "wrong", text: `${o.title}: ` })}`}>{copy.tellWrong}</a></p>
          {describe(o) && <p>{describe(o)}</p>}
          <List heading={o.event ? copy.attend : copy.eligibility} items={o.eligibility} otherwise={copy.noEligibility} />
          {o.tips?.length > 0 && <List heading={copy.tips} items={o.tips} />}
        </article>
      </Main>
    </>
  );
}
