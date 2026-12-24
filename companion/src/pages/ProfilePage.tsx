import { gameArt } from "../components/gameArt";
import ProfileEditor, {languageLabel, type Section as SetupSection, type Fields} from "./ProfileEditor";
import type { Title, Device } from "../components/gameCatalog";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";
import { getProfileCompletion } from "../lib/profileCompletion";
import ProfilePrivacyPanel from "../components/ProfilePrivacyPanel";
import { Icon } from "../components/Icon";
import "./ProfilePage.css";

type Profile = {
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  banner_url?: string | null;
  equipped_frame_id?: string | null;
  equipped_banner_cosmetic_id?: string | null;
  bio: string | null;
  region: string | null;
  language: string | null;
};

type UserGame = {
  game_id: string;
  platform_id: string | null;
  is_primary: boolean;
  rank_text: string | null;
  role_text: string | null;
  mode_text: string | null;
  mic_enabled: boolean;
  crossplay_enabled: boolean;
  gameName: string;
  platformName: string | null;
};

type GamingDnaTag = { id: string; name: string; category: string };
type AvailabilityRow = { id: string; day_of_week: number; start_time: string; end_time: string; timezone: string };
type LookingForOption = { id: string; label: string; slug: string };


type Cosmetic = {
  id: string;
  slug: string;
  name: string;
  cosmetic_type: "frame" | "banner";
  rarity: "common" | "rare" | "epic" | "legendary";
  unlock_method: "objective" | "purchase" | "granted";
  unlock_label: string | null;
  price_eur_cents: number | null;
  style: {
    class?: string;
    accent?: string;
    gradient?: string;
  } | null;
};

type Objective = {
  id: string;
  key: string;
  title: string;
  description: string;
  target_value: number;
  reward_cosmetic_id: string | null;
  sort_order: number;
};

type ObjectiveProgress = {
  objective_id: string;
  progress: number;
  completed_at: string | null;
  claimed_at: string | null;
};

type Props = {
  startWithGames:boolean; gamesReady:boolean;
  session: Session | null;
  profile: Profile | null;
  displayName: string;
  avatarLetter: string;
  userGames: UserGame[];
  gamingDna: GamingDnaTag[];
  availability: AvailabilityRow[];
  lookingFor: LookingForOption[];
  loading: boolean;
  onLogin: () => void;
  onShop: () => void;
};


const days = ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"];

export default function ProfilePage({
  startWithGames, gamesReady,
  session,
  profile,
  displayName,
  avatarLetter,
  userGames,
  gamingDna,
  availability,
  lookingFor,
  loading,
  onLogin, onShop,
}: Props) {
  const profileRef = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<"profile" | "setup" | "privacy" | "library">(startWithGames ? "setup" : "profile");
  const [setupSection, setSetupSection] = useState<SetupSection>(startWithGames ? "games" : "identity");
  const [localProfile, setLocalProfile] = useState<Profile | null>(profile);
  const [cosmetics, setCosmetics] = useState<Cosmetic[]>([]);
  const [ownedIds, setOwnedIds] = useState<Set<string>>(new Set());
  const [objectives, setObjectives] = useState<Objective[]>([]);
  const [progress, setProgress] = useState<ObjectiveProgress[]>([]);
  const [allGames, setAllGames] = useState(false);
  const [libraryFilter, setLibraryFilter] = useState<"all" | "owned" | "frames" | "banners">("all");
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [savingSetup, setSavingSetup] = useState(false);
  // Keep edits local to each tab until that tab is saved or reset.
  const [edits, setEdits] = useState<Partial<Fields>>({});
  const [gameCatalog, setGameCatalog] = useState<Title[]>([]);
  const [platformCatalog, setPlatformCatalog] = useState<Device[]>([]);
  const [dnaOptions, setDnaOptions] = useState<GamingDnaTag[]>([]);
  const [lookingOptions, setLookingOptions] = useState<LookingForOption[]>([]);
  const initial:Fields = {
    identity:{
      username: localProfile?.username ?? "", display_name:localProfile?.display_name ?? "",
      bio:localProfile?.bio ?? "", region:localProfile?.region ?? "", language:languageLabel(localProfile?.language ?? "")
    },
    games:userGames.map(({game_id,platform_id,is_primary,rank_text,role_text,mode_text,mic_enabled,crossplay_enabled})=>({
      game_id:Number(game_id), platform_id:platform_id ? Number(platform_id) : null,
      is_primary, rank_text,role_text,mode_text,mic_enabled,crossplay_enabled
    })),
    preferences:{dna:gamingDna.map(t=>t.id),goals:lookingFor.map(t=>t.id)},
    availability:availability.map(row=>({id:row.id,day_of_week:row.day_of_week,start_time:row.start_time.slice(0,5),end_time:row.end_time.slice(0,5),timezone:row.timezone || "Europe/Paris"}))
  };
  const values:Fields={...initial,...edits};
  const {identity:basicDraft, games:gameDrafts, preferences:{dna:selectedDnaIds,goals:selectedLookingIds}, availability:availabilityDraft}=values;
  const differ=(a:unknown,b:unknown)=>JSON.stringify(a)!==JSON.stringify(b);
  const dirty={
    identity:differ(basicDraft,initial.identity),
    games:differ(gameDrafts,initial.games),
    preferences:differ([...selectedDnaIds].sort(),[...initial.preferences.dna].sort())||differ([...selectedLookingIds].sort(),[...initial.preferences.goals].sort()),
    availability:differ(availabilityDraft,initial.availability),
  };
  function resetSection(key:SetupSection) {
    setEdits(current=>{const next={...current};delete next[key];return next});
  }
  function change<K extends SetupSection>(key:K,value:Fields[K]){
    setNotice("");setError("");
    setEdits(current=>({...current,[key]:value}));
  }

  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const bannerInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(()=>setLocalProfile(profile),[profile]);

  useEffect(() => {
    if (!session?.user?.id) return;
    void loadCustomization();
  }, [session?.user?.id]);

  const equippedFrame = useMemo(
    () => cosmetics.find((item) => item.id === localProfile?.equipped_frame_id) ?? null,
    [cosmetics, localProfile?.equipped_frame_id]
  );

  const equippedBanner = useMemo(
    () => cosmetics.find((item) => item.id === localProfile?.equipped_banner_cosmetic_id) ?? null,
    [cosmetics, localProfile?.equipped_banner_cosmetic_id]
  );

  const filteredCosmetics = useMemo(() => {
    return cosmetics.filter((item) => {
      if (libraryFilter === "owned") return ownedIds.has(item.id);
      if (libraryFilter === "frames") return item.cosmetic_type === "frame";
      if (libraryFilter === "banners") return item.cosmetic_type === "banner";
      return true;
    });
  }, [cosmetics, ownedIds, libraryFilter]);

  const completion = useMemo(
    () => getProfileCompletion({ profile: localProfile, userGames, gamingDna, availability, lookingFor }),
    [localProfile, userGames, gamingDna, availability, lookingFor]
  );

  async function loadCustomization() {
    if (!session?.user?.id) return;
    setError("");

    await supabase.rpc("sync_profile_objectives");

    const [profileRes, cosmeticsRes, ownedRes, objectivesRes, progressRes, dnaOptionsRes, lookingOptionsRes, gamesRes, platformsRes] = await Promise.all([
      supabase
        .from("profiles")
        .select("username, display_name, avatar_url, banner_url, equipped_frame_id, equipped_banner_cosmetic_id, bio, region, language")
        .eq("id", session.user.id)
        .single(),
      supabase
        .from("profile_cosmetics")
        .select("id, slug, name, cosmetic_type, rarity, unlock_method, unlock_label, price_eur_cents, style")
        .eq("is_active", true)
        .order("created_at", { ascending: true }),
      supabase
        .from("user_cosmetics")
        .select("cosmetic_id")
        .eq("user_id", session.user.id),
      supabase
        .from("profile_objectives")
        .select("id, key, title, description, target_value, reward_cosmetic_id, sort_order")
        .eq("is_active", true)
        .order("sort_order", { ascending: true }),
      supabase
        .from("user_objective_progress")
        .select("objective_id, progress, completed_at, claimed_at")
        .eq("user_id", session.user.id),
      supabase
        .from("gaming_dna_tags")
        .select("id, name:label, category")
        .eq("is_active",true).order("sort_order"),
      supabase
        .from("looking_for_options")
        .select("id, label, slug")
        .eq("is_active",true).order("sort_order"),
      supabase.from("hb_game_catalog").select("*").order("sort_order").order("name"),
      supabase.from("platforms").select("id, name").eq("is_active",true).order("id"),
    ]);

    if (profileRes.error) setError(profileRes.error.message);
    else setLocalProfile(profileRes.data as Profile);

    if (cosmeticsRes.error) setError(cosmeticsRes.error.message);
    else setCosmetics((cosmeticsRes.data ?? []) as Cosmetic[]);

    if (ownedRes.error) setError(ownedRes.error.message);
    else setOwnedIds(new Set((ownedRes.data ?? []).map((row) => row.cosmetic_id)));

    if (objectivesRes.error) setError(objectivesRes.error.message);
    else setObjectives((objectivesRes.data ?? []) as Objective[]);

    if (progressRes.error) setError(progressRes.error.message);
    else setProgress((progressRes.data ?? []) as ObjectiveProgress[]);

    if (!dnaOptionsRes.error) setDnaOptions((dnaOptionsRes.data ?? []) as GamingDnaTag[]);
    if (!lookingOptionsRes.error) setLookingOptions((lookingOptionsRes.data ?? []) as LookingForOption[]);
    if (gamesRes.error || platformsRes.error) setError("Impossible de charger le catalogue. Rouvre ton profil.");
    if (!gamesRes.error) setGameCatalog((gamesRes.data ?? []) as Title[]);
    if (!platformsRes.error) setPlatformCatalog((platformsRes.data ?? []) as Device[]);
  }

  async function uploadProfileImage(kind: "avatar" | "banner", file: File) {
    if (!session?.user?.id) return;
    setError("");
    setNotice("");

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Format accepté : JPG, PNG ou WebP.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("L'image doit faire moins de 5 Mo.");
      return;
    }

    setBusy(kind);
    try {
      const ext = file.name.split(".").pop()?.toLowerCase() || "webp";
      const path = `${session.user.id}/${kind}/${Date.now()}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from("profile-media")
        .upload(path, file, { cacheControl: "3600", upsert: false, contentType: file.type });

      if (uploadError) throw uploadError;

      const { data } = supabase.storage.from("profile-media").getPublicUrl(path);
      const column = kind === "avatar" ? "avatar_url" : "banner_url";

      const { error: updateError } = await supabase
        .from("profiles")
        .update({ [column]: data.publicUrl, updated_at: new Date().toISOString() })
        .eq("id", session.user.id);

      if (updateError) throw updateError;

      setLocalProfile((current) => current ? { ...current, [column]: data.publicUrl } : current);
      setNotice(kind === "avatar" ? "Avatar mis à jour." : "Bannière mise à jour.");
      window.dispatchEvent(new Event("gamemate-profile-updated"));
      await supabase.rpc("sync_profile_objectives");
      await loadCustomization();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Impossible d'envoyer l'image.");
    } finally {
      setBusy(null);
    }
  }

  async function equipCosmetic(cosmetic: Cosmetic | null, slot: "frame" | "banner") {
    setBusy(`equip-${slot}`);
    setError("");
    setNotice("");
    const { error: rpcError } = await supabase.rpc("equip_profile_cosmetic", {
      p_cosmetic_id: cosmetic?.id ?? null,
      p_slot: slot,
    });

    if (rpcError) setError(rpcError.message);
    else {
      setNotice(cosmetic ? `${cosmetic.name} équipé.` : `${slot === "frame" ? "Cadre" : "Bannière"} retiré.`);
      await loadCustomization();
      window.dispatchEvent(new Event("gamemate-profile-updated"));
    }
    setBusy(null);
  }

  async function claimObjective(objective: Objective) {
    setBusy(`claim-${objective.id}`);
    setError("");
    setNotice("");

    const { error: claimError } = await supabase.rpc("claim_objective_reward", {
      p_objective_id: objective.id,
    });

    if (claimError) setError(claimError.message);
    else {
      setNotice("Récompense ajoutée à ta bibliothèque.");
      await loadCustomization();
    }
    setBusy(null);
  }

  function openSetup(section: SetupSection) {
    setSetupSection(section);
    setTab("setup");
    setNotice("");
    setError("");
  }

  async function finishSetup(message: string) {
    setNotice(message);
    window.dispatchEvent(new Event("gamemate-profile-updated"));
    await loadCustomization();
    resetSection(setupSection);
  }

  async function saveIdentity() {
    if (!session?.user?.id) return;
    if (!basicDraft.username.trim() || !basicDraft.display_name.trim()) {
      setError("Le pseudo et le nom affiché sont obligatoires.");
      return;
    }
    setSavingSetup(true);
    setError("");
    setNotice("");
    const { error: updateError } = await supabase.from("profiles").update({
      username: basicDraft.username.trim(),
      display_name: basicDraft.display_name.trim(),
      bio: basicDraft.bio.trim() || null,
      region: basicDraft.region.trim() || null,
      language: basicDraft.language.trim()===initial.identity.language ? (localProfile?.language || null) : basicDraft.language.trim() || null,
      updated_at: new Date().toISOString(),
    }).eq("id", session.user.id);
    if (updateError) setError(updateError.message);
    else await finishSetup("Identité enregistrée.");
    setSavingSetup(false);
  }

  async function saveGames() {
    if (!session?.user?.id) return;
    if (!gamesReady || !gameCatalog.length) return;
    setSavingSetup(true);
    setError("");
    setNotice("");
    try {
      if (gameDrafts.some(game => !game.platform_id)) {
        throw new Error("Choisis une plateforme pour chaque jeu.");
      }
      const { error: saveError } = await supabase.rpc("save_my_games_v22", {
        p_games: gameDrafts.map((game,i) => ({
          ...game, is_primary:gameDrafts.some(g=>g.is_primary) ? game.is_primary : i===0
        })),
      });
      if (saveError) throw new Error("Vérifie tes jeux et plateformes. Aucune modification enregistrée.");
      await finishSetup("Préférences de jeu enregistrées.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Impossible d'enregistrer les jeux.");
    }
    setSavingSetup(false);
  }

  async function savePreferences() {
    if (!session?.user?.id) return;
    if (selectedDnaIds.length > 8) {
      setError("Choisis jusqu’à huit traits de jeu.");
      return;
    }
    setSavingSetup(true);
    setError("");
    setNotice("");
    try {
      const currentDnaIds = new Set(gamingDna.map((tag) => tag.id));
      const dnaToAdd = selectedDnaIds.filter((id) => !currentDnaIds.has(id));
      const dnaToRemove = gamingDna.map((tag) => tag.id).filter((id) => !selectedDnaIds.includes(id));
      if (dnaToAdd.length) {
        const { error: insertDnaError } = await supabase.from("user_gaming_dna").insert(
          dnaToAdd.map((tagId) => ({ user_id: session.user.id, tag_id: tagId }))
        );
        if (insertDnaError) throw insertDnaError;
      }
      if (dnaToRemove.length) {
        const { error: deleteDnaError } = await supabase.from("user_gaming_dna").delete()
          .eq("user_id", session.user.id).in("tag_id", dnaToRemove);
        if (deleteDnaError) throw deleteDnaError;
      }

      const currentLookingIds = new Set(lookingFor.map((option) => option.id));
      const lookingToAdd = selectedLookingIds.filter((id) => !currentLookingIds.has(id));
      const lookingToRemove = lookingFor.map((option) => option.id).filter((id) => !selectedLookingIds.includes(id));
      if (lookingToAdd.length) {
        const { error: insertLookingError } = await supabase.from("user_looking_for").insert(
          lookingToAdd.map((optionId) => ({ user_id: session.user.id, option_id: optionId }))
        );
        if (insertLookingError) throw insertLookingError;
      }
      if (lookingToRemove.length) {
        const { error: deleteLookingError } = await supabase.from("user_looking_for").delete()
          .eq("user_id", session.user.id).in("option_id", lookingToRemove);
        if (deleteLookingError) throw deleteLookingError;
      }
      await finishSetup("Style de jeu enregistré.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Impossible d'enregistrer les préférences.");
    }
    setSavingSetup(false);
  }

  async function saveAvailability() {
    if (!session?.user?.id) return;
    if (!availabilityDraft.length || availabilityDraft.some(row=>!row.start_time || !row.end_time || row.start_time>=row.end_time || !row.timezone.trim())) {
      setError("Vérifie les jours, les horaires et le fuseau sélectionnés.");
      return;
    }
    setSavingSetup(true);
    setError("");
    setNotice("");
    try {
      // A player can have multiple windows on a given day. Match by row ID only.
      const user = session.user.id;
      const previous = new Map(initial.availability.map(row => [row.id, row]));
      const kept = new Set(availabilityDraft.map(row => row.id));
      const hours = (row: Fields["availability"][number]) => ({
        start_time: row.start_time, end_time: row.end_time, timezone: row.timezone.trim()
      });
      for (const row of availabilityDraft) {
        if (row.id == null || !differ(previous.get(row.id), row)) continue;
        const {error:writeError} = await supabase.from("user_availability").update(hours(row))
          .eq("user_id",user).eq("id",row.id).select("id").single();
        if (writeError) throw writeError;
      }
      const added = availabilityDraft.filter(row=>row.id == null).map(row=>({
        user_id:user, day_of_week:row.day_of_week, ...hours(row)
      }));
      if (added.length) {
        const {error:insertError} = await supabase.from("user_availability").insert(added);
        if (insertError) throw insertError;
      }
      const removed = initial.availability.filter(row=>!kept.has(row.id)).map(row=>row.id);
      if (removed.length) {
        const {error:deleteError} = await supabase.from("user_availability").delete()
          .eq("user_id",user).in("id",removed);
        if (deleteError) throw deleteError;
      }
      await finishSetup("Disponibilités enregistrées.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Impossible d'enregistrer les disponibilités.");
    }
    setSavingSetup(false);
  }

  if (!session) {
    return (
      <section className="prc locked">
        <div>
          <span className="prc-eyebrow">MON PROFIL</span>
          <h1>Personnalise ton identité HUSHBACK.</h1>
          <p>Connecte-toi pour accéder à ton profil et à ta bibliothèque.</p>
          <button className="prc-btn primary" type="button" onClick={onLogin}>Se connecter</button>
        </div>
      </section>
    );
  }

  if (loading && !localProfile) {
    return <section className="prc loading">Chargement du profil...</section>;
  }

  const bannerStyle = equippedBanner?.style?.gradient
    ? { backgroundImage: equippedBanner.style.gradient }
    : localProfile?.banner_url
      ? { backgroundImage: `linear-gradient(90deg,rgba(3,10,20,.42),rgba(12,8,31,.34)),url("${localProfile.banner_url}")` }
      : { backgroundImage: "linear-gradient(90deg, #0b0819c9, #24113433), url(/hushback/horizon.webp)" };

  const title = localProfile?.display_name || localProfile?.username || displayName;
  const games = [...userGames].sort((a, b) => Number(b.is_primary) - Number(a.is_primary));
  const schedule = new Map<string, number[]>();
  for (const slot of availability) {
    const time = slot.start_time.slice(0,5) + " – " + slot.end_time.slice(0,5);
    schedule.set(time, [...(schedule.get(time) ?? []), slot.day_of_week]);
  }
  const jump = (next:typeof tab, section?:SetupSection) => {
    if(savingSetup)return;
    if(section) openSetup(section);
    else {
      if(tab==="setup"||next==="setup"){setNotice("");setError("");}
      setTab(next);
    }
    profileRef.current?.closest(".gm-content")?.scrollTo({top:0});
  };
  const upload = (kind:"avatar"|"banner") => {
    (kind==="avatar" ? avatarInputRef : bannerInputRef).current?.click();
  };
  const entries = [
    ["profile","user","Vue d’ensemble"],
    ["setup","edit","Modifier"],
    ["privacy","shield","Confidentialité"],
    ["library","palette","Mes objets"],
  ] as const;
  const editButton=(section:SetupSection,label:string)=>(
    <button type="button" className="id-icon" aria-label={label} title={label} onClick={()=>jump("setup",section)}>
      <Icon name="edit" size={16}/>
    </button>
  );
  return (
    <div ref={profileRef} className="prc hb-player" data-view={tab}>
      <section className="id-cover">
        <div className={`id-landscape ${equippedBanner?.style?.class ?? ""}`} style={bannerStyle} />
        <button type="button" className="id-cover-edit" disabled={busy==="banner"} onClick={()=>upload("banner")}>
          <Icon name="edit" size={14}/>{busy==="banner"?"Envoi…":"Changer la bannière"}
        </button>
        <div className="id-row">
          <div className="id-face">
            <div className={`prc-avatar-frame ${equippedFrame?.style?.class ?? ""}`} style={equippedFrame?.style?.accent ? {borderColor:equippedFrame.style.accent}:undefined}>
              <div className="prc-avatar">
                {localProfile?.avatar_url?<img src={localProfile.avatar_url} alt={title}/>:avatarLetter}
              </div>
            </div>
            <button type="button" disabled={busy==="avatar"} aria-label="Changer l’avatar" title="Changer l’avatar" onClick={()=>upload("avatar")}>
              <Icon name={busy==="avatar"?"clock":"edit"} size={16}/>
            </button>
          </div>
          <div className="id-name">
            <h1 title={title}>{title}</h1>
            <div className="id-meta">
              {localProfile?.username && <b>@{localProfile.username}</b>}
              {localProfile?.region && <span><Icon name="map-pin" size={14}/>{localProfile.region}</span>}
              {localProfile?.language && <span><Icon name="globe" size={14}/>{languageLabel(localProfile.language)}</span>}
            </div>
          </div>
          <div className="id-actions">
            <button className="id-outline" type="button" onClick={onShop}><Icon name="sparkles" size={17}/>Boutique</button>
            <button className="id-cta" type="button" onClick={()=>jump("setup","identity")}><Icon name="edit" size={16}/>Modifier mon profil</button>
          </div>
        </div>
        {(["avatar","banner"] as const).map(kind=><input key={kind} ref={kind==="avatar"?avatarInputRef:bannerInputRef}
          type="file" accept="image/png,image/jpeg,image/webp" hidden
          onChange={event=>{
            const file=event.target.files?.[0];
            if(file) void uploadProfileImage(kind,file);
            event.currentTarget.value="";
          }}/>)}
      </section>
      <nav className="id-tabs" aria-label="Mon profil">
        {entries.map(([key,icon,label])=><button type="button" key={key} aria-current={tab===key?"page":undefined} onClick={()=>jump(key)}>
          <Icon name={icon} size={17}/>{label}
          {key==="setup" && Object.values(dirty).some(Boolean) && <i className="he-changed" aria-label="Modifications en attente"/>}
          {key==="library" && ownedIds.size>0 && <span>{ownedIds.size}</span>}
        </button>)}
      </nav>
      {tab!=="setup" && (notice||error) && <div role={error?"alert":"status"} className={`prc-notice ${error?"error":""}`}>
        {error||notice}{error && <button type="button" onClick={()=>void loadCustomization()}>Actualiser</button>}
      </div>}
      {tab==="profile"? (
        <div className="id-grid">
          <div className="id-column">
            <section className="id-panel">
              <header>
                <h2><Icon name="gamepad"/>Mes jeux <small>{games.length}</small></h2>
                <button className="id-link" onClick={()=>jump("setup","games")}><Icon name="plus" size={16}/>Gérer mes jeux</button>
              </header>
              {!gamesReady?<p>Chargement des jeux…</p>:games.length?(
              <div className="id-games">
                {games.slice(0,allGames?games.length:4).map(game=>{
                  const tile=gameArt[Number(game.game_id)];
                  const logo=tile?.[0]===game.gameName ? tile[1] : undefined;
                  const details=[game.platformName,game.rank_text,game.role_text,game.mode_text].filter(Boolean).join(" · ");
                  return <article className={game.is_primary?"id-main-game":""} key={game.game_id+"-"+game.platform_id}>
                    <span aria-hidden className="id-art" style={logo!==undefined ? {backgroundImage:"url(/collections/games.webp)",backgroundPosition:(logo%8)*100/7+"% "+Math.floor(logo/8)*100/7+"%"}:undefined}>
                      {logo===undefined&&<Icon name="gamepad"/>}
                    </span>
                    <div className="id-details">
                      {game.is_primary&&<em><Icon name="star" size={12}/>Jeu principal</em>}
                      <strong>{game.gameName}</strong>
                      <span>{details||"Plateforme à préciser"}</span>
                      {(game.mic_enabled||game.crossplay_enabled)&&<div className="id-tools">
                        {game.mic_enabled&&<span><Icon name="mic" size={13}/>Micro</span>}
                        {game.crossplay_enabled&&<span><Icon name="globe" size={13}/>Crossplay</span>}
                      </div>}
                    </div>
                  </article>
                })}
              </div>):<button type="button" className="id-empty" onClick={()=>jump("setup","games")}><Icon name="plus"/>Choisir mon premier jeu</button>}
              {games.length>4 && <button className="id-expand" aria-expanded={allGames} onClick={()=>setAllGames(v=>!v)}>{allGames?"Réduire":"Voir tous mes jeux ("+games.length+")"} <Icon name="chevron-down" size={15}/></button>}
            </section>
            <section className="id-panel">
              <header><h2><Icon name="target"/>Mon style de jeu</h2>{editButton("preferences","Modifier mon style de jeu")}</header>
              <div className="id-tags">{gamingDna.length?gamingDna.map(tag=><span key={tag.id}>{tag.name}</span>):<button className="id-link" onClick={()=>jump("setup","preferences")}>Choisir mes préférences</button>}</div>
              <div className="id-wants"><strong>Je recherche</strong><p>{lookingFor.map(item=>item.label).join(" · ") || "Indique le type de partie que tu recherches."}</p></div>
            </section>
          </div>
          <div className="id-column">
            <section className="id-panel">
              <header><h2><Icon name="user"/>À propos</h2>{editButton("identity","Modifier ma présentation")}</header>
              <p>{localProfile?.bio || "Ajoute une bio pour te présenter aux autres joueurs."}</p>
              {completion.nextTask && <div className="id-progress">
                <div><strong>Profil complété</strong><b>{completion.percent}%</b></div>
                <progress max={100} value={completion.percent} aria-label="Profil complété" />
                <button type="button" className="id-link" onClick={()=>{
                  const task=completion.nextTask;
                  if(task?.id==="avatar"||task?.id==="banner") upload(task.id);
                  else if(task)jump("setup",task.section);
                }}>{completion.nextTask.label} <Icon name="arrow-right" size={14}/></button>
              </div>}
            </section>
            <section className="id-panel">
              <header><h2><Icon name="calendar"/>Disponibilités</h2>{editButton("availability","Modifier mes disponibilités")}</header>
              {schedule.size ? Array.from(schedule,([time,week])=><div className="id-time" key={time}>
                <div>{[1,2,3,4,5,6,0].map(d=><span key={d} className={week.includes(d)?"id-day":""} aria-label={days[d]+(week.includes(d)?", disponible":", indisponible")}>{days[d]}</span>)}</div>
                <strong><Icon name="clock" size={15}/>{time}</strong>
              </div>):<button className="id-link" onClick={()=>jump("setup","availability")}><Icon name="plus" size={15}/>Ajouter un créneau</button>}
            </section>
            <section className="id-panel">
              <header><h2><Icon name="palette"/>Apparence</h2><button className="id-link" onClick={()=>jump("library")}>Mes objets <Icon name="chevron-right" size={15}/></button></header>
              {(["frame","banner"] as const).map(kind=>{
                const item=kind==="frame"?equippedFrame:equippedBanner;
                return <div key={kind} className="id-equipped">
                  {kind==="frame"?<span className="id-mini" style={{borderColor:item?.style?.accent||"var(--hb-accent)"}}>{localProfile?.avatar_url?<img src={localProfile.avatar_url} alt=""/>:avatarLetter}</span>:<span className="id-mini-cover" style={bannerStyle}/>}
                  <div><small>{kind==="frame"?"Cadre":"Bannière"}</small><strong>{item?.name??(kind==="frame"?"Classique":localProfile?.banner_url?"Image personnelle":"Horizon")}</strong></div>
                  {item&&<button className="id-icon" type="button" aria-label={"Déséquiper "+item.name} title={"Déséquiper "+item.name} disabled={busy==="equip-"+kind} onClick={()=>void equipCosmetic(null,kind)}><Icon name="close" size={15}/></button>}
                </div>;
              })}
              {equippedBanner && <p className="id-hint">Retire la bannière équipée pour afficher ton image personnelle.</p>}
            </section>
          </div>
        </div>
      ) : tab === "setup" ? (
        <ProfileEditor section={setupSection} select={id=>{
          if(id!==setupSection) { setNotice("");setError("");setSetupSection(id); }
        }}
          values={values} change={change} dirty={dirty}
          reset={()=>{resetSection(setupSection);setNotice("");setError("");}}
          save={()=>{if(!savingSetup && dirty[setupSection]){
            const action={identity:saveIdentity,games:saveGames,preferences:savePreferences,availability:saveAvailability}[setupSection];
            void action().catch(()=>{setSavingSetup(false);setError("Vérifie ta connexion puis réessaie.")});
          }}}
          avatar={localProfile?.avatar_url} accent={equippedFrame?.style?.accent} frame={equippedFrame?.style?.class}
          banner={bannerStyle} bannerClass={equippedBanner?.style?.class} media={upload}
          gamesReady={gamesReady} titles={gameCatalog} platforms={platformCatalog}
          traits={dnaOptions} goals={lookingOptions} saving={savingSetup || !!busy}
          retry={()=>void loadCustomization()} notice={notice} error={error}
        />
      ) : tab === "privacy" ? (
        <ProfilePrivacyPanel />
      ) : (
        <div className="prc-library">
          <section className="prc-library-top">
            <div>
              <span className="prc-eyebrow">COSMÉTIQUES</span>
              <h2>Mes objets</h2>
              <p>Équipe les éléments obtenus et découvre ceux à débloquer.</p>
            </div>
            <div className="prc-library-filters">
              <button type="button" onClick={onShop}>Boutique ↗</button>
              {(["all","owned","frames","banners"] as const).map((filter) => (
                <button key={filter} type="button" className={libraryFilter === filter ? "active" : ""} onClick={() => setLibraryFilter(filter)}>
                  {filter === "all" ? "Tout" : filter === "owned" ? "Possédés" : filter === "frames" ? "Cadres" : "Bannières"}
                </button>
              ))}
            </div>
          </section>

          <section className="prc-cosmetic-grid">
            {filteredCosmetics.map((item) => {
              const owned = ownedIds.has(item.id);
              const equipped = item.cosmetic_type === "frame"
                ? localProfile?.equipped_frame_id === item.id
                : localProfile?.equipped_banner_cosmetic_id === item.id;

              return (
                <article className={`prc-cosmetic ${item.rarity}`} key={item.id}>
                  <div className={`prc-cosmetic-preview ${item.style?.class ?? ""}`}>
                    {item.cosmetic_type === "frame" ? (
                      <div className={`prc-preview-frame ${item.style?.class ?? ""}`}>
                        <span>{avatarLetter}</span>
                      </div>
                    ) : (
                      <div className="prc-preview-banner" style={{ backgroundImage: item.style?.gradient ?? undefined }}>
                        <span>HUSHBACK</span>
                      </div>
                    )}
                    <b>{item.rarity}</b>
                  </div>

                  <div className="prc-cosmetic-copy">
                    <span>{item.cosmetic_type === "frame" ? "CADRE" : "BANNIÈRE"}</span>
                    <h3>{item.name}</h3>
                    <p>{item.unlock_label ?? "Cosmétique HUSHBACK"}</p>
                  </div>

                  <div className="prc-cosmetic-action">
                    {owned ? (
                      <button
                        type="button"
                        className={equipped ? "equipped" : ""}
                        disabled={busy === `equip-${item.cosmetic_type}`}
                        onClick={() =>
                          void equipCosmetic(
                            equipped ? null : item,
                            item.cosmetic_type
                          )
                        }
                      >
                        {busy === `equip-${item.cosmetic_type}`
                          ? "Mise à jour..."
                          : equipped
                            ? "Déséquiper"
                            : "Équiper"}
                      </button>
                    ) : item.unlock_method === "purchase" ? (
                      <button type="button" disabled>
                        {item.price_eur_cents != null ? `${(item.price_eur_cents / 100).toFixed(2).replace(".", ",")} € · bientôt` : "Boutique bientôt"}
                      </button>
                    ) : (
                      <span className="locked-label">À débloquer</span>
                    )}
                  </div>
                </article>
              );
            })}
          </section>

          <section className="prc-objectives">
            <header>
              <span className="prc-eyebrow">OBJECTIFS</span>
              <h2>Récompenses à obtenir</h2>
            </header>

            <div className="prc-objective-list">
              {objectives.map((objective) => {
                const current = progress.find((item) => item.objective_id === objective.id);
                const value = current?.progress ?? 0;
                const complete = Boolean(current?.completed_at) || value >= objective.target_value;
                const claimed = Boolean(current?.claimed_at) || Boolean(objective.reward_cosmetic_id && ownedIds.has(objective.reward_cosmetic_id));
                const reward = cosmetics.find((item) => item.id === objective.reward_cosmetic_id);

                return (
                  <div className="prc-objective" key={objective.id}>
                    <div className="prc-objective-copy">
                      <strong>{objective.title}</strong>
                      <p>{objective.description}</p>
                      <div className="prc-progress">
                        <i style={{ width: `${Math.min(100, Math.round((value / objective.target_value) * 100))}%` }} />
                      </div>
                      <small>{value} / {objective.target_value}</small>
                    </div>

                    <div className="prc-objective-reward">
                      <span>Récompense</span>
                      <strong>{reward?.name ?? "Cosmétique"}</strong>
                    </div>

                    <button
                      type="button"
                      disabled={!complete || claimed || busy === `claim-${objective.id}`}
                      onClick={() => void claimObjective(objective)}
                    >
                      {claimed ? "Obtenu" : complete ? "Récupérer" : "Verrouillé"}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
