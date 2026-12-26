import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

// Isolated PGlite only. No live RPC, account or real season is used here.
export async function testSeason({ sql, read, login, a, b, c, party, clock, round, cheer }) {
  await sql(`reset role;
    delete from public.moderation_sanctions;
    delete from public.user_blocks;
    delete from public.friendships;
    delete from public.squad_members;
    insert into public.squad_members values(${party},${a}),(${party},${b});
    insert into public.squads values(${party},${a},'temporary',now(),6);
    insert into public.friendships values(${b},${a},'accepted'),(${a},${c},'pending');`);
  const raw = readFileSync(new URL("../SUPABASE_HB_SEASON_V36.sql", import.meta.url), "utf8");
  await sql(raw.replaceAll("now()", "public.fake_time()"));
  const view = (group = "all", period = "season") =>
    read("public.hb_season_v36('" + group + "','" + period + "')");
  const list = (flag) => read("public.hb_season_visibility_v36(" + flag + ")");
  const count = async () => {
    await sql("reset role");
    const n = await read(
      "(select count(*) from public.user_cosmetics u join public.profile_cosmetics p on p.id=u.cosmetic_id where p.slug like 'hb_s1_%' and u.user_id=" +
        a +
        ")",
    );
    await login(a);
    return n;
  };
  await sql("set role anon");
  await assert.rejects(() => view(), /permission denied/);
  await assert.rejects(() => list(true), /permission denied/);
  await login(a);
  await assert.rejects(() => sql("update hb_play.season_one set opens_at=now()"), /permission denied/);
  await assert.rejects(
    () => sql("insert into hb_play.s1_days values(" + a + ",current_date,3,true)"),
    /permission denied/,
  );
  await assert.rejects(() => list(true), /season_closed/);
  await round(99, "2026-04-04 10:00", "2026-04-04 10:20");
  assert.deepEqual(await view(), { phase: "preview" });
  assert.equal(await count(), 0);
  await sql("reset role;update hb_play.season_one set opens_at='2026-04-05 10:00+01'");
  await login(a);
  assert.deepEqual(await view(), { phase: "preview" });
  await clock("2026-04-05 10:00");
  assert.equal((await view()).points, 0);
  await assert.rejects(() => view("secret"), /invalid_filter/);
  await assert.rejects(() => view("friends", "other"), /invalid_filter/);
  await round(100, "2026-04-05 10:00", "2026-04-05 10:02");
  assert.equal((await view()).today, 0);
  await round(101, "2026-04-05 10:10", "2026-04-05 10:30");
  assert.equal((await view()).points, 40);
  assert.deepEqual((await view()).rows, []);
  await list(true);
  await login(b);
  await list(true);
  assert.deepEqual(
    (await view()).rows.map((r) => r.place),
    [1, 1],
  );
  await login(a);
  const xp = await read("public.hb_journey_v33()->>'xp'");
  await cheer(b, 101);
  assert.equal(await read("public.hb_journey_v33()->>'xp'"), xp);
  assert.equal((await view()).today, 70);
  await round(102, "2026-04-05 10:40", "2026-04-05 11:10");
  assert.equal((await view()).today, 100);
  assert.equal(await count(), 1);
  await round(103, "2026-04-05 11:15", "2026-04-05 11:45");
  await round(104, "2026-04-05 12:00", "2026-04-05 12:30");
  assert.equal((await view()).today, 100);
  await login(b);
  assert.equal((await view()).today, 100);
  await login(c);
  await list(true);
  await sql(
    `reset role;insert into hb_play.rounds values(${c},gen_random_uuid(),public.fake_time(),'2026-04-05',50)`,
  );
  await login(a);
  assert.equal((await view()).rows.length, 3);
  assert.deepEqual(Object.keys((await view()).rows[0]).sort(), ["name", "place", "points", "self"]);
  for (const scope of ["friends", "squad"]) assert.equal((await view(scope)).rows.length, 2);
  for (const pair of [
    [a, b],
    [b, a],
  ]) {
    await sql("reset role;insert into public.user_blocks values(" + pair.join(",") + ")");
    await login(a);
    assert.equal((await view("friends")).rows.length, 1);
    assert.equal((await view()).rows.length, 2);
    await sql("reset role;delete from public.user_blocks");
  }
  await login(b);
  await list(false);
  await login(a);
  assert.equal((await view("squad")).rows.length, 1);
  await clock("2026-04-05 23:00");
  assert.equal((await view()).today, 0);
  assert.equal((await view("all", "week")).rows.length, 0);
  assert.equal((await view("all", "month")).rows.length, 2);
  for (let i = 1; i <= 14; i++) {
    const day = "2026-04-" + String(5 + i).padStart(2, "0");
    await clock(day + " 14:00");
    await sql(
      `reset role;insert into hb_play.rounds select ${a},gen_random_uuid(),public.fake_time(),'${day}',50 from generate_series(1,3)`,
    );
    await login(a);
    if ([3, 8, 14].includes(i)) assert.equal(await count(), i === 3 ? 2 : i === 8 ? 3 : 4);
  }
  await clock("2026-06-04 10:00");
  await sql(
    "reset role;insert into hb_play.rounds values(" +
      a +
      ",gen_random_uuid(),public.fake_time(),'2026-06-04',50)",
  );
  await login(a);
  const result = await view();
  assert.equal(result.phase, "ended");
  assert.equal(result.points, 1500);
  assert.equal(await count(), 4);
  await list(false);
  assert.equal((await view()).position, null);
  await assert.rejects(() => list(true), /season_closed/);
  await sql(
    "reset role;insert into public.moderation_sanctions values(" +
      c +
      ",true,'ban',public.fake_time(),null,null)",
  );
  await login(a);
  assert.deepEqual((await view()).rows, []);
  await login(c);
  await assert.rejects(() => view(), /not_allowed/);
  console.log(
    "Season preview, denied writes, real round checks, midnight, 60-day cutoff, cap, 4 prizes, XP isolation, ties, periods, scopes, opt-out, bans and blocks passed",
  );
}
