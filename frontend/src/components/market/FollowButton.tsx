import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { UserCheck, UserPlus } from "lucide-react";
import { api } from "../../lib/api";
import { useAction } from "../../lib/useAction";
import { primaryButton, quietButton } from "./marketUi";

export function FollowButton({ handle, name, following: initial }: { handle: string; name: string; following: boolean }) {
  const queryClient = useQueryClient();
  const [following, setFollowing] = useState(initial);
  const action = useAction();
  const toggle = () => action.run(async () => {
    setFollowing((await api.follow(handle, !following)).following);
    for (const queryKey of ["feed", "published-picks", "profile"]) { void queryClient.invalidateQueries({ queryKey: [queryKey] }); }
  }, "Couldn’t update that. Try again.");
  return <div>
    <button type="button" onClick={() => void toggle()} aria-busy={action.busy} disabled={action.busy} aria-label={`${following ? "Unfollow" : "Follow"} ${name}`} className={following ? quietButton : primaryButton}>{following ? <><UserCheck size={13} />Following</> : <><UserPlus size={13} />Follow</>}</button>
    {action.error && <p role="alert" className="mt-1 text-xs text-danger">{action.error}</p>}
  </div>;
}
