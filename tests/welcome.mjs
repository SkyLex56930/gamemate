import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

// Synthetic accounts and an isolated game catalog in PGlite only.
export async function testWelcome({ sql, read, login, a, b, c, d }) {
  await sql(`reset role;
    delete from public.user_blocks;
    delete from public.moderation_sanctions;
    alter table auth.users add column created_at timestamptz not null default now()-interval '2 days';
    update auth.users set created_at=now()+interval '1 minute' where id=${b};
    create table public.user_games (
      id bigserial primary key,user_id uuid,game_id bigint,platform_id bigint,is_primary boolean,
      rank_text text,role_text text,mode_text text,mic_enabled boolean,crossplay_enabled boolean,
      unique(user_id,game_id,platform_id)
    );
    grant usage on schema auth to authenticated;
    grant select,insert,update,delete on public.user_games to authenticated;
    grant usage on sequence public.user_games_id_seq to authenticated;
    alter table public.user_games enable row level security;
    create policy my_games on public.user_games to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
    create table public.platforms(id bigint primary key,name text);
    insert into public.platforms values(1,'PC'),(2,'Console');
    grant select on public.platforms,public.games to authenticated;
    create function public.save_my_games_v22(p_games jsonb) returns setof public.user_games
    language plpgsql security invoker as $$
    begin
      delete from public.user_games where user_id=auth.uid();
      return query insert into public.user_games(user_id,game_id,platform_id,is_primary,rank_text,role_text,mode_text,mic_enabled,crossplay_enabled)
        select auth.uid(),game_id,platform_id,is_primary,rank_text,role_text,mode_text,mic_enabled,crossplay_enabled
        from jsonb_populate_recordset(null::public.user_games,p_games) returning *;
    end $$;
    create function public.find_mates_profiles(p_game_id bigint,p_platform_id bigint,p_allow_crossplay boolean)
    returns table(user_id uuid,display_name text,username text,platform_name text,mode_text text,platform_id bigint,is_primary boolean)
    language sql security definer as $$
      select g.user_id,p.display_name,p.username,pl.name,g.mode_text,g.platform_id,g.is_primary
      from public.user_games g join public.profiles p on p.id=g.user_id
      join public.platforms pl on pl.id=g.platform_id
      where g.game_id=p_game_id and (g.platform_id=p_platform_id or (p_allow_crossplay and g.crossplay_enabled))
        and not exists(select from public.profile_privacy_settings where user_id=g.user_id and not show_games)
    $$;
    delete from public.profile_privacy_settings;
  `);
  await sql(readFileSync(new URL("../SUPABASE_HB_WELCOME_V38.sql", import.meta.url), "utf8"));
  const run = (uid, action, args = "") => read(`public.hb_welcome_v38(${uid},'${action}'${args})`);
  const game = {
    game_id: 5,
    platform_id: 1,
    is_primary: true,
    rank_text: null,
    role_text: null,
    mode_text: "Détente",
    mic_enabled: false,
    crossplay_enabled: false,
  };
  const save = (uid, items, before = []) =>
    run(uid, "games", `,'${JSON.stringify(items)}','${JSON.stringify(before)}'`);
  const find = (uid, platform = 1) => run(uid, "search", ",null,null,5," + platform);
  const count = async (uid) => {
    await sql("reset role");
    const result = await read(
      `(select count(*) from public.user_cosmetics u join public.profile_cosmetics p on p.id=u.cosmetic_id where u.user_id=${uid} and p.slug='hb_first_signal')`,
    );
    await login(uid);
    return result;
  };
  await sql("set role anon");
  await assert.rejects(() => run(a, "check"), /permission denied/);
  await login(a);
  assert.equal((await run(a, "check")).offer, false);
  await assert.rejects(() => run(b, "check"), /not_allowed/);
  await assert.rejects(() => sql("select * from hb_play.guide_progress"), /permission denied/);
  await assert.rejects(() => read("hb_play.guide_games(" + b + ")"), /permission denied/);
  await assert.rejects(() => find(a), /guide_missing/);
  await login(b);
  assert.equal((await run(b, "check")).offer, true);
  assert.equal((await run(b, "visit")).stage, 0);
  assert.equal((await run(b, "check")).offer, false);
  await assert.rejects(() => find(b), /invalid_guide_step/);
  assert.equal((await run(b, "start")).stage, 1);
  await assert.rejects(() => run(b, "audio"), /invalid_guide_step/);
  await assert.rejects(() => save(b, []), /choose_game/);
  const saved = await save(b, [game]);
  assert.equal(saved.stage, 2);
  assert.deepEqual(saved.games, [game]);
  await assert.rejects(() => save(b, [{ ...game, game_id: 4 }]), /games_changed/);
  assert.deepEqual((await run(b, "visit")).games, [game]);
  await assert.rejects(() => find(b), /invalid_guide_step/);
  assert.equal((await run(b, "audio")).stage, 3);
  assert.equal(await count(b), 0);
  await assert.rejects(() => find(b, 2), /games_changed/);
  await sql(
    "reset role; update public.profile_cosmetics set is_active=false where slug='hb_first_signal';set role authenticated",
  );
  await assert.rejects(() => find(b), /reward_unavailable/);
  assert.equal((await run(b, "visit")).stage, 3);
  await sql(
    "reset role; update public.profile_cosmetics set is_active=true where slug='hb_first_signal';set role authenticated",
  );
  assert.deepEqual((await find(b)).matches, []);
  assert.equal((await find(b)).stage, 4);
  assert.equal(await count(b), 1);
  assert.equal((await run(b, "visit")).stage, 4);
  await login(a);
  await run(a, "visit");
  await run(a, "start");
  await save(a, [game]);
  await run(a, "audio");
  for (const pair of [
    [a, b],
    [b, a],
  ]) {
    await sql(`reset role; insert into public.user_blocks values(${pair}); set role authenticated`);
    assert.deepEqual((await find(a)).matches, []);
    await sql("reset role;delete from public.user_blocks;set role authenticated");
  }
  await sql(
    `reset role;insert into public.profile_privacy_settings(user_id,show_games) values(${b},false);set role authenticated`,
  );
  assert.deepEqual((await find(a)).matches, []);
  await sql("reset role;delete from public.profile_privacy_settings;set role authenticated");
  assert.deepEqual(
    (await find(a)).matches.map((x) => x.id),
    [b.slice(1, -1)],
  );
  assert.equal(await count(a), 1);
  await sql(
    `reset role;insert into public.moderation_sanctions values(${a},true,'ban',public.fake_time(),null,null);set role authenticated`,
  );
  await assert.rejects(() => find(a), /not_allowed/);
  await login(b);
  assert.deepEqual((await find(b)).matches, []);
  assert.equal(await count(c), 0);
  assert.equal(await count(d), 0);
  console.log(
    "Welcome: cutoff, voluntary access, progress, conflicts, privacy, blocks, suspended accounts, empty results and permanent grant passed",
  );
}
