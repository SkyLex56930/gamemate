"use client";
import { useEffect } from "react";

// Supabase can return to the site root instead of the requested route.
// Keep recovery credentials in the fragment, never in the request URL.
export default function RecoveryReturn() {
  useEffect(() => {
    const params = new URLSearchParams(location.hash.slice(1));
    if (
      params.get("type") === "recovery" ||
      params.get("error_code") === "otp_expired"
    ) {
      const fragment = location.hash;
      history.replaceState(history.state, "", location.pathname);
      location.replace("/recuperation" + fragment);
    }
  }, []);
  return null;
}
