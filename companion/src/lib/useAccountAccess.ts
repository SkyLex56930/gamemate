import { useEffect, useRef, useState } from "react";
import { supabase } from "./supabase";
import { blank, requestAccess, type AccessMode, type Fields } from "./accountAccess";

export function useAccountAccess(initialMode: AccessMode = "login") {
  const [mode, setMode] = useState(initialMode);
  const [fields, setFields] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [invalid, setInvalid] = useState<keyof Fields>();
  const [resent, setResent] = useState(false);
  const [visible, setVisible] = useState(false);
  const [retryAt, setRetryAt] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const pending = useRef(false);

  useEffect(() => {
    if (!retryAt) return;
    const update = () => {
      const remaining = Math.max(0, Math.ceil((retryAt - Date.now()) / 1000));
      setSeconds(remaining);
      if (!remaining) setRetryAt(0);
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [retryAt]);

  function change(field: keyof Fields, value: string) {
    if (pending.current) return;
    setError("");
    setInvalid(undefined);
    setFields(old => ({ ...old, [field]: value }));
  }
  function select(next: "login" | "signup") {
    if (pending.current || mode === next) return;
    setFields(old => ({ ...blank, username: old.username, email: old.email.trim() }));
    setError("");
    setInvalid(undefined);
    setVisible(false);
    setResent(false);
    setMode(next);
  }
  async function submit() {
    if (pending.current || (mode === "verify" && retryAt > Date.now())) return;
    pending.current = true;
    setBusy(true);
    setError("");
    setInvalid(undefined);
    try {
      const result = await requestAccess(supabase.auth, mode, fields);
      if (result.kind === "error") {
        setError(result.message);
        setInvalid(result.field);
        return result.field;
      }
      setFields(old => ({ ...blank, email: old.email.trim().toLowerCase(), username: old.username }));
      setVisible(false);
      if (result.kind === "verify") {
        if (result.sent) {
          setSeconds(60);
          setRetryAt(Date.now() + 60000);
        }
        setResent(mode === "verify");
        setMode("verify");
      }
      // Only Supabase's auth listener may open the signed-in interface.
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return { mode, fields, change, select, busy, error, invalid, visible, setVisible, submit, seconds, resent };
}
