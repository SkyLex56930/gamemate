import {testWelcome} from "./welcome.mjs";
import {testBeta} from "./beta.mjs";
import {testSeason} from "./season.mjs";
import {testSocial} from "./social.mjs";
import {testLevels} from "./levels.mjs";
// Run from the repository with node tests/play.mjs. No production data or network.
import {PGlite} from "@electric-sql/pglite";
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
const db=new PGlite();
const sql=text=>db.exec(text);
const read=async text=>(await db.query("select "+text+" as v")).rows[0].v;
const id=n=>"'00000000-0000-4000-8000-"+String(n).padStart(12,"0")+"'";
const [a,b,c,d,party,token]=[1,2,3,4,5,6].map(id);
const clock=t=>sql("set qa.time='"+t+"+01'");
const login=uid=>sql("reset role; set qa.actor="+uid+"; set role authenticated;");
const journey=()=>read("public.hb_journey_v33()");
const peers=()=>read("public.hb_peers_v33(array["+[a,b,c,d]+"]::uuid[])");
const beat=(game='null',bonus=false)=>read("public.hb_activity_v33("+a+","+token+","+game+","+bonus+")");
try{
await sql(`
  create role anon;
  create role authenticated;
  create schema auth;
  create table auth.users(id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('qa.actor',true),'')::uuid$$;
  create function public.fake_time() returns timestamptz language sql stable as $$select current_setting('qa.time')::timestamptz$$;
  create table public.games(id bigint primary key, name text,is_active boolean default true);
  create table public.profiles(id uuid primary key,display_name text,username text);
  create table public.moderation_sanctions(user_id uuid,is_active boolean,sanction_type text,starts_at timestamptz,ends_at timestamptz,revoked_at timestamptz);
  create table public.user_blocks(blocker_id uuid,blocked_id uuid);
  create table public.squad_game_sessions(id uuid primary key,squad_id uuid,game_id bigint,status text,started_at timestamptz,ended_at timestamptz);
  create table public.squad_members(squad_id uuid,user_id uuid);
  create table public.squad_game_session_members(session_id uuid,squad_id uuid,user_id uuid,readiness text);
  create table public.user_presence(user_id uuid,status text,last_seen_at timestamptz);
  create table public.profile_privacy_settings(user_id uuid,show_games boolean);
  create table public.friendships(requester_id uuid,addressee_id uuid,status text);
  insert into auth.users values(${a}),(${b}),(${c}),(${d});
  insert into public.profiles select id,'Joueur',null from auth.users;
  insert into public.squad_members select ${party},id from auth.users;
  insert into public.games values(5,'Minecraft',true),(4,'Rocket League',true);
  insert into public.friendships values(${b},${a},'accepted'),(${c},${a},'pending');
  insert into public.user_presence values(${a},'online','2026-03-16 12:00+01');
`);
const source=readFileSync(new URL('../SUPABASE_HB_PLAY_V33.sql',import.meta.url),"utf8");
await sql(source.replaceAll("now()","public.fake_time()"));
await clock('2026-03-16 12:00');
await sql("set role anon");
await assert.rejects(journey,/permission denied/);
await sql("reset role;set role authenticated");
await assert.rejects(journey,/not_allowed/);
await login(a);
await assert.rejects(()=>sql("insert into hb_play.solo values("+a+",current_date)"),/permission denied/);
assert.equal((await journey()).xp,0);
assert.equal((await beat(5,true)).shared,true);
await login(b);
assert.equal((await peers())[0].game,"Minecraft");
await assert.rejects(()=>beat(5,true),/not_allowed/);
await login(c);assert.deepEqual(await peers(),[]);
await login(b);
for(const [off,on] of [
 ["update public.user_presence set status='invisible'","update public.user_presence set status='online'"],
 ["insert into public.profile_privacy_settings values("+a+",false)","delete from public.profile_privacy_settings"],
 ["insert into public.user_blocks values("+b+","+a+")","delete from public.user_blocks"],
 ["insert into public.user_blocks values("+a+","+b+")","delete from public.user_blocks"]
]){
 await sql("reset role;"+off+";set role authenticated");
 assert.equal((await peers())[0]?.game??null,null);
 await sql("reset role;"+on+";set role authenticated");
}
await clock('2026-03-16 12:02');assert.equal((await peers())[0].game,null);
await login(a);assert.equal((await beat(5,true)).seconds,0);
for(let minute=3;minute<=13;minute++){
 await clock('2026-03-16 12:'+String(minute).padStart(2,'0'));
 const result=await beat('null',true);
 assert.equal(result.shared,false);assert.equal(result.awarded,minute===12);
}
assert.equal((await journey()).xp,10);
await beat();await sql("reset role");assert.equal(await read("(select count(*) from hb_play.live)"),0);
console.log("Private solo, rate, timeout, identity, invisible, hidden games and blocks passed");
async function round(n,start,end,mode='finished'){
 await sql("reset role");
 await clock(start);
 await sql(`
   insert into public.squad_game_sessions values(${id(n)},${party},5,'ready_check',null,null);
   insert into public.squad_game_session_members select ${id(n)},${party},id,case when id in (${a},${b}) then 'ready' else 'away' end from auth.users;
   update public.squad_game_sessions set status='in_game',started_at=public.fake_time() where id=${id(n)};
   update public.squad_game_session_members set readiness='ready' where user_id=${c} and session_id=${id(n)};
 `);
 if(mode==="away")await sql("update public.squad_game_session_members set readiness='away' where user_id="+b+" and session_id="+id(n));
 await clock(end);
 await sql(`update public.squad_game_sessions set status='${mode==='cancelled'?'cancelled':'finished'}',ended_at=public.fake_time() where id=${id(n)};`);
 await login(a);
}
await round(10,"2026-03-16 13:00","2026-03-16 13:05");
await round(11,"2026-03-16 13:10","2026-03-16 13:30","cancelled");
await round(12,"2026-03-16 13:40","2026-03-16 14:00","away");
assert.equal((await journey()).xp,10);
await round(13,"2026-03-16 14:01","2026-03-16 14:11");
let stats=await journey();assert.equal(stats.xp,85);assert.equal(stats.mates.length,1);
const cheer=(who,round=13,category="team")=>read("public.hb_cheer_v33("+who+","+id(round)+",'"+category+"')");
await assert.rejects(()=>cheer(c),/invalid_round/);
await assert.rejects(()=>cheer(a),/not_allowed/);
await assert.rejects(()=>cheer(b,13,'bogus'),/not_allowed/);
await sql("reset role; insert into public.user_blocks values("+b+","+a+");set role authenticated");
await assert.rejects(()=>cheer(b),/not_allowed/);
await sql("reset role;delete from public.user_blocks;set role authenticated");
await cheer(b);await assert.rejects(()=>cheer(b),/invalid_round/);
await login(b);assert.equal((await journey()).praise.team,1);
await login(c);assert.equal((await journey()).xp,0);
await login(a);
await round(14,"2026-03-16 14:05","2026-03-16 14:24");
assert.equal((await journey()).xp,85);
for(let j=0;j<4;j++)await round(20+j,"2026-03-16 "+(15+j)+":00","2026-03-16 "+(15+j)+":10");
stats=await journey();assert.equal(stats.today,3);assert.equal(stats.week,3);
await assert.rejects(()=>cheer(b,20),/invalid_round/);
await round(30,'2026-03-17 00:01','2026-03-17 00:16');
stats=await journey();assert.equal(stats.days,2);assert.equal(stats.xp,360);
assert.equal(stats.solo,false);
await clock('2026-03-23 00:00');stats=await journey();
assert.equal(stats.week,0);assert.equal(stats.days,0);assert.equal(stats.xp,360);
await clock('2026-03-25 00:00');await assert.rejects(()=>cheer(b,30),/invalid_round/);
assert.equal(stats.target===3||stats.target===4,true);
console.log("Squad start/finish, caps, overlapping rounds, positive praise, cooldown, XP and week reset passed");
await testLevels({sql,read,login,a,b,c,d,id});
await testSocial({sql,read,login,a,b,c,d,id,party,clock});
await testSeason({sql,read,login,a,b,c,party,clock,round,cheer});
await testBeta({sql,read,login,a,b,c,d,clock});
await testWelcome({sql,read,login,a,b,c,d});
} finally { await db.close(); }
