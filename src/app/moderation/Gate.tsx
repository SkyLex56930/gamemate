"use client";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import Link from "next/link";
import { StaffDesk } from "./Desk";
export default function Gate() {
  const [db] = useState(() => createClient());
  const [account, set] = useState<string | null>();
  useEffect(() => {
    let alive = true,
      seq = 0,
      timer: number,
      active = "";
    const verify = (id?: string) => {
      const version = ++seq;
      window.clearTimeout(timer);
      if (!id) {
        set(null);
        active = "";
        return;
      }
      if (id !== active) set(undefined);
      active = id;
      timer = window.setTimeout(async () => {
        try {
          const { data, error } = await db.auth.getUser();
          if (alive && version === seq)
            set(!error && data.user?.id === id ? id : null);
        } catch {
          if (alive && version === seq) set(null);
        }
      }, 0);
    };
    const {
      data: { subscription },
    } = db.auth.onAuthStateChange((_, s) => {
      if (alive) verify(s?.user.id);
    });
    return () => {
      alive = false;
      window.clearTimeout(timer);
      subscription.unsubscribe();
    };
  }, [db]);
  return (
    <main className="md-web">
      <div className="md-brand">
        <Link href="/" aria-label="HUSHBACK" className="md-logo" />
        <Link href="/">← Accueil</Link>
      </div>
      {account ? (
        <StaffDesk key={account} client={db} userId={account} />
      ) : (
        <div className="md-desk">
          <div className="md-panel md-login">
            <small>ÉQUIPE HUSHBACK</small>
            <h1>Modération</h1>
            {account === null ? (
              <>
                <p>
                  Connecte-toi avec ton compte de modération pour accéder à ton
                  équipe.
                </p>
                <a
                  className="md-primary"
                  href={
                    window.location.hash === "#suggestions"
                      ? "/login?retour=suggestions"
                      : window.location.hash === "#tickets"
                      ? "/login?retour=tickets"
                      : "/login?retour=moderation"
                  }
                >
                  Se connecter
                </a>
              </>
            ) : (
              <p role="status">Vérification de la session…</p>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
