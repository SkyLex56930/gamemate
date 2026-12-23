import type { Identity } from "./data";
const glyphs = {
  profile: "M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21a8 7 0 0 1 16 0",
  gaming:
    "M7 6H17C20 6 20.6 9.5 22 17Q22 21 19 19L16 16H8L5 19Q2 21 2 17C3.4 9.5 4 6 7 6ZM6 11h4m-2-2v4m7-1h.1m2.8-2h.1",
  privacy:
    "M12 2 3.8 5v6c0 5 4.2 9 8.2 11 4-2 8.2-6 8.2-11V5L12 2ZM8.5 11.6l2.4 2.4 4.8-5",
  settings: "M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3",
  exit: "M10 3H4v18h6M10 12h11m-5-5 5 5-5 5",
  next: "m9 6 6 6-6 6",
  down: "m6 9 6 6 6-6",
  back: "m14 6-6 6 6 6",
  close: "M6 6l12 12M6 18 18 6",
  check: "m4 12 5 5L20 6",
  pen: "m4 16 12-12a2.8 2.8 0 0 1 4 4L8 20l-5 1zM14 6l4 4",
  eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  clock: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 6v6l4 2",
  mail: "M3 5h18v14H3ZM3 6l9 7 9-7",
};
export function I({ n }: { n: keyof typeof glyphs }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={glyphs[n]} />
    </svg>
  );
}
export const tabs = [
  ["profile", "Mon profil", "Pseudo, bio et profil public"],
  ["gaming", "Mes jeux et disponibilités", "Jeux, style de jeu et créneaux"],
  ["privacy", "Confidentialité", "Visibilité, invitations et appels"],
  ["settings", "Compte et sécurité", "E-mail, mot de passe et sessions"],
] as const;
export type Tab = (typeof tabs)[number][0];
export type Page = Tab | "view" | "email" | "pass" | "sessions" | "signout";
export function nickname(user: Identity | null) {
  return user?.display_name || user?.username || "Mon compte";
}
function media(url?: string) {
  if (!url) return;
  try {
    const path = new URL(url);
    if (
      path.protocol === "https:" &&
      path.origin === new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).origin &&
      path.pathname.startsWith("/storage/v1/object/public/profile-media/")
    )
      return path.href;
  } catch {}
}
export function Face({ user, pic }: { user: Identity | null; pic?: string }) {
  const url = pic || media(user?.avatar_url);
  return (
    <span
      aria-hidden
      className="mb-face"
      style={
        url
          ? {
              backgroundImage: 'url("' + url + '")',
              backgroundSize: "cover",
              backgroundPosition: "center",
            }
          : undefined
      }
    />
  );
}
export function Banner({
  user,
  pic,
  edit = true,
}: {
  user: Identity | null;
  pic?: string;
  edit?: boolean;
}) {
  const background = media(user?.banner_url);
  return (
    <div
      className={"mb-banner" + (edit ? " edit" : "")}
      style={
        background
          ? {
              backgroundImage:
                'linear-gradient(90deg,#150c22df,#150c2240),url("' +
                background +
                '")',
            }
          : undefined
      }
    >
      <Face user={user} pic={pic} />
      <span>
        <strong>{nickname(user)}</strong>
        {user?.username && <small>@{user.username}</small>}
      </span>
    </div>
  );
}
export function Route({
  title,
  sub,
  icon,
  onClick,
}: {
  title: string;
  sub: string;
  icon: keyof typeof glyphs;
  onClick: () => void;
}) {
  return (
    <button className="mb-route" onClick={onClick}>
      <span>
        <I n={icon} />
      </span>
      <span>
        {title}
        <small>{sub}</small>
      </span>
      <I n="next" />
    </button>
  );
}
