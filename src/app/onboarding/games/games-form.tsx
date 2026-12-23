import OnboardingHeader from "@/components/onboarding/onboarding-header";
import GamesSettingsForm, {
  type GameSettings,
} from "@/app/dashboard/games/games-settings-form";
export default function GamesForm(props: GameSettings) {
  return (
    <main className="min-h-screen bg-[#0B0811] px-4 py-10 text-white">
      <div className="mx-auto max-w-3xl">
        <OnboardingHeader
          step={2}
          title="Tes jeux."
          highlightedTitle="Ton style."
          description="Choisis un jeu et ta plateforme. Tu peux préciser ton rôle, ton niveau et tes modes favoris maintenant ou plus tard."
        />
        <GamesSettingsForm {...props} onboarding />
      </div>
    </main>
  );
}
