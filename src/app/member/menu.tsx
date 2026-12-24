"use client";
import { useEffect, useRef, useState, lazy, Suspense } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  verify,
  readProfile,
  type Account,
  type Identity,
  type Preferences,
} from "./data";
import { I, Face, Banner, Route, tabs, nickname, type Tab } from "./shared";
const Drawer = lazy(() => import("./drawer"));
const enTabs = [
  ["My profile", "Username, bio and public profile"],
  ["Games and availability", "Games, play style and schedule"],
  ["Privacy", "Visibility, invitations and calls"],
  ["Account and security", "Email, password and sessions"],
];

export function useMember(
  language: "fr" | "en",
  closeNav: () => void,
  external: boolean,
) {
  const [account, setAccount] = useState<Account | null | undefined>(
    external ? null : undefined,
  );
  const [start, setStart] = useState<Tab | null>(null);
  const [startGroup, setStartGroup] = useState<keyof Preferences>("games");
  const [staffId, setStaffId] = useState("");
  const [needsGames, setNeedsGames] = useState(false);
  const [quick, setQuick] = useState(false);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const fr = language === "fr";
  useEffect(() => {
    if (external) return;
    const db = createClient();
    let generation = 0,
      timer: number | undefined,
      alive = true,
      active: string | undefined;
    // Supabase auth callbacks run under its lock. Do the verified lookup after it is released.
    function sync(id?: string) {
      const version = ++generation;
      window.clearTimeout(timer);
      if (active !== id || !id) {
        active = id;
        setStaffId("");
        setNeedsGames(false);
        setStart(null);
        setQuick(false);
        setAccount(id ? undefined : null);
      }
      setError(false);
      if (!id) return;
      timer = window.setTimeout(async () => {
        try {
          const { data, error } = await db.auth.getUser();
          if (!alive || version !== generation) return;
          if (error || data.user?.id !== id) throw Error();
          const profile = await readProfile(id).catch(() => null);
          if (!alive || version !== generation) return;
          void db.rpc("get_my_admin_access").then(({data,error}) => {
            if (alive && version === generation) setStaffId(!error && data?.allowed ? id : "");
          });
          setAccount({ id, email: data.user.email ?? "", profile });
          const url = new URL(window.location.href);
          const target = url.searchParams.get("profil");
          if (
            target === "profil" ||
            target === "games" ||
            target === "style" ||
            target === "goal" ||
            target === "slots" ||
            target === "privacy"
          ) {
            if (target === "profil" || target === "privacy")
              setStart(target === "profil" ? "profile" : "privacy");
            else {
              setStartGroup(target);
              setStart("gaming");
            }
            url.searchParams.delete("profil");
            window.history.replaceState(window.history.state, "", url);
          }
          if (profile?.complete) {
            void db
              .from("user_games")
              .select("game_id")
              .eq("user_id", id)
              .limit(1)
              .then((result) => {
                if (alive && version === generation && !result.error)
                  setNeedsGames(result.data?.length === 0);
              });
          }
        } catch {
          if (alive && version === generation) {
            setStart(null);
            setQuick(false);
            setAccount(undefined);
            setError(true);
          }
        }
      }, 0);
    }
    const {
      data: { subscription },
    } = db.auth.onAuthStateChange((event, session) => {
      if (!alive) return;
      if (event === "SIGNED_OUT") {
        sync();
        return;
      }
      if (
        event === "INITIAL_SESSION" ||
        event === "USER_UPDATED" ||
        active !== session?.user.id
      )
        sync(session?.user.id);
    });
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };
    window.addEventListener("pageshow", restore);
    return () => {
      alive = false;
      window.clearTimeout(timer);
      subscription.unsubscribe();
      window.removeEventListener("pageshow", restore);
    };
  }, [external, attempt]);
  useEffect(() => {
    if (!quick) return;
    const outside = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setQuick(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setQuick(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [quick]);
  function open(tab: Tab) {
    setStartGroup("games");
    closeNav();
    setQuick(false);
    setStart(tab);
  }
  function leave() {
    setStart(null);
    setQuick(false);
    setAccount(null);
  }
  function change(profile: Identity) {
    setAccount((user) =>
      user?.id === account?.id && user ? { ...user, profile } : user,
    );
  }
  async function logout() {
    if (!account) return;
    try {
      await verify(account.id);
      const { error } = await createClient().auth.signOut({ scope: "local" });
      if (error) throw error;
      leave();
    } catch {
      open("settings");
      setError(true);
    }
  }
  if (account === null) return {};
  if (!account) {
    const checking = error ? (
      <button
        className="mb-retry"
        onClick={() => {
          setError(false);
          setAttempt((i) => i + 1);
        }}
      >
        {fr ? "Vérifier ma session" : "Check session"}
      </button>
    ) : (
      <span
        className="mb-check"
        aria-busy="true"
        aria-label={fr ? "Vérification de la session" : "Checking session"}
      />
    );
    return { header: checking, footer: <></>, mobile: checking };
  }
  const user = account.profile;
  const name = nickname(user);
  const title = fr ? "Mon compte" : "My account";
  const finish = user && !user.complete;
  const finishLabel = fr ? "Compléter mon profil" : "Finish my profile";
  const profileLabel = fr ? "Mon profil" : "My profile";
  const header = (
    <div
      className="mb-nav"
      ref={box}
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget))
          setQuick(false);
      }}
    >
      <button
        ref={trigger}
        className="mb-trigger"
        aria-expanded={quick}
        aria-controls={quick ? "mb-pop" : undefined}
        aria-label={title + " · " + name}
        onClick={() => {
          closeNav();
          setQuick(!quick);
        }}
      >
        <Face user={user} />
        <b>{name}</b>
        <I n="down" />
      </button>
      {quick && (
        <div id="mb-pop" className="mb-quick">
          <Banner user={user} edit={false} />
          {finish && (
            <a className="mb-finish" href="/onboarding">
              {finishLabel}
              <I n="next" />
            </a>
          )}
          <div className="mb-links">
            {staffId === account.id && (
              <a className="mb-finish" href="/moderation">
                {fr ? "Modération" : "Moderation"} <I n="next" />
              </a>
            )}
            {
              <a className="mb-finish" href="/boutique">
                {fr ? "Boutique · Stripe Test" : "Shop · Stripe Test"}
                <I n="next" />
              </a>
            }
            {tabs.map(([id, label, sub], i) => (
              <Route
                key={id}
                title={fr ? label : enTabs[i][0]}
                sub={fr ? sub : enTabs[i][1]}
                icon={id}
                onClick={() => open(id)}
              />
            ))}
          </div>
          <div className="mb-out">
            <button onClick={logout}>
              <I n="exit" />
              {fr ? "Se déconnecter" : "Sign out"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
  return {
    header,
    greeting: user
      ? (fr ? "Bon retour, " : "Welcome back, ") + name
      : undefined,
    mobile: (
      <>
        <button onClick={() => open("settings")}>{title}</button>
        {staffId === account.id && <a href="/moderation">{fr ? "Modération" : "Moderation"}</a>}
      </>
    ),
    controls: (
      <div className="hb-actions mb-actions">
        {finish ? (
          <a className="hb-action" href="/onboarding">
            <I n="profile" />
            {finishLabel}
          </a>
        ) : needsGames ? (
          <button className="hb-action" onClick={() => open("gaming")}>
            <I n="gaming" />
            {fr ? "Choisir mes jeux" : "Choose my games"}
          </button>
        ) : (
          <button className="hb-action" onClick={() => open("profile")}>
            <I n="profile" />
            {profileLabel}
          </button>
        )}
        <a className="hb-action hb-android" href="#download">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4" />
          </svg>
          {fr ? "Télécharger" : "Download"}
        </a>
      </div>
    ),
    footer: (
      <>
        <button onClick={() => open("settings")}>{title}</button>
        {staffId === account.id && <a href="/moderation">{fr ? "Modération" : "Moderation"}</a>}
        {<a href="/boutique">{fr ? "Boutique" : "Shop"}</a>}
        <button onClick={() => open("privacy")}>
          {fr ? "Confidentialité" : "Privacy"}
        </button>
      </>
    ),
    modal: start && (
      <Suspense
        fallback={
          <div className="mb-loading" role="status">
            Chargement…
          </div>
        }
      >
        <Drawer
          key={account.id}
          account={account}
          start={start}
          startGroup={startGroup}
          onProfile={change}
          onGames={(count) => setNeedsGames(!count)}
          onLogout={leave}
          logoutError={error}
          close={(menu) => {
            setStart(null);
            setError(false);
            setQuick(menu);
            trigger.current?.focus();
          }}
        />
      </Suspense>
    ),
  };
}
