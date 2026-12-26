import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

export async function testBeta({ sql, read, login, a, b, c, d, clock }) {
  await sql(`reset role; delete from public.user_blocks; delete from public.moderation_sanctions;
    create function public.is_admin_role() returns boolean language sql stable as $$
      select auth.uid()=${d}::uuid $$;`);
  await clock("2026-04-04 10:00");
  await sql(
    readFileSync(new URL("../SUPABASE_HB_BETA_V37.sql", import.meta.url), "utf8").replaceAll(
      "now()",
      "public.fake_time()",
    ),
  );
  const list = (area = "board", filter = "all", query = "", page = 0) =>
    read(`public.hb_beta_list_v37('${area}','${filter}','${query}','votes',${page})`);
  const submit = (title = "Le salon idéal") =>
    read(`public.hb_beta_submit_v37('Vocal','${title}','Permettre de régler chaque volume')`);
  const denied = () => assert.rejects(list, /not_allowed|permission denied/);
  await sql("reset role;set qa.actor='';set role anon");
  await denied();
  await sql("reset role;set role authenticated");
  await denied();
  await login(a);
  await assert.rejects(() => sql("select * from hb_play.beta_ideas"), /permission denied/);
  await assert.rejects(() => sql("delete from hb_play.beta_votes"), /permission denied/);
  await assert.rejects(() => submit("      a    "), /invalid_text/);
  const id = await submit();
  const vote = (support = true) => read(`public.hb_beta_vote_v37('${id}',${support})`);
  const decide = (version, state, reason = "") =>
    read(`public.hb_beta_decide_v37('${id}',${version},'${state}','${reason}')`);
  await assert.rejects(() => submit("LE SALON   IDÉAL"), /duplicate_idea/);
  assert.equal((await list()).total, 0);
  assert.equal((await list("mine")).items[0].state, "pending");
  await login(b);
  await assert.rejects(() => list("staff"), /not_allowed/);
  await assert.rejects(() => decide(1, "open"), /not_allowed/);
  await assert.rejects(() => decide(1, "withdrawn"), /report_changed/);
  await assert.rejects(() => vote(), /unavailable/);
  assert.equal((await list("mine")).total, 0);
  assert.equal((await list("board", "pending")).total, 0);
  await login(d);
  assert.equal((await list("staff", "pending")).total, 1);
  await assert.rejects(() => decide(1, "planned"), /report_changed/);
  await assert.rejects(() => decide(1, "declined"), /reason_required/);
  await decide(1, "open");
  await assert.rejects(() => decide(1, "declined", "Trop tard"), /report_changed/);
  await login(a);
  await assert.rejects(() => vote(), /unavailable/);
  await login(b);
  await vote();
  await vote();
  assert.equal((await list()).items[0].votes, 1);
  assert.equal((await list()).items[0].voted, true);
  await vote(false);
  await vote(false);
  assert.equal((await list()).items[0].votes, 0);
  await vote();
  await login(c);
  const result = await list("board", "open", "SALON");
  assert.equal(result.items[0].voted, false);
  assert.equal(result.items[0].mine, false);
  for (const actor of [a, b, c, d]) assert.ok(!JSON.stringify(result).includes(actor.slice(1, -1)));
  assert.equal((await list("board", "open", "%", 0)).total, 0);
  assert.equal((await list("board", "open", "", 1)).items.length, 0);
  for (const pair of [
    [c, a],
    [a, c],
  ]) {
    await sql(`reset role;insert into public.user_blocks values(${pair});set role authenticated`);
    assert.equal((await list()).total, 0);
    await assert.rejects(() => vote(), /unavailable/);
    await sql("reset role;delete from public.user_blocks;set role authenticated");
  }
  await login(d);
  await decide(2, "planned");
  await login(c);
  await assert.rejects(() => vote(), /unavailable/);
  await login(d);
  await decide(3, "done");
  await decide(4, "declined", "Retour privé");
  await login(b);
  assert.equal((await list()).total, 0);
  await login(a);
  assert.equal((await list("mine")).items[0].reason, "Retour privé");
  await login(d);
  await decide(5, "open");
  await login(a);
  assert.equal((await list()).items[0].reason, null);
  await decide(6, "withdrawn");
  assert.equal((await list()).total, 0);
  await login(d);
  await assert.rejects(() => decide(7, "open"), /report_changed/);
  await login(a);
  await submit("Un deuxième test");
  await submit("Un troisième test");
  await assert.rejects(() => submit("Une limite"), /idea_limit/);
  await clock("2026-04-05 10:01");
  await submit("Une limite");
  await sql(
    `reset role;insert into public.moderation_sanctions values(${a},true,'mute',public.fake_time(),null,null);set role authenticated;`,
  );
  await assert.rejects(() => submit("Test modéré"), /not_allowed/);
  await sql("reset role;update public.moderation_sanctions set sanction_type='ban';set role authenticated");
  await denied();
  console.log("Beta privacy, moderation, roles, duplicate votes, blocks, withdrawal and limits passed");
}
