// The distribution repository and asset names belong to the existing installers.
const releases = "https://github.com/SkyLex56930/gamemate-releases/releases/";
export const windowsUrl = releases + "latest/download/launcher_x64-setup.exe";
export const androidUrl = releases + "download/v1.0.18/GameMate_Android_1.1.0.apk";

export type PublicStats = {
  onlineUsers: number;
  downloads: number;
  latestVersion: string;
  publishedAt: string | null;
  downloadUrl: string;
  androidDownloadUrl: string;
};

export function fileUrl(url: unknown, fallback: string) {
  return typeof url === "string" &&
    url.startsWith(releases) &&
    url.toLowerCase().endsWith(fallback.slice(-4))
    ? url
    : fallback;
}
