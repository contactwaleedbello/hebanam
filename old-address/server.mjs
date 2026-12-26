// The address the site had when it was called Posivio. It keeps nothing and shows nothing of its own.
// What an assistant asks is passed on to the Hebanam app, so nobody who has the old link is cut off.
// Anyone who opens a page is sent to the same page at the new address.
import { createServer } from "node:http";

const { NEW_APP = "hebanam", NEW_URL = "https://hebanam.fly.dev", HOST = "::", PORT = "3000" } = process.env;
const FOR_ASSISTANTS = /^\/(?:mcp|authorize|token|register|revoke|health|\.well-known\/.+)\/?$/;

createServer((req, res) => {
  req.resume();
  const address = req.url.startsWith("/") ? req.url : "/", [path] = address.split("?");
  if (path === "/up") return res.end("ok"); // Fly asks whether this app runs
  // Someone who opens the link itself in a browser wants the homepage.
  const opened = /^\/mcp\/?$/.test(path) && req.method === "GET" && /\btext\/html\b/i.test(req.headers.accept ?? "");
  // Fly sees this header and sends the same request to the other app. "state" says which way it came.
  if (FOR_ASSISTANTS.test(path) && !opened) return res.writeHead(200, { "fly-replay": `app=${NEW_APP};state=old` }).end();
  // "#posivio" shows the line that says the name has changed. Browsers must not remember this for ever, so it can be undone.
  res.writeHead(301, { Location: `${NEW_URL}${opened ? "/" : address}#posivio`, "Cache-Control": "no-store" }).end();
}).listen(Number(PORT), HOST);

for (const signal of ["SIGTERM", "SIGINT"]) process.on(signal, () => process.exit(0));
