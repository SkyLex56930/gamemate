-- Shared discovery metadata. Never rewrite a player's library or profile.
create temporary table hb_seed_25(
 slug text primary key, name text, genre text, position int,
 devices text[], crossplay text[], aliases text[], modes text[],
 roles text[], ranks text[], hint text
);
insert into hb_seed_25 values
('valorant','VALORANT','Tir',10,array['pc','playstation','xbox']::text[],array['playstation','xbox']::text[],array['valo','vct']::text[],array['Compétition','Non classé','Vélocité','Premier']::text[],array['Duelliste','Initiateur','Contrôleur','Sentinelle','Flex']::text[],array['Fer','Bronze','Argent','Or','Platine','Diamant','Ascendant','Immortel','Radiant']::text[],'Le crossplay relie PlayStation et Xbox uniquement.'),
('fortnite','Fortnite','Battle royale',20,array['pc','playstation','xbox','switch','mobile']::text[],array['pc','playstation','xbox','switch','mobile']::text[],array['fn','fortnitebr']::text[],array['Battle Royale','Zéro construction','Créatif','Recharge']::text[],array['Leader','Fragger','Soutien','Flex']::text[],array['Bronze','Argent','Or','Platine','Diamant','Élite','Champion','Unreal']::text[],''),
('minecraft','Minecraft','Survie',30,array['pc','playstation','xbox','switch','mobile']::text[],array['pc','playstation','xbox','switch','mobile']::text[],array['mc','bedrock','java']::text[],array['Survie','Créatif','Hardcore','Mini-jeux']::text[],array['Construction','Redstone','Exploration','Combat']::text[],array[]::text[],'Le crossplay entre PC, consoles et mobile nécessite Bedrock. Pour Java, précise ton édition dans le mode.'),
('rocket-league','Rocket League','Sport',40,array['pc','playstation','xbox','switch']::text[],array['pc','playstation','xbox','switch']::text[],array['rl']::text[],array['Doubles 2v2','Standard 3v3','Tournoi','Occasionnel']::text[],array['Attaque','Défense','Passeur','Flex']::text[],array['Bronze','Argent','Or','Platine','Diamant','Champion','Grand champion','Légende supersonique']::text[],''),
('warzone','Call of Duty: Warzone','Battle royale',50,array['pc','playstation','xbox']::text[],array['pc','playstation','xbox']::text[],array['cod','wz','codwarzone']::text[],array['Battle Royale','Résurgence','Duo','Quatuor']::text[],array['Leader','Sniper','Assaut','Soutien']::text[],array[]::text[],''),
('league-of-legends','League of Legends','MOBA',60,array['pc']::text[],array[]::text[],array['lol','league']::text[],array['Solo/Duo','Flex','ARAM','Partie normale']::text[],array['Top','Jungle','Mid','ADC','Support','Fill']::text[],array['Fer','Bronze','Argent','Or','Platine','Émeraude','Diamant','Maître','Grand maître','Challenger']::text[],''),
('counter-strike-2','Counter-Strike 2','Tir',70,array['pc']::text[],array[]::text[],array['cs2','csgo','cs']::text[],array['Premier','Compétitif','Wingman','FACEIT']::text[],array['AWP','Entry','Lurker','Support','IGL']::text[],array[]::text[],''),
('apex-legends','Apex Legends','Battle royale',80,array['pc','playstation','xbox','switch']::text[],array['pc','playstation','xbox','switch']::text[],array['apex']::text[],array['Trios','Classé','Mixtape']::text[],array['Assaut','Reconnaissance','Soutien','Contrôle','Escarmouche']::text[],array['Débutant','Bronze','Argent','Or','Platine','Diamant','Maître','Prédateur Apex']::text[],''),
('rainbow-six-siege','Rainbow Six Siege','Tir',90,array['pc','playstation','xbox']::text[],array['pc','playstation','xbox']::text[],array['r6','r6s','siege']::text[],array['Classé','Standard','Partie rapide']::text[],array['Entry','Support','Roamer','Ancre','Flex']::text[],array['Cuivre','Bronze','Argent','Or','Platine','Émeraude','Diamant','Champion']::text[],'Les joueurs console qui rejoignent des joueurs PC participent aux parties PC.'),
('overwatch','Overwatch','Tir',100,array['pc','playstation','xbox','switch']::text[],array['pc','playstation','xbox','switch']::text[],array['ow','ow2','overwatch2']::text[],array['Partie rapide','Compétitif','Arcade']::text[],array['Tank','Dégâts','Soutien','Flex']::text[],array['Bronze','Argent','Or','Platine','Diamant','Maître','Grand maître','Champion']::text[],'Les possibilités de crossplay dépendent du mode.'),
('marvel-rivals','Marvel Rivals','Tir',110,array['pc','playstation','xbox']::text[],array['pc','playstation','xbox']::text[],array['rivals','mr']::text[],array['Partie rapide','Compétitif','Arcade']::text[],array['Avant-garde','Duelliste','Stratège','Flex']::text[],array[]::text[],'Vérifie la file compétitive pour ton groupe de plateformes.'),
('pubg-battlegrounds','PUBG: BATTLEGROUNDS','Battle royale',120,array['pc','playstation','xbox']::text[],array['playstation','xbox']::text[],array['pubg']::text[],array['Duo','Escouade','Classé']::text[],array['Sniper','Éclaireur','Assaut','Soutien']::text[],array[]::text[],'Les parties PC sont séparées des consoles.'),
('the-finals','THE FINALS','Tir',130,array['pc','playstation','xbox']::text[],array['pc','playstation','xbox']::text[],array['finals']::text[],array['Quick Cash','Tournoi','World Tour']::text[],array['Léger','Intermédiaire','Lourd']::text[],array[]::text[],''),
('arc-raiders','ARC Raiders','Extraction',140,array['pc','playstation','xbox']::text[],array['pc','playstation','xbox']::text[],array['arc']::text[],array['Duo','Trio','PvPvE']::text[],array['Éclaireur','Combat','Soutien']::text[],array[]::text[],''),
('escape-from-tarkov','Escape from Tarkov','Extraction',150,array['pc']::text[],array[]::text[],array['eft','tarkov']::text[],array['PMC','Scav','PvE']::text[],array['Guide','Assaut','Sniper']::text[],array[]::text[],''),
('hunt-showdown','Hunt: Showdown 1896','Extraction',160,array['pc','playstation','xbox']::text[],array['playstation','xbox']::text[],array['hunt']::text[],array['Duo','Trio']::text[],array['Pisteur','Sniper','Assaut']::text[],array[]::text[],'Les groupes entre consoles peuvent être limités.'),
('dota-2','Dota 2','MOBA',170,array['pc']::text[],array[]::text[],array['dota']::text[],array['Classé','Non classé','Turbo']::text[],array['Carry','Mid','Offlane','Support','Hard support']::text[],array[]::text[],''),
('teamfight-tactics','Teamfight Tactics','Stratégie',180,array['pc','mobile']::text[],array['pc','mobile']::text[],array['tft']::text[],array['Double Up','Classé','Normal']::text[],array['Stratégie','Flex','Coaching']::text[],array[]::text[],''),
('age-of-empires-iv','Age of Empires IV','Stratégie',190,array['pc','playstation','xbox']::text[],array['pc','playstation','xbox']::text[],array['aoe4','aoeiv']::text[],array['2v2','3v3','4v4','Contre IA']::text[],array['Économie','Attaque','Défense']::text[],array[]::text[],''),
('starcraft-ii','StarCraft II','Stratégie',200,array['pc']::text[],array[]::text[],array['sc2','starcraft2']::text[],array['Coop','Classé','Arcade']::text[],array['Terran','Protoss','Zerg']::text[],array[]::text[],''),
('rust','Rust','Survie',210,array['pc','playstation','xbox']::text[],array['playstation','xbox']::text[],array['rustconsole']::text[],array['Vanilla','Moddé','PvP','PvE']::text[],array['Construction','Récolte','Raid','Combat']::text[],array[]::text[],'Les serveurs PC et console sont distincts.'),
('valheim','Valheim','Survie',220,array['pc','xbox']::text[],array['pc','xbox']::text[],array['viking']::text[],array['Aventure','Construction','Boss']::text[],array['Construction','Exploration','Combat']::text[],array[]::text[],''),
('sons-of-the-forest','Sons of the Forest','Survie',230,array['pc']::text[],array[]::text[],array['sotf']::text[],array['Coop','Construction','Histoire']::text[],array['Construction','Exploration','Combat']::text[],array[]::text[],''),
('dayz','DayZ','Survie',240,array['pc','playstation','xbox']::text[],array[]::text[],array['dayz']::text[],array['PvP','PvE','RP']::text[],array['Médecin','Éclaireur','Sniper']::text[],array[]::text[],''),
('project-zomboid','Project Zomboid','Survie',250,array['pc']::text[],array[]::text[],array['pz','zomboid']::text[],array['Survie','RP','Moddé']::text[],array['Médecine','Mécanique','Construction']::text[],array[]::text[],''),
('terraria','Terraria','Survie',260,array['pc','playstation','xbox','switch','mobile']::text[],array[]::text[],array['terra']::text[],array['Classique','Expert','Maître']::text[],array['Mêlée','Distance','Magie','Invocation']::text[],array[]::text[],''),
('palworld','Palworld','Survie',270,array['pc','playstation','xbox']::text[],array['pc','playstation','xbox']::text[],array['pal']::text[],array['Coop','Exploration','Construction']::text[],array['Capture','Construction','Combat']::text[],array[]::text[],''),
('dont-starve-together','Don''t Starve Together','Survie',280,array['pc','playstation','xbox','switch']::text[],array[]::text[],array['dst','dontstarve']::text[],array['Survie','Sans fin']::text[],array['Collecte','Construction','Combat']::text[],array[]::text[],''),
('sea-of-thieves','Sea of Thieves','Aventure',290,array['pc','playstation','xbox']::text[],array['pc','playstation','xbox']::text[],array['sot']::text[],array['Aventure','PvP','Quêtes']::text[],array['Capitaine','Canonnier','Réparation','Abordage']::text[],array[]::text[],''),
('gta-online','GTA Online','Monde ouvert',300,array['pc','playstation','xbox']::text[],array[]::text[],array['gta5','gtav','gtaonline','gta rp','fivem']::text[],array['Braquages','Missions','Courses','RP']::text[],array['Pilote','Tireur','Organisation']::text[],array[]::text[],'Indique ta version et ton serveur pour le RP. Les éditions peuvent être séparées.'),
('red-dead-online','Red Dead Online','Monde ouvert',310,array['pc','playstation','xbox']::text[],array[]::text[],array['rdo','rdr2']::text[],array['Exploration','Missions','PvP']::text[],array['Chasse','Commerce','Collection']::text[],array[]::text[],''),
('roblox','Roblox','Monde ouvert',320,array['pc','playstation','xbox','mobile']::text[],array['pc','playstation','xbox','mobile']::text[],array['rbx']::text[],array['RP','Création','Aventure','Obby']::text[],array['Création','Exploration','Entraide']::text[],array[]::text[],''),
('helldivers-2','HELLDIVERS 2','Coop',330,array['pc','playstation','xbox']::text[],array['pc','playstation','xbox']::text[],array['hd2','helldivers']::text[],array['Missions','Opérations','Entraide']::text[],array['Assaut','Soutien','Antichar','Reconnaissance']::text[],array[]::text[],''),
('deep-rock-galactic','Deep Rock Galactic','Coop',340,array['pc','playstation','xbox']::text[],array['pc','xbox']::text[],array['drg']::text[],array['Missions','Plongée profonde']::text[],array['Scout','Ingénieur','Foreur','Artilleur']::text[],array[]::text[],'Sur PC, le jeu avec Xbox nécessite la version Microsoft Store.'),
('warframe','Warframe','Coop',350,array['pc','playstation','xbox','switch','mobile']::text[],array['pc','playstation','xbox','switch','mobile']::text[],array['wf']::text[],array['Missions','Farm','Route de l’Acier']::text[],array['Dégâts','Soutien','Contrôle']::text[],array[]::text[],''),
('destiny-2','Destiny 2','Coop',360,array['pc','playstation','xbox']::text[],array['pc','playstation','xbox']::text[],array['d2']::text[],array['Raid','Donjon','PvP','Assaut']::text[],array['Titan','Chasseur','Arcaniste']::text[],array[]::text[],''),
('monster-hunter-wilds','Monster Hunter Wilds','Coop',370,array['pc','playstation','xbox']::text[],array['pc','playstation','xbox']::text[],array['mhwilds','mh wilds']::text[],array['Chasse','Histoire','Farm']::text[],array['Mêlée','Distance','Soutien']::text[],array[]::text[],''),
('it-takes-two','It Takes Two','Coop',380,array['pc','playstation','xbox','switch']::text[],array[]::text[],array['itt']::text[],array['Histoire','Mini-jeux']::text[],array['May','Cody']::text[],array[]::text[],''),
('split-fiction','Split Fiction','Coop',390,array['pc','playstation','xbox','switch']::text[],array['pc','playstation','xbox','switch']::text[],array['split']::text[],array['Histoire','Histoires annexes']::text[],array['Mio','Zoé']::text[],array[]::text[],'Sur Nintendo, choisis la version Switch 2.'),
('stardew-valley','Stardew Valley','Coop',400,array['pc','playstation','xbox','switch']::text[],array[]::text[],array['sdv','stardew']::text[],array['Ferme','Exploration','Détente']::text[],array['Agriculture','Pêche','Mines']::text[],array[]::text[],''),
('baldurs-gate-3','Baldur’s Gate 3','Jeu de rôle',410,array['pc','playstation','xbox']::text[],array['pc','playstation','xbox']::text[],array['bg3','baldursgate']::text[],array['Campagne','RP','Honneur']::text[],array['Mêlée','Magie','Soins','Discrétion']::text[],array[]::text[],''),
('diablo-iv','Diablo IV','Jeu de rôle',420,array['pc','playstation','xbox']::text[],array['pc','playstation','xbox']::text[],array['d4','diablo4']::text[],array['Saison','Campagne','Donjons']::text[],array['Dégâts','Soutien','Contrôle']::text[],array[]::text[],''),
('world-of-warcraft','World of Warcraft','MMO',430,array['pc']::text[],array[]::text[],array['wow','wowclassic']::text[],array['Raid','Mythique+','PvP','Classic']::text[],array['Tank','Soigneur','DPS mêlée','DPS distance']::text[],array[]::text[],''),
('final-fantasy-xiv','Final Fantasy XIV','MMO',440,array['pc','playstation','xbox']::text[],array['pc','playstation','xbox']::text[],array['ffxiv','ff14','finalfantasy14']::text[],array['Donjon','Raid','Histoire','RP']::text[],array['Tank','Soigneur','DPS']::text[],array[]::text[],''),
('guild-wars-2','Guild Wars 2','MMO',450,array['pc']::text[],array[]::text[],array['gw2']::text[],array['Monde ouvert','Raid','JcJ','McM']::text[],array['Dégâts','Soutien','Soins']::text[],array[]::text[],''),
('the-elder-scrolls-online','The Elder Scrolls Online','MMO',460,array['pc','playstation','xbox']::text[],array[]::text[],array['teso','eso']::text[],array['Quêtes','Donjons','Épreuves','JcJ']::text[],array['Tank','Soigneur','DPS']::text[],array[]::text[],''),
('dead-by-daylight','Dead by Daylight','Horreur',470,array['pc','playstation','xbox','switch']::text[],array['pc','playstation','xbox','switch']::text[],array['dbd']::text[],array['Survie','Partie personnalisée']::text[],array['Survivant','Tueur']::text[],array[]::text[],''),
('phasmophobia','Phasmophobia','Horreur',480,array['pc','playstation','xbox']::text[],array['pc','playstation','xbox']::text[],array['phasmo']::text[],array['Enquête','Défi','Cauchemar']::text[],array['Enquête','Équipement','Surveillance']::text[],array[]::text[],''),
('lethal-company','Lethal Company','Horreur',490,array['pc']::text[],array[]::text[],array['lc']::text[],array['Vanilla','Moddé']::text[],array['Exploration','Terminal','Collecte']::text[],array[]::text[],''),
('repo','R.E.P.O.','Horreur',500,array['pc']::text[],array[]::text[],array['repo']::text[],array['Coop','Défi']::text[],array['Collecte','Transport','Protection']::text[],array[]::text[],''),
('content-warning','Content Warning','Horreur',510,array['pc']::text[],array[]::text[],array['cw']::text[],array['Coop','Défi']::text[],array['Caméra','Exploration','Soutien']::text[],array[]::text[],''),
('peak','PEAK','Coop',520,array['pc']::text[],array[]::text[],array['peak']::text[],array['Ascension','Détente']::text[],array['Guide','Escalade','Entraide']::text[],array[]::text[],''),
('among-us','Among Us','Soirée',530,array['pc','playstation','xbox','switch','mobile']::text[],array['pc','playstation','xbox','switch','mobile']::text[],array['amongus']::text[],array['Classique','Cache-cache']::text[],array['Équipier','Imposteur']::text[],array[]::text[],''),
('fall-guys','Fall Guys','Soirée',540,array['pc','playstation','xbox','switch','mobile']::text[],array['pc','playstation','xbox','switch','mobile']::text[],array['fg']::text[],array['Duo','Escouade','Créatif']::text[],array['Course','Survie','Entraide']::text[],array[]::text[],''),
('mario-kart-8-deluxe','Mario Kart 8 Deluxe','Course',550,array['switch']::text[],array[]::text[],array['mk8','mk8dx']::text[],array['Grand Prix','Bataille','Course en ligne']::text[],array['Vitesse','Technique','Flex']::text[],array[]::text[],''),
('splatoon-3','Splatoon 3','Tir',560,array['switch']::text[],array[]::text[],array['splatoon']::text[],array['Guerre de territoire','Anarchie','Salmon Run']::text[],array['Attaque','Soutien','Défense']::text[],array[]::text[],''),
('forza-horizon-5','Forza Horizon 5','Course',570,array['pc','playstation','xbox']::text[],array['pc','playstation','xbox']::text[],array['fh5','forza']::text[],array['Course','Drift','Exploration']::text[],array['Pilote','Préparation','Drift']::text[],array[]::text[],''),
('euro-truck-simulator-2','Euro Truck Simulator 2','Simulation',580,array['pc']::text[],array[]::text[],array['ets2','truckersmp']::text[],array['Convoi','TruckersMP','RP']::text[],array['Chauffeur','Guide','Escorte']::text[],array[]::text[],''),
('ea-sports-fc-26','EA SPORTS FC 26','Sport',590,array['pc','playstation','xbox','switch']::text[],array['pc','playstation','xbox']::text[],array['fifa','fifa26','fc26','eafc']::text[],array['Clubs','Ultimate Team','Amical']::text[],array['Gardien','Défense','Milieu','Attaque']::text[],array[]::text[],'Le crossplay dépend du mode et de la génération de console.'),
('brawl-stars','Brawl Stars','Mobile',600,array['mobile']::text[],array[]::text[],array['bs']::text[],array['3v3','Survivant duo','Classé']::text[],array['Tank','Dégâts','Soutien','Contrôle']::text[],array[]::text[],''),
('clash-royale','Clash Royale','Mobile',610,array['mobile']::text[],array[]::text[],array['cr']::text[],array['2v2','Clan','Défi']::text[],array['Attaque','Défense','Soutien']::text[],array[]::text[],''),
('wild-rift','League of Legends: Wild Rift','MOBA',620,array['mobile']::text[],array[]::text[],array['wr','lolmobile']::text[],array['Classé','Normal','ARAM']::text[],array['Baron','Jungle','Mid','Dragon','Support']::text[],array[]::text[],''),
('pubg-mobile','PUBG MOBILE','Battle royale',630,array['mobile']::text[],array[]::text[],array['pubgm']::text[],array['Duo','Escouade','Classé']::text[],array['Assaut','Sniper','Soutien']::text[],array[]::text[],''),
('cod-mobile','Call of Duty: Mobile','Tir',640,array['mobile']::text[],array[]::text[],array['codm','codmobile']::text[],array['Multijoueur','Battle Royale','Classé']::text[],array['Assaut','Sniper','Soutien']::text[],array[]::text[],'');

insert into public.games(slug,name,genre,sort_order,crossplay_enabled,is_active)
select slug,name,genre,position,cardinality(crossplay)>1,true from hb_seed_25 order by position
on conflict (slug) do update set
 genre=coalesce(public.games.genre,excluded.genre),
 sort_order=case when public.games.sort_order=0 then excluded.sort_order else public.games.sort_order end,
 crossplay_enabled=excluded.crossplay_enabled
where public.games.genre is null or public.games.sort_order=0;

insert into public.game_platforms(game_id,platform_id)
select g.id,p.id from hb_seed_25 s join public.games g using(slug)
join public.platforms p on p.slug=any(s.devices)
on conflict (game_id,platform_id) do nothing;

insert into public.game_roles(game_id,name,sort_order,is_active)
select g.id,k.label,k.pos,true from hb_seed_25 s join public.games g using(slug)
cross join lateral unnest(s.roles) with ordinality as k(label,pos)
on conflict (game_id,name) do nothing;

insert into public.game_ranks(game_id,name,sort_order,is_active)
select g.id,k.label,k.pos,true from hb_seed_25 s join public.games g using(slug)
cross join lateral unnest(s.ranks) with ordinality as k(label,pos)
on conflict (game_id,name) do nothing;

create table if not exists public.game_play_options (
 game_id bigint primary key references public.games(id) on delete cascade,
 aliases text[] not null default '{}', modes text[] not null default '{}',
 crossplay_slugs text[] not null default '{}', hint text
);
alter table public.game_play_options enable row level security;
revoke all on public.game_play_options from public,anon,authenticated;
grant select on public.game_play_options to authenticated;
drop policy if exists active_game_options on public.game_play_options;
create policy active_game_options on public.game_play_options for select to authenticated
using (exists(select 1 from public.games g where g.id=game_id and g.is_active));
insert into public.game_play_options(game_id,aliases,modes,crossplay_slugs,hint)
select g.id,s.aliases,s.modes,s.crossplay,nullif(s.hint,'')
from hb_seed_25 s join public.games g using(slug)
on conflict (game_id) do nothing;

create or replace view public.hb_game_catalog with (security_invoker=true,security_barrier=true) as
select g.id,g.slug,g.name,g.genre,g.is_active,g.sort_order,
 coalesce(o.aliases,'{}'::text[]) aliases,coalesce(o.modes,'{}'::text[]) modes,o.hint,
 array(select p.id from public.game_platforms gp join public.platforms p on p.id=gp.platform_id
   where gp.game_id=g.id and p.is_active order by p.id) platform_ids,
 array(select p.id from public.game_platforms gp join public.platforms p on p.id=gp.platform_id
   where gp.game_id=g.id and g.crossplay_enabled and p.is_active and p.slug=any(o.crossplay_slugs) order by p.id) crossplay_ids,
 array(select r.name from public.game_ranks r where r.game_id=g.id and r.is_active order by r.sort_order,r.name) ranks,
 array(select r.name from public.game_roles r where r.game_id=g.id and r.is_active order by r.sort_order,r.name) roles
from public.games g left join public.game_play_options o on o.game_id=g.id where g.is_active;
revoke all on public.hb_game_catalog from public,anon,authenticated;
grant select on public.hb_game_catalog to authenticated;

insert into public.gaming_dna_tags(slug,label,category,sort_order,is_active) values
 ('coop','Coopération','activity',190,true),('pve','PvE','activity',200,true),
 ('pvp','PvP','activity',210,true),('roleplay','Roleplay','activity',220,true),
 ('creation','Création','activity',230,true),('speedrun','Speedrun','activity',240,true),
 ('exploration','Exploration','activity',250,true),('entraide','Entraide','activity',260,true)
on conflict (slug) do nothing;
insert into public.looking_for_options(slug,label,description,sort_order,is_active) values
 ('coop-story','Campagne en coop','Finir une histoire ensemble.',80,true),
 ('raid','Raid ou donjon','Monter un groupe pour un raid ou un donjon.',90,true),
 ('progress','Progresser ensemble','S’entraîner et partager des conseils.',100,true)
on conflict (slug) do nothing;
drop table hb_seed_25;
notify pgrst,'reload schema';
