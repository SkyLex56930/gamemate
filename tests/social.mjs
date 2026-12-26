import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

// Continue the isolated fixture from play.mjs. The simulated day is 25 March.
export async function testSocial({ sql, read, login, a, b, c, d, id, party, clock }) {
  await sql(`reset role;
    alter table public.profiles add column avatar_url text;
    alter table public.profile_privacy_settings add column allow_squad_invites boolean default true;
    create table public.squad_invites(squad_id uuid,recipient_id uuid,status text);
    create table public.squads(id uuid,owner_id uuid,status text,created_at timestamptz,max_members int);
    insert into public.squads values(${party},${a},'temporary',now(),6);
  `);
  const query = readFileSync(new URL("../SUPABASE_HB_SOCIAL_V35.sql", import.meta.url), "utf8");
  await sql(query.replaceAll("now()", "public.fake_time()"));
  const report = (days = 30) => read("public.hb_stats_v35(" + days + ")");
  const card = (p) => read("public.hb_player_card_v35(" + p + ")");
  const title = (v) => read("public.hb_title_v35(" + (v ? "'" + v + "'" : "null") + ")");
  await login(a);
  const own = await report();
  assert.equal(own.days.length, 30);
  assert.equal(
    own.days.reduce((n, x) => n + x.xp, 0),
    360,
  );
  assert.equal(
    own.days.reduce((n, x) => n + x.games, 0),
    6,
  );
  assert.equal(
    own.days.reduce((n, x) => n + x.seconds, 0),
    3900,
  );
  assert.equal(own.games[0].name, "Minecraft");
  assert.equal(own.games[0].games, 6);
  assert.equal(own.mates.length, 1);
  assert.equal(own.mates[0].games, 6);
  assert.equal(own.mates[0].action, "squad");
  assert.deepEqual(own.awards.regular, { value: 6, goal: 10, unlocked: false });
  assert.equal(own.awards.debut.unlocked, true);
  assert.equal((await report(7)).previous, 6);
  assert.equal((await report(7)).mates.length, 0);
  assert.equal((await report(90)).days.length, 90);
  for (const size of [0, 8, 120, null]) await assert.rejects(() => report(size), /not_allowed/);
  await assert.rejects(() => read("hb_play.milestones(" + b + ")"), /permission denied/);
  await assert.rejects(() => read("hb_play.grant_achievements(" + a + ")"), /permission denied/);
  await assert.rejects(() => sql("update hb_play.achievements set featured=true"), /permission denied/);
  assert.equal(await title("debut"), "debut");
  await assert.rejects(() => title("salute"), /title_locked/);
  assert.equal((await read("public.hb_journey_v35()")).title, "debut");
  await login(c);
  assert((await card(c)).awards.includes("marathon"));
  const other = await card(a);
  assert.deepEqual(other.awards, ["debut"]);
  assert.equal(other.title, "debut");
  for (const key of ["mates", "days", "missing", "previous", "xp", "seconds", "activity", "live"])
    assert(!Object.hasOwn(other, key));
  assert.deepEqual((await card(b)).awards, ["debut", "salute"]);
  for (const pair of [a + "," + b, b + "," + a]) {
    await sql("reset role;insert into public.user_blocks values(" + pair + ")");
    await login(a);
    assert.deepEqual((await report()).mates, []);
    await assert.rejects(() => card(b), /profile_unavailable/);
    await sql("reset role;delete from public.user_blocks");
  }
  async function change(query) {
    await sql("reset role;" + query);
    await login(a);
    return (await report()).mates[0]?.action;
  }
  assert.equal(await change("delete from public.squad_members where user_id=" + b), "invite");
  assert.equal(
    await change("insert into public.squad_invites values(" + party + "," + b + ",'pending')"),
    "pending",
  );
  assert.equal(
    await change("delete from public.squad_invites;update public.squads set max_members=3"),
    "profile",
  );
  assert.equal(await change("update public.squads set max_members=6,owner_id=" + d), "profile");
  assert.equal(await change("delete from public.squads"), "create");
  assert.equal(
    await change("insert into public.profile_privacy_settings values(" + b + ",true,false)"),
    "profile",
  );
  assert.equal(
    await change("delete from public.profile_privacy_settings;delete from public.friendships"),
    "profile",
  );
  await sql(`reset role;
    delete from public.squad_game_sessions where id=${id(30)};
    insert into hb_play.rounds select ${a},gen_random_uuid(),public.fake_time()-i*interval '1 day',
      '2026-03-25'::date-i,0 from generate_series(0,4) i;
    insert into hb_play.praise select ${c},${a},gen_random_uuid(),k from unnest(array['team','kind','comms']) k cross join generate_series(1,5);
  `);
  await login(a);
  const updated = await report();
  assert.equal(updated.missing, 6);
  assert.equal(
    updated.days.reduce((n, x) => n + x.seconds, 0),
    3000,
  );
  assert.deepEqual((await card(a)).awards, [
    "anchor",
    "debut",
    "heart",
    "regular",
    "rhythm",
    "salute",
    "signal",
  ]);
  await title("heart");
  await sql("reset role;delete from hb_play.praise where recipient=" + a);
  await login(a);
  assert.equal((await card(a)).title, "heart");
  assert.equal((await card(a)).badge.praise, 0);
  assert.equal(await title(null), null);
  assert.equal((await card(a)).title, null);
  await clock("2026-03-29 23:30");
  const dst = await report(7);
  assert.equal(dst.days.at(-1).day, "2026-03-30");
  assert.equal(dst.days[0].day, "2026-03-24");
  await sql(
    "reset role;insert into public.moderation_sanctions values(" +
      b +
      ",true,'suspension',public.fake_time(),null,null)",
  );
  await login(b);
  await assert.rejects(() => report(), /not_allowed/);
  await assert.rejects(() => card(a), /profile_unavailable/);
  await login(a);
  await assert.rejects(() => card(b), /profile_unavailable/);
  await sql("reset role;set role anon");
  for (const test of [() => report(), () => card(b), () => title("debut")])
    await assert.rejects(test, /permission denied/);
  console.log(
    "Private rolling history, XP cap, missing durations, DST, invitations, 8 achievements, title and card permissions passed",
  );
}
