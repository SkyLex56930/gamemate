import {readFileSync} from "node:fs";
import assert from "node:assert/strict";

// Runs inside the isolated PGlite harness in play.mjs, never against a live project.
export async function testLevels({sql,read,login,a,b,c,d,id}){
  await sql(`reset role;
    create table public.profile_cosmetics(id uuid default gen_random_uuid() primary key,slug text not null unique,name text,
      cosmetic_type text check(cosmetic_type in ('frame','banner')),rarity text,unlock_method text,unlock_label text,price_eur_cents integer,style jsonb,is_active boolean);
    create table public.user_cosmetics(user_id uuid references auth.users(id),cosmetic_id uuid references profile_cosmetics(id),source text,primary key(user_id,cosmetic_id));
    create function public.get_public_player_profile(target uuid) returns jsonb language sql as $$
       select jsonb_build_object('profile',jsonb_build_object('user_id',id),'social',jsonb_build_object('blocked_by_me',false))
       from public.profiles where id=target $$;
    insert into public.profile_cosmetics(slug,cosmetic_type) values ('hb_wave_frame','frame'),('hb_wave_banner','banner');
    insert into public.user_cosmetics select ${d},id,'granted' from public.profile_cosmetics;
    insert into hb_play.rounds select ${c},gen_random_uuid(),now(),current_date,100 from generate_series(1,10);
    insert into hb_play.rounds select ${d},gen_random_uuid(),now(),current_date,110 from generate_series(1,9);
  `);
  await sql(readFileSync(new URL('../SUPABASE_HB_LEVELS_V34.sql',import.meta.url),"utf8"));
  const count=uid=>read("(select count(*) from public.user_cosmetics where user_id="+uid+")");
  const level=uid=>read("public.hb_player_card_v34("+uid+")->'badge'");
  assert.equal(await count(c),1);
  assert.equal(await count(d),2);
  assert.equal(await count(a),0);
  assert.equal(await read("(select count(*) from public.profile_cosmetics where slug like 'hb_level_%' and (price_eur_cents is not null or unlock_method<>'granted'))"),0);
  await sql("insert into hb_play.solo values("+d+",current_date)");
  assert.equal(await count(d),3);
  await login(d);
  await assert.rejects(()=>read("public.hb_name_light_v34(true)"),/reward_locked/);
  await assert.rejects(()=>read("hb_play.grant_levels("+a+")"),/permission denied/);
  await assert.rejects(()=>sql("update hb_play.name_light set equipped=true"),/permission denied/);
  let total=1000;
  for(const [lvl,items] of [[10,2],[20,3],[30,3],[50,5],[100,7]]){
    const target=(lvl-1)*250;
    const steps=Math.floor((target-10-total)/100);
    const rest=target-10-total-steps*100;
    await sql(`reset role;insert into hb_play.rounds select ${c},gen_random_uuid(),now(),current_date,100 from generate_series(1,${steps});
      insert into hb_play.rounds values(${c},gen_random_uuid(),now(),current_date,${rest})`);
    await login(c);
    assert.equal((await level(c)).level,lvl-1);
    if(lvl===30)await assert.rejects(()=>read("public.hb_name_light_v34(true)"),/reward_locked/);
    await sql("reset role;insert into hb_play.rounds values("+c+","+id(900+lvl)+",now(),current_date,10)");
    assert.equal(await count(c),items);
    assert.equal(await read("(select count(*) from public.user_cosmetics uc join public.profile_cosmetics x on uc.cosmetic_id=x.id where uc.user_id="+c+" and slug like 'hb_wave_%')"),0);
    total=target;
    await login(c);
    const j=await read("public.hb_journey_v34()");
    assert.equal(j.xp,total);
    assert.equal(j.lightOwned,lvl>=30);
    assert.equal(j.light,lvl>30);
    if(lvl===30)assert.equal(await read("public.hb_name_light_v34(true)"),true);
  }
  await login(a);
  const badge=await level(c);
  assert.deepEqual(badge,{level:100,praise:0,light:true});
  assert.equal((await level(b)).praise,1);
  assert.deepEqual(await read("public.hb_peers_v33(array["+c+"]::uuid[])"),[]);
  for(const pair of [a+","+c,c+","+a]){
    await sql("reset role;insert into public.user_blocks values("+pair+");set role authenticated");
    await assert.rejects(()=>level(c),/profile_unavailable/);
    await sql("reset role;delete from public.user_blocks;set role authenticated");
  }
  await login(c);
  assert.equal(await read("public.hb_name_light_v34(false)"),false);
  assert.equal((await level(c)).light,false);
  await sql("reset role;set role anon");
  await assert.rejects(()=>level(c),/permission denied/);
  console.log("Backfill, six tiers, solo XP, ownership, glow, privacy and exclusions passed");
}
