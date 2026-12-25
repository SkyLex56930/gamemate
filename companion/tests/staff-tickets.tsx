// Offline interaction test. No session or network connection is required.
import { createRoot } from "react-dom/client";
import { StaffDesk } from "../src/staff/Desk";
import SupportPage from "../src/pages/SupportPage";
import { supabase } from "../src/lib/supabase";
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
  sendError = true,
  replyCalls = 0,
  createCalls = 0;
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
    if (name === "create_support_ticket") {
      createCalls++;
      tables.support_tickets.unshift(ticket(12));
      return {
        error: {
          code: "23505",
          message: "support_tickets_one_active_per_player",
        },
      };
    }
    const row = tables.support_tickets.find((i) => i.id === p.p_ticket_id);
    if (!row) throw Error("wrong ticket");
    if (name === "send_support_ticket_message") {
      replyCalls++;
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
      if (
        p.p_status === "open" &&
        tables.support_tickets.some(
          (t) =>
            t.id !== row.id &&
            t.user_id === row.user_id &&
            !["closed", "resolved"].includes(t.status),
        )
      ) {
        return {
          error: {
            code: "23505",
            message: "support_tickets_one_active_per_player",
          },
        };
      }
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
  tables.support_tickets.unshift({ ...ticket(11), user_id: "another" });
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
  tables.support_tickets[0].user_id = "player";
  button("Rouvrir le ticket")!.click();
  await until(
    () => q(".md-error")?.textContent?.includes("déjà un ticket actif"),
    "reopen conflict",
  );
  check(
    tables.support_tickets[1].status === "closed",
    "reopen must leave archive unchanged",
  );
  tables.support_tickets[0].user_id = "another";
  button("Rouvrir le ticket")!.click();
  await until(
    () => q(".md-ticket-count")?.textContent === "2" && !button("Question 10"),
    "reopen",
  );
  enabled = false;
  window.dispatchEvent(new Event("focus"));
  await until(() => !q("nav") && !channels.size, "access revocation");
  Object.assign(supabase, mock);
  const active = tables.support_tickets[1];
  const before = replyCalls;
  root.render(
    <SupportPage
      session={{ user: { id: "player" } }}
      onLogin={() => {}}
      onSettings={() => {}}
    />,
  );
  await until(
    () => button("Voir le ticket #10") && q(".aid-composer"),
    "active request",
  );
  choose(".aid-filters select", "done");
  await until(() => q(".aid-closed"), "closed filter");
  check(
    !q(".aid-composer") && !button("Nouveau ticket"),
    "filters must not bypass limit",
  );
  button("Voir le ticket #10")!.click();
  await until(() => q(".aid-composer"), "resume ticket");
  choose(".aid-composer textarea", "Mon brouillon");
  for (const status of ["in_progress", "waiting_user", "resolved", "closed"]) {
    active.status = status;
    window.dispatchEvent(new Event("focus"));
    const finished = ["resolved", "closed"].includes(status);
    await until(
      () =>
        finished
          ? q(".aid-closed strong")?.textContent?.includes(
              status === "closed" ? "fermé" : "résolu",
            )
          : q(".aid-composer"),
      "state " + status,
    );
    check(!!q(".aid-composer") !== finished, "composer " + status);
    check(!!button("Nouveau ticket") === finished, "new " + status);
    if (finished)
      check(
        q(".aid-closed")?.textContent?.includes("Mon brouillon"),
        "draft after closure",
      );
  }
  check(replyCalls === before, "draft was sent");
  button("Nouveau ticket")!.click();
  await until(() => q("dialog[open]"), "new dialog");
  choose(".aid-create input", "Test");
  choose(".aid-create textarea", "Question de test");
  await until(
    () => !q(".aid-create button[type=submit]")?.disabled,
    "new submit",
  );
  q(".aid-create button[type=submit]")!.click();
  await until(
    () => q(".aid-create [role=alert]")?.textContent?.includes("#12"),
    "duplicate on another device",
  );
  check(
    createCalls === 1 && q(".aid-create button[type=submit]")?.disabled,
    "duplicate submit",
  );
  button("Annuler")!.click();
  await until(
    () => button("Voir le ticket #12") && !q("dialog[open]"),
    "switch to active request",
  );
  document.body.dataset.layout = "passed";
}
run().catch((e) => {
  document.body.dataset.layout = "error " + e.message;
});
