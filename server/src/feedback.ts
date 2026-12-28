import { randomUUID } from "node:crypto";
import { JsonFile } from "./store.js";

/** What someone's message is about, and where it stands. */
export const KINDS = { wrong: "Something's wrong", missing: "Something's missing", idea: "An idea" } as const;
export const STATES = { new: "New", planned: "Planned", done: "Done" } as const;
export type Kind = keyof typeof KINDS;
export type State = keyof typeof STATES;
/** `by` is there when the owner wrote down what someone told them somewhere else. */
export interface Message { id: string; day: string; kind: Kind; state: State; text: string; by?: "owner" }

export const isKind = (kind: unknown): kind is Kind => typeof kind === "string" && Object.hasOwn(KINDS, kind);
export const isState = (state: unknown): state is State => typeof state === "string" && Object.hasOwn(STATES, state);
export const MAX_TEXT = 1_000, MAX_MESSAGES = 2_000;

/** What people wrote, as plain lines. Signs that only change how text looks or runs are taken out. */
export const plain = (text: string) => text.replace(/\r\n?/g, "\n").replace(/[^\S\n]/g, " ").replace(/[\p{Cc}\p{Cs}\u202a-\u202e\u2066-\u2069]/gu, (c) => (c === "\n" ? c : "")).replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim();

/** What people told us. It holds their words and the day, and nothing about who they are. */
export class Feedback {
  private messages: Message[] = [];
  private readonly file: JsonFile<{ messages: Message[] }>;

  constructor(folder?: string) {
    this.file = new JsonFile(folder, "feedback.json", () => ({ messages: this.messages }));
    this.messages = this.file.start?.messages ?? [];
  }

  get saved(): boolean { return this.file.saved; }
  get full(): boolean { return this.messages.length >= MAX_MESSAGES; }

  /** Those in one state, or all of them, newest first. */
  with(state?: State): Message[] { return this.messages.filter((m) => !state || m.state === state).reverse(); }

  /** Saved at once: it is somebody's own words, and there are few of them. */
  add(kind: Kind, words: string, by?: "owner"): boolean {
    const text = plain(words);
    if (!text || text.length > MAX_TEXT || this.full) return false;
    this.messages.push({ id: randomUUID(), day: new Date().toISOString().slice(0, 10), kind, state: "new", text, ...(by && { by }) });
    this.file.save();
    return true;
  }

  move(id: string, state: State): void {
    const message = this.messages.find((m) => m.id === id);
    if (!message) return;
    message.state = state;
    this.file.save();
  }

  remove(id: string): void {
    this.messages = this.messages.filter((m) => m.id !== id);
    this.file.save();
  }
}
