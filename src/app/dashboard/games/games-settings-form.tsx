"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { Choice, Title, Device } from "@/app/member/gameCatalog";
import { GamePicker } from "@/app/member/GamePicker";
import { verify, saveGroup, explain } from "@/app/member/data";

export type GameSettings = {
  userId: string;
  games: Title[];
  platforms: Device[];
  initialSelections: Choice[];
};
export default function GamesSettingsForm({
  userId,
  games,
  platforms,
  initialSelections,
  onboarding = false,
}: GameSettings & { onboarding?: boolean }) {
  const [base, setBase] = useState(initialSelections);
  const [rows, setRows] = useState(initialSelections);
  const [message, report] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  async function save() {
    if (busy) return;
    setBusy(true);
    report("");
    try {
      if (JSON.stringify(rows) !== JSON.stringify(base)) {
        const before = { games: base, style: [], goal: [], slots: [] };
        const next = await saveGroup(
          userId,
          before,
          { ...before, games: rows },
          "games",
        );
        setRows(next.games);
        setBase(next.games);
      }
      if (onboarding) {
        await verify(userId);
        const { error } = await createClient()
          .from("profiles")
          .update({ onboarding_step: 3, updated_at: new Date().toISOString() })
          .eq("id", userId)
          .select("id")
          .single();
        if (error) throw error;
        router.push("/onboarding/gaming-dna");
      } else report("Tes jeux ont été enregistrés.");
      router.refresh();
    } catch (e) {
      report(explain(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mx-auto max-w-3xl rounded-3xl border border-white/10 bg-white/[0.025] p-4 md:p-7">
      <fieldset disabled={busy} className="min-w-0">
        <GamePicker
          titles={games}
          platforms={platforms}
          value={rows}
          onChange={(next) => {
            setRows(next);
            report("");
          }}
        />
      </fieldset>
      {!rows.length && base.length > 0 && (
        <p className="mt-4 text-sm text-amber-200">
          L’enregistrement retirera tous les jeux de ton profil.
        </p>
      )}
      <p role="status" className="mt-4 text-sm text-violet-200">
        {message}
      </p>
      <button
        type="button"
        className="mt-3 rounded-xl bg-violet-600 px-5 py-3 font-semibold hover:bg-violet-500 disabled:opacity-50"
        onClick={save}
        disabled={busy}
      >
        {busy
          ? "Enregistrement…"
          : onboarding
            ? !rows.length && !base.length
              ? "Choisir plus tard"
              : "Enregistrer et continuer"
            : "Enregistrer mes jeux"}
      </button>
    </div>
  );
}
