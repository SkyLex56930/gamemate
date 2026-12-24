import { redirect } from "next/navigation";
import "../../member.css";
import { createClient } from "@/lib/supabase/server";
import ProfileForm from "./profile-form";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select(
      `
      username,
      display_name,
      bio,
      region,
      date_of_birth,
      avatar_url,
      banner_url,
      language,
      updated_at,
      is_onboarding_complete
    `,
    )
    .eq("id", user.id)
    .single();

  if (!profile?.is_onboarding_complete) {
    redirect("/onboarding");
  }

  return (
    <ProfileForm
      key={user.id}
      id={user.id}
      email={user.email ?? ""}
      birthday={profile.date_of_birth ?? ""}
      initialProfile={{
        username: profile.username ?? "",
        display_name: profile.display_name ?? "",
        bio: profile.bio ?? "",
        region: profile.region ?? "",
        language: profile.language ?? "",
        avatar_url: profile.avatar_url ?? "",
        banner_url: profile.banner_url ?? "",
        version: profile.updated_at ?? null,
        complete: true,
      }}
    />
  );
}
