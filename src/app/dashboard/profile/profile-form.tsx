"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  catalog,
  preferences,
  verify,
  type Preferences,
  type Catalog,
  type Identity,
  conflict,
} from "../../member/data";
import { Banner, I } from "../../member/shared";
import PlayerOverview from "../../member/PlayerOverview";

export default function ProfileForm({
  id,
  email,
  birthday,
  initialProfile,
}: {
  id: string;
  email: string;
  birthday: string;
  initialProfile: Identity;
}) {
  const router = useRouter();
  const [details, setDetails] = useState<{
    catalog: Catalog;
    prefs: Preferences;
  }>();
  const [failed, fail] = useState(false);
  const [profile, setProfile] = useState(initialProfile);
  const [draft, setDraft] = useState(initialProfile);
  const [editing, edit] = useState(false);
  const [date, setDate] = useState(birthday);
  const [savedDate, remember] = useState(birthday);
  const [saving, setSaving] = useState(false);
  const [message, tell] = useState("");
  useEffect(() => {
    let active = true;
    Promise.all([catalog(), preferences(id)])
      .then(([catalog, prefs]) => {
        if (active) setDetails({ catalog, prefs });
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
    };
  }, [id]);
  const begin = () => {
    setDraft(profile);
    setDate(savedDate);
    edit(true);
    tell("");
    window.scrollTo(0, 0);
  };
  async function save() {
    if (saving) return;
    if (draft.username.trim().length < 3) {
      tell("Choisis un pseudo d’au moins trois caractères.");
      return;
    }
    setSaving(true);
    tell("");
    try {
      await verify(id);
      const changes = {
        username: draft.username.trim(),
        display_name: draft.display_name.trim() || null,
        bio: draft.bio.trim() || null,
        region: draft.region.trim() || null,
        language: draft.language.trim() || null,
        date_of_birth: date || null,
        updated_at: new Date().toISOString(),
      };
      let query = createClient().from("profiles").update(changes).eq("id", id);
      if (profile.version) query = query.eq("updated_at", profile.version);
      const { data, error } = await query.select("updated_at").maybeSingle();
      if (error) {
        tell(
          error.code === "23505"
            ? "Ce pseudo est déjà utilisé."
            : "Enregistrement impossible. Vérifie les informations du profil.",
        );
        return;
      }
      if (!data) {
        tell(conflict);
        return;
      }
      setProfile({
        ...draft,
        username: changes.username,
        display_name: changes.display_name ?? "",
        bio: changes.bio ?? "",
        region: changes.region ?? "",
        language: changes.language ?? "",
        version: data.updated_at,
      });
      remember(date);
      edit(false);
      tell("Profil mis à jour.");
      window.scrollTo(0, 0);
      router.refresh();
    } catch {
      tell("Vérifie ta session et réessaie.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <main className="ho-page">
      <header>
        <Link href="/" className="ho-wordmark" aria-label="HUSHBACK" />
        <Link href="/">Retour à l’accueil</Link>
      </header>
      <h1 className="sr-only">Mon profil</h1>
      <Banner user={editing ? draft : profile} />
      {editing ? (
        <form
          className="ho-form"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <h2>Modifier mon profil</h2>
          <fieldset disabled={saving} className="ho-fields">
            {(
              [
                ["display_name", "Nom affiché"],
                ["username", "Pseudo"],
                ["region", "Région"],
                ["language", "Langue"],
              ] as const
            ).map(([field, label]) => (
              <label key={field}>
                {label}
                <input
                  required={field === "username"}
                  maxLength={
                    field === "display_name"
                      ? 40
                      : field === "username"
                        ? 24
                        : 60
                  }
                  value={draft[field]}
                  onChange={(e) =>
                    setDraft({ ...draft, [field]: e.target.value })
                  }
                />
              </label>
            ))}
            <label className="wide">
              Présentation
              <textarea
                rows={4}
                maxLength={500}
                value={draft.bio}
                onChange={(e) => setDraft({ ...draft, bio: e.target.value })}
              />
            </label>
            <label>
              E-mail du compte
              <input readOnly value={email} />
            </label>
            <label>
              Date de naissance
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
          </fieldset>
          <div className="ho-actions">
            <button type="submit" disabled={saving}>
              {saving ? "Enregistrement…" : "Enregistrer"}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                edit(false);
                tell("");
              }}
            >
              Annuler
            </button>
          </div>
          <p role="status">{message}</p>
        </form>
      ) : (
        <>
          <div className="ho-actions">
            <button className="ho-primary" onClick={begin}>
              <I n="pen" />
              Modifier mon profil
            </button>
            <Link href="/?profil=profil">
              <I n="profile" />
              Avatar et aperçu
            </Link>
            <Link href="/?profil=privacy">
              <I n="privacy" />
              Confidentialité
            </Link>
            <Link href="/boutique">
              Boutique <I n="next" />
            </Link>
          </div>
          {message && <p role="status">{message}</p>}
          <PlayerOverview
            user={profile}
            prefs={details?.prefs}
            catalog={details?.catalog}
            edit={begin}
            manage={(section) => router.push("/?profil=" + section)}
            failed={failed}
          />
        </>
      )}
    </main>
  );
}
