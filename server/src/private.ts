import { createHash, timingSafeEqual } from "node:crypto";
import type { RequestHandler } from "express";
import { limiter } from "./limiter.js";

const MIN_PASSWORD = 12;
const hash = (text: string) => createHash("sha256").update(text).digest();

/** One of the owner's own pages. Its body must already be safe HTML. */
export const page = (title: string, body: string) => `<!DOCTYPE html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title} · Hebanam</title><link rel="icon" href="/favicon.svg" type="image/svg+xml"><style>${CSS}</style></head><body><main>${body}</main></body></html>`;

/** Puts the owner's pages behind one password, and stops anyone who guesses, whichever page they try. */
export function ownerOnly(password = ""): (title: string, show: RequestHandler) => RequestHandler {
  const limit = limiter(20);
  return (title, show) => (req, res, next) => {
    res.set({
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; font-src 'self'; img-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex",
    }).type("html");
    if (password.length < MIN_PASSWORD) return void res.status(503).send(page(title, `<h1>${title}</h1><p>Set NUMBERS_PASSWORD first. Use ${MIN_PASSWORD} characters or more.</p>`));
    if (limit.over(req)) return void res.status(429).send(page(title, "<h1>Too many tries</h1><p>Wait 10 minutes.</p>"));
    const [, given] = /^Basic (.+)$/i.exec(req.headers.authorization ?? "") ?? [];
    const right = !!given && timingSafeEqual(hash(Buffer.from(given, "base64").toString().replace(/^[^:]*:/, "")), hash(password)); // any user name will do
    if (right) return show(req, res, next);
    if (given) limit.spend(req);
    // Every page asks in the same name, so a browser that has the password for one uses it for the others.
    res.status(401).set("WWW-Authenticate", 'Basic realm="Hebanam numbers", charset="UTF-8"').send(page(title, `<h1>${title}</h1><p>Enter the password to see them.</p>`));
  };
}

// The same colours and font as website/app/brand.css.
const CSS = `@font-face{font-family:Manrope;font-weight:400;font-display:swap;src:url(/fonts/manrope-regular.woff2)}@font-face{font-family:Manrope;font-weight:700;font-display:swap;src:url(/fonts/manrope-bold.woff2)}
:root{color-scheme:light dark;--ink:#1b254b;--muted:#606e66;--rule:#e4e2da;--edge:#606e66;--bg:#fff;--link:#0d5d55}
@media(prefers-color-scheme:dark){:root{--ink:#f5f1e7;--muted:#d0d0c8;--rule:#293a68;--edge:#8b97b8;--bg:#0b1226;--link:#52e0bc}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:1rem/1.55 Manrope,system-ui,sans-serif}
main{max-width:820px;margin:auto;padding:48px 20px 80px}h1{margin:0;font-size:2.5rem;letter-spacing:-.02em;line-height:1.1}h2{margin:48px 0 8px;font-size:1.25rem}
p{max-width:38em;color:var(--muted)}strong{color:var(--ink)}a{color:var(--link)}.wide{overflow-x:auto}table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
th,td{padding:10px 0 10px 16px;text-align:right;white-space:nowrap;border-bottom:1px solid var(--rule)}thead th{font-weight:400;color:var(--muted)}
tbody th{padding-left:0;text-align:left;font-weight:700}.inner th{padding-left:20px;font-weight:400}.inner{color:var(--muted)}
.said{margin:0;padding:0;list-style:none}.said li{padding:20px 0;border-bottom:1px solid var(--rule)}.said p{margin:0;overflow-wrap:anywhere}.said .text{color:var(--ink);white-space:pre-line}
form{margin:0}.said+details{margin-top:32px}.said form{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}button,select,textarea{font:inherit;color:inherit;background:none;border:1px solid var(--edge);border-radius:10px}button{min-height:40px;padding:6px 16px;font-weight:700;cursor:pointer}
summary{display:inline-block;padding:8px 0;font-weight:700;color:var(--link);text-decoration:underline;cursor:pointer}.add label{display:block;margin:12px 0 4px}.add select{min-height:44px;padding:0 10px;background:var(--bg)}.add textarea{display:block;width:100%;max-width:38em;min-height:120px;padding:10px 12px}.add button{margin-top:12px}
:focus-visible{outline:3px solid var(--link);outline-offset:2px}
@media(max-width:560px){th{white-space:normal}th,td{padding-left:12px}}`;
