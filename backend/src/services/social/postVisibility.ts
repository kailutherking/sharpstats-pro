type Viewer = "$1" | "incoming.user_id";
type PostReference = "e.ref" | "incoming.link" | "n.link";

/** Callers use the aliases p for posts and pr for user profiles. */
export function postVisibleTo(viewer: Viewer): string {
  return `(p.removed_at IS NULL AND (p.user_id = ${viewer} OR (pr.is_public AND (
    p.visibility = 'public' OR (p.visibility = 'followers' AND EXISTS (
      SELECT 1 FROM follows f WHERE f.follower_id = ${viewer} AND f.following_id = p.user_id
    ))
  ))))`;
}

export function linkedPostVisibleTo(viewer: Viewer, reference: PostReference, author?: "e.actor_user_id"): string {
  return `EXISTS (
    SELECT 1 FROM posts p JOIN user_profiles pr ON pr.user_id = p.user_id
    WHERE p.id = (${reference}->>'postId')::bigint ${author ? `AND p.user_id = ${author}` : ""}
      AND ${postVisibleTo(viewer)}
  )`;
}
