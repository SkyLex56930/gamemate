import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import {
  PrivacyView,
  keys,
  readPrivacy,
  type PrivacySettings,
} from "./ProfilePrivacyView";

export default function ProfilePrivacyPanel({
  onDirty,
}: {
  onDirty?: (flag: boolean) => void;
}) {
  const [original, remember] = useState<PrivacySettings | null>(null);
  const [value, setValue] = useState<PrivacySettings | null>(null);
  const [busy, setBusy] = useState(false),
    [feedback, setFeedback] = useState(""),
    [error, setError] = useState(""),
    [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const reply = await supabase.rpc("get_my_profile_privacy");
        if (!active) return;
        if (reply.error) throw reply.error;
        const saved = readPrivacy(reply.data);
        setValue(saved);
        remember(saved);
      } catch {
        if (active)
          setError("Impossible de lire tes réglages. Ils restent inchangés.");
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [attempt]);
  useEffect(() => {
    onDirty?.(
      !!original && !!value && keys.some((k) => original[k] !== value[k]),
    );
  }, [original, value, onDirty]);
  function clear() {
    setFeedback("");
    setError("");
  }
  async function save() {
    if (!value || busy) return;
    clear();
    setBusy(true);
    try {
      const args = Object.fromEntries(keys.map((k) => ["p_" + k, value[k]]));
      const reply = await supabase.rpc("update_my_profile_privacy_v16", args);
      if (reply.error) throw reply.error;
      const saved = readPrivacy(reply.data);
      remember(saved);
      setValue(saved);
      setFeedback("Confidentialité enregistrée.");
    } catch {
      setError(
        "Enregistrement non confirmé. Vérifie ta connexion et réessaie.",
      );
    } finally {
      setBusy(false);
    }
  }
  if (!original || !value)
    return (
      <div className="hpv hpv-wait" role={error ? "alert" : "status"}>
        {error || "Chargement de tes réglages…"}
        {error && (
          <button
            type="button"
            onClick={() => {
              clear();
              retry((n) => n + 1);
            }}
          >
            Réessayer
          </button>
        )}
      </div>
    );
  return (
    <PrivacyView
      value={value}
      original={original}
      feedback={feedback}
      busy={busy}
      error={error}
      toggle={(k) => {
        clear();
        setValue({ ...value, [k]: !value[k] });
      }}
      cancel={() => {
        clear();
        setValue(original);
      }}
      save={() => void save()}
    />
  );
}
