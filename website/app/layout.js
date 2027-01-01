import { readFileSync } from "node:fs";
import path from "node:path";
import { preload } from "react-dom";
import { Footer } from "../components/parts";
import { copy, ENDPOINT } from "../lib/copy.mjs";

const read = (...file) => readFileSync(path.resolve(process.cwd(), ...file), "utf8");
// The styles sit inside the page, so nothing has to load before it can be read. Only the fonts come later.
const css = [read("app", "brand.css"), read("app", "site.css")].join("").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
const USED = ["copied", "copyFailed", "closed", "closesToday", "oneDay", "days", "countOpen", "countOne", "countFew", "countFewOne", "countNone", "countClosest", "countNothing", "countMeant", "more", "moreLab", "moreLabs", "counted", "notCounted", "notCountedAsked", "stopCounting", "startCounting",
  "fits", "fitsAnywhere", "fitsOutside", "fitsWho", "fitsPlace", "fitsUnknown", "fitsResearch", "fitsTeam", "fitsWork", "fitsJoin", "fitsSoon", "noAmount", "beyondCopied", "reading", "cvFailed", "siteOdd", "siteFailed", "siteBusy", "tooLittle", "lookingFor", "aboutMe", "aboutPlace", "aboutTopics", "aboutWant", "request", "lookedFor", "tellBusy", "tellFailed", "forWho", "forWomen", "forYoung", "forJob"];
const words = JSON.stringify(Object.fromEntries(USED.map((name) => [name, copy[name]]))).replaceAll("<", "\\u003c");
// One script: matching, then searching, then what the pages do.
const code = ["match.js", "find.js", "site.js"].map((file) => read("scripts", file).replace(/^import .*$/gm, "").replace(/^export /gm, "")).join("");
const script = `(words => {${code}})(${words});`;
// While developing, Next.js reads the page first, so ours waits for it.
const inline = process.env.NODE_ENV === "development" ? `addEventListener("load", () => setTimeout(() => {${script}}, 500))` : script;

// What WhatsApp, LinkedIn, Facebook and X show when someone shares a link. Each page adds its own title and description.
export const metadata = {
  metadataBase: new URL("/", ENDPOINT),
  openGraph: { type: "website", siteName: copy.brand, locale: "en_GB", images: [{ url: "/preview.png", width: 1200, height: 630, alt: copy.previewAlt }] },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }) {
  for (const weight of ["regular", "bold"]) preload(`/fonts/manrope-${weight}.woff2`, { as: "font", type: "font/woff2", crossOrigin: "anonymous" });
  return (
    <html lang="en-GB" suppressHydrationWarning>
      <head>
        <link rel="icon" href="/favicon.ico" sizes="32x32" /><link rel="icon" href="/favicon.svg" type="image/svg+xml" /><link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <style dangerouslySetInnerHTML={{ __html: css }} />
      </head>
      <body>
        <a className="skip" href="#main">{copy.skip}</a>
        {children}
        <Footer />
        <script data-site="" dangerouslySetInnerHTML={{ __html: inline }} />
      </body>
    </html>
  );
}
