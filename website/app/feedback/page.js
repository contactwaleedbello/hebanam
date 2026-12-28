import { Header, Main } from "../../components/parts";
import { copy, MAX_FEEDBACK } from "../../lib/copy.mjs";

export const metadata = { title: copy.feedbackTitle, description: copy.feedbackAbout };

// A plain form, so it works without scripts too: the server then sends the visitor back to #thanks.
export default function FeedbackPage() {
  return (
    <>
      <Header />
      <Main>
        <h1>{copy.feedback}</h1>
        <section id="thanks"><h2 tabIndex={-1}>{copy.tellThanks}</h2><p><a href="/feedback/">{copy.tellAgain}</a></p></section>
        <form className="tell" id="tell" action="/feedback" method="post">
          <fieldset>
            <legend>{copy.tellKind}</legend>
            <div className="picks">{copy.tellKinds.map(([kind, label]) => <label className="chip" key={kind}><input type="radio" name="kind" value={kind} required />{label}</label>)}</div>
          </fieldset>
          <label htmlFor="text">{copy.tellText}</label>
          <textarea id="text" name="text" rows="6" maxLength={MAX_FEEDBACK} aria-describedby="private" required />
          <p className="quiet" id="private">{copy.tellPrivate}</p>
          <button className="button filled">{copy.tellSend}</button>
          <p role="status" />
        </form>
      </Main>
    </>
  );
}
