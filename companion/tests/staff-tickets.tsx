// Offline interaction test. No session or network connection is required.
import { createRoot } from "react-dom/client";
import { StaffDesk } from "../src/staff/Desk";
import "../src/App.css";
import "../src/CompanionV8.css";
import "../src/Companion2026.css";
import "../src/Hushback.css";
import "../src/Interior.css";
import "../src/Hub.css";
const staff = [
  { user_id: "mod", role: "moderator", is_active: true, username: "Nova" },
];
const now = () => new Date().toISOString();
const ticket = (id: number, status = "open") => ({
  id,
  subject: "Question " + id,
  category: "technical",
  user_id: "player",
  assigned_to: null,
  priority: "normal",
  status,
  created_at: now(),
  updated_at: now(),
});
const tables = {
  support_tickets: [ticket(10), ticket(9, "closed")],
  profiles: [{ id: "player", username: "Echo" }],
  support_ticket_messages: [
    {
      id: 1,
      ticket_id: 10,
      body: "Bonjour",
      sender_id: "player",
      sender_kind: "user",
      created_at: now(),
    },
  ],
  user_reports: [],
};
let enabled = false,
  reads = 0,
  sendError = true;
const channels = new Set();
const mock = {
  channel() {
    return {
      on(_, spec, fn) {
        this.spec = spec;
        this.fn = fn;
        return this;
      },
      subscribe() {
        channels.add(this);
        return this;
      },
    };
  },
  removeChannel(c) {
    channels.delete(c);
  },
  from(name) {
    if (name.startsWith("support_")) reads++;
    let rows = tables[name].slice();
    return {
      select() {
        return this;
      },
      eq(k, v) {
        rows = rows.filter((i) => i[k] === v);
        return this;
      },
      in(k, vs) {
        rows = rows.filter((i) => vs.includes(i[k]));
        return this;
      },
      order(k) {
        if (k === "id") rows.sort((a, b) => b.id - a.id);
        return this;
      },
      range(a, b) {
        rows = rows.slice(a, b + 1);
        return this;
      },
      limit(n) {
        rows = rows.slice(0, n);
        return this;
      },
      then(done) {
        done({ data: structuredClone(rows), count: rows.length, error: null });
      },
    };
  },
  async rpc(name, p) {
    if (name === "get_admin_staff_state")
      return { data: enabled ? { staff, channels: [] } : null };
    if (name === "set_my_admin_presence") return {};
    const row = tables.support_tickets.find((i) => i.id === p.p_ticket_id);
    if (!row) throw Error("wrong ticket");
    if (name === "send_support_ticket_message") {
      if (sendError) return { error: { message: "offline" } };
      tables.support_ticket_messages.push({
        ticket_id: row.id,
        id: 2,
        sender_id: "mod",
        sender_kind: "staff",
        body: p.p_body,
        created_at: now(),
      });
    } else if (name === "admin_update_support_ticket") {
      for (const field of ["status", "assigned_to", "priority"])
        if (p["p_" + field]) row[field] = p["p_" + field];
    } else throw Error(name);
    return { data: null };
  },
};
const root = createRoot(document.querySelector("#panel")!);
const q = (s: string) => document.querySelector<HTMLElement>(s);
const button = (s: string) =>
  Array.from(document.querySelectorAll("button")).find((el) =>
    el.textContent?.includes(s),
  );
const check = (v: unknown, msg: string) => {
  if (!v) throw Error(msg);
};
async function until(test: () => unknown, name: string) {
  for (let n = 0; n < 100; n++) {
    await new Promise((r) => setTimeout(r, 25));
    if (test()) return;
  }
  throw Error(name);
}
const choose = (selector: string, value: string) => {
  const el = q(selector)!;
  Object.getOwnPropertyDescriptor(
    Object.getPrototypeOf(el),
    "value",
  )!.set!.call(el, value);
  el.dispatchEvent(
    new Event(el.tagName === "SELECT" ? "change" : "input", { bubbles: true }),
  );
};
async function run() {
  root.render(<StaffDesk userId="player" key="player" client={mock} />);
  await until(() => q(".md-empty"), "gate");
  check(!reads && !channels.size, "player read");
  enabled = true;
  root.render(<StaffDesk desktop key="mod" userId="mod" client={mock} />);
  await until(() => q(".md-ticket-count")?.textContent === "1", "active badge");
  button("Tickets")!.click();
  await until(() => button("Question 10"), "ticket from other account");
  check(!button("Question 9"), "archives leaked");
  button("Question 10")!.click();
  await until(
    () => q(".md-ticket-feed")?.textContent?.includes("Bonjour"),
    "message",
  );
  for (const width of [320, 375, 720, 980, 1100]) {
    q("#panel")!.style.width = width + "px";
    for (const el of document.querySelectorAll(
      ".md-desk, .md-tickets, .md-desk nav, .md-ticket-reply, .md-tickets article",
    ))
      check(
        el.scrollWidth <= el.clientWidth + 2,
        "overflow " + el.className + " " + width,
      );
  }
  tables.support_tickets.unshift(ticket(11));
  for (const sub of channels)
    if (sub.spec.table === "support_tickets") sub.fn();
  await until(
    () => button("Question 11") && q(".md-ticket-count")?.textContent === "2",
    "live ticket",
  );
  check(q("article h2")?.textContent === "Question 10", "selection changed");
  button("Prendre en charge")!.click();
  await until(
    () => q("article")?.textContent?.includes("Suivi par Nova"),
    "assignment",
  );
  choose("textarea", "Réponse de test");
  await until(() => !button("Envoyer la réponse")?.disabled, "form");
  button("Envoyer la réponse")!.click();
  await until(() => q(".md-error"), "network error");
  check(q("textarea").value === "Réponse de test", "lost draft");
  sendError = false;
  button("Envoyer la réponse")!.click();
  await until(
    () => q(".md-from-staff")?.textContent?.includes("Réponse de test"),
    "reply",
  );
  q("summary")!.click();
  choose("select[name=status]", "closed");
  button("Enregistrer")!.click();
  await until(() => button("Confirmer l’archivage"), "confirmation");
  check(tables.support_tickets[1].status === "in_progress", "early close");
  button("Confirmer l’archivage")!.click();
  await until(
    () => !button("Question 10") && q(".md-ticket-count")?.textContent === "1",
    "close",
  );
  choose("aside select", "archive");
  await until(() => button("Question 10"), "archive");
  button("Question 10")!.click();
  await until(() => button("Rouvrir le ticket"), "archived view");
  check(!q("textarea"), "archived composer");
  button("Rouvrir le ticket")!.click();
  await until(
    () => q(".md-ticket-count")?.textContent === "2" && !button("Question 10"),
    "reopen",
  );
  enabled = false;
  window.dispatchEvent(new Event("focus"));
  await until(() => !q("nav") && !channels.size, "access revocation");
  document.body.dataset.layout = "passed";
}
run().catch((e) => {
  document.body.dataset.layout = "error " + e.message;
});
