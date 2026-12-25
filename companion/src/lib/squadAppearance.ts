import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { supabase } from "../lib/supabase";

export const presets = { squad: "HUSHBACK", horizon: "Horizon", aurora: "Aurore", orbit: "Orbite" };
export const shapes = { shield: "Blason", circle: "Cercle", square: "Carré" };
export type Appearance = {
  logo: string | null;
  banner: string | null;
  accent: string | null;
  preset: keyof typeof presets;
  shape: keyof typeof shapes;
  use_legacy: boolean;
};
export type SquadLook = Appearance & {
  squad_id: string;
  version: string | null;
  legacy: string | null;
  viewer: string;
};
export const defaults: Appearance = {
  logo: null,
  banner: null,
  preset: "squad",
  shape: "shield",
  accent: null,
  use_legacy: true,
};
const fields = "squad_id,version,logo,banner,preset,shape,accent,use_legacy";
const assets = {
  squad: 'url("/hushback/squad.webp")',
  horizon: 'url("/hushback/horizon.webp")',
  aurora: "linear-gradient(130deg,#241048 12%,#754cf0 42%,#37dec4 62%,#225197 73%,#171435 95%)",
  orbit:
    "radial-gradient(circle at 70% 66%,#1a102a 0%,#541747 14%,#ffb485 14.5%,#f0388b 15%,#571953 22%,#251039 40%,#140d25 75%)",
};
// Only locally cropped raster data or the project's existing media bucket can be shown.
function legacyLogo(url: unknown) {
  const base = import.meta.env.VITE_SUPABASE_URL;
  return typeof url === "string" &&
    base?.startsWith("https://") &&
    url.startsWith(base + "/storage/v1/object/public/squad-media/")
    ? url
    : null;
}
export function logoSource(look: Appearance & { legacy?: string | null }) {
  return look.logo || (look.use_legacy ? look.legacy : null);
}
export function artwork(look: Appearance) {
  const image = look.banner ? 'url("' + look.banner + '")' : assets[look.preset];
  return {
    "--sq-art": image,
    "--sq-paint": look.accent || "var(--hb-accent,#da92ff)",
    ...(look.accent
      ? {
          "--sq-accent": "color-mix(in srgb,var(--sq-paint) 52%,white)",
          "--sq-border": "color-mix(in srgb,var(--sq-accent) 46%,transparent)",
          "--sq-tint": "color-mix(in srgb,var(--sq-paint) 22%,#ffffff07)",
        }
      : {}),
  } as CSSProperties;
}
export function customArt(look: Appearance) {
  return !!look.banner || look.preset !== "squad";
}

// One subscription for the persistent Squads panel and the home page.
// Never put images into chat queries, local storage or a cross-account cache.
export function useSquadAppearance(
  id: string | undefined,
  viewer: string | null,
  onChange?: (look: SquadLook | null) => void,
) {
  const [stored, setStored] = useState<SquadLook | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const sequence = useRef(0);
  const saved = stored && stored.squad_id === id && stored.viewer === viewer ? stored : null;
  useEffect(() => onChange?.(saved), [saved, onChange]);
  const reload = useCallback(() => setRetry((i) => i + 1), []);
  useEffect(() => {
    setFailed(false);
    if (!id || !viewer) {
      setStored(null);
      return;
    }
    let active = true;
    async function read() {
      if (!active || !id || !viewer) return;
      const token = ++sequence.current;
      try {
        const [row, old] = await Promise.all([
          supabase.from("squad_appearance").select(fields).eq("squad_id", id).maybeSingle(),
          supabase.from("squads").select("avatar_url").eq("id", id).maybeSingle(),
        ]);
        if (!active || token !== sequence.current) return;
        if (row.error || old.error) throw Error();
        setFailed(false);
        setStored({
          ...defaults,
          version: null,
          ...row.data,
          legacy: legacyLogo(old.data?.avatar_url),
          squad_id: id,
          viewer,
        });
      } catch {
        if (active && token === sequence.current) setFailed(true);
      }
    }
    const channel = supabase
      .channel("squad-art-" + id + "-" + viewer)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "squad_appearance", filter: "squad_id=eq." + id },
        () => void read(),
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") void read();
      });
    // A disconnected realtime socket must not block opening the editor.
    void read();
    return () => {
      active = false;
      ++sequence.current;
      void supabase.removeChannel(channel);
    };
  }, [id, viewer, retry]);

  async function save(next: SquadLook) {
    if (!saved || !id || next.version !== saved.version || next.squad_id !== id || next.viewer !== viewer)
      return false;
    const { logo, banner, preset, accent, shape, use_legacy } = next;
    const version = crypto.randomUUID();
    const values = { logo, banner, preset, accent, shape, use_legacy, version };
    const table = supabase.from("squad_appearance");
    const write = saved.version
      ? table.update(values).eq("squad_id", id).eq("version", saved.version)
      : table.insert({ ...values, squad_id: id });
    const result = await write.select("version").maybeSingle();
    if (result.error && result.error.code !== "23505") throw result.error;
    if (result.data?.version !== version) {
      reload();
      return false;
    }
    setStored((previous) =>
      previous?.squad_id === id && previous.viewer === viewer && previous.version === saved.version
        ? { ...next, version }
        : previous,
    );
    reload();
    return true;
  }
  return { saved, failed, reload, save };
}
