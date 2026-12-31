import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";
import type { Platform, SocialLink } from "../../lib/marketTypes";
import { useAction } from "../../lib/useAction";
import { ActionStatus, Card, primaryButton } from "../market/marketUi";
import { QueryError } from "../QueryError";
import { inputClass } from "../stats/StatsUi";
import { PlatformIcon } from "./PlatformIcon";

export const PLATFORM_LABELS: Record<Platform, string> = { instagram: "Instagram", x: "X", discord: "Discord", tiktok: "TikTok", youtube: "YouTube", twitch: "Twitch", facebook: "Facebook", threads: "Threads", website: "Website" };
const PLATFORMS: Array<Platform> = ["instagram", "x", "discord", "tiktok", "youtube", "twitch", "facebook", "threads", "website"];
const EXAMPLES: Record<Platform, string> = { instagram: "https://instagram.com/you", x: "https://x.com/you", discord: "https://discord.gg/invite", tiktok: "https://tiktok.com/@you", youtube: "https://youtube.com/@you", twitch: "https://twitch.tv/you", facebook: "https://facebook.com/you", threads: "https://threads.net/@you", website: "https://yoursite.com" };

export function SocialLinksEditor() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["social-links"], queryFn: api.socialLinks });
  const [draft, setDraft] = useState<Partial<Record<Platform, SocialLink>>>({});
  const action = useAction();
  const linkFor = (platform: Platform): SocialLink => draft[platform] ?? query.data?.links.find((link) => link.platform === platform) ?? { platform, url: "", username: "", isPublic: true };
  const edit = (platform: Platform, changes: Partial<SocialLink>) => setDraft({ ...draft, [platform]: { ...linkFor(platform), ...changes } });
  const save = () => action.run(async () => {
    const links = PLATFORMS.flatMap((platform) => {
      const link = linkFor(platform);
      const url = link.url.trim();
      const username = link.username.trim();
      return url || username ? [{ ...link, url, username }] : [];
    });
    queryClient.setQueryData(["social-links"], await api.saveSocialLinks(links));
    setDraft({});
    void queryClient.invalidateQueries({ queryKey: ["profile"] });
    return "Social links saved.";
  });
  return <Card title="Social links" hint="Shown on your public profile. SharpStats doesn’t check who owns these accounts, and profiles say so.">
    {query.isError ? <QueryError message="Couldn’t load your social links." onRetry={() => void query.refetch()} /> : <div className="space-y-3">{PLATFORMS.map((platform) => {
      const link = linkFor(platform);
      return <div key={platform} className="flex flex-wrap items-center gap-2 text-xs">
        <span className="flex w-24 items-center gap-2 text-secondary"><PlatformIcon platform={platform} />{PLATFORM_LABELS[platform]}</span>
        <input aria-label={`${PLATFORM_LABELS[platform]} link`} type="url" value={link.url} onChange={(event) => edit(platform, { url: event.target.value })} placeholder={EXAMPLES[platform]} maxLength={300} disabled={query.isPending} className={`${inputClass} min-w-40 flex-1`} />
        {platform === "discord" && <input aria-label="Discord username" value={link.username} onChange={(event) => edit(platform, { username: event.target.value })} placeholder="or username" maxLength={40} className={`${inputClass} w-32`} />}
        <label className="flex min-h-8 items-center gap-1.5 text-muted"><input type="checkbox" checked={link.isPublic} onChange={(event) => edit(platform, { isPublic: event.target.checked })} aria-label={`Show ${PLATFORM_LABELS[platform]} publicly`} className="h-4 w-4 accent-checked" />Public</label>
      </div>;
    })}</div>}
    <button type="button" onClick={() => void save()} aria-busy={action.busy} aria-disabled={action.busy || !query.data} className={`${primaryButton} mt-4`}>{action.busy ? "Saving…" : "Save links"}</button>
    <ActionStatus action={action} />
  </Card>;
}
