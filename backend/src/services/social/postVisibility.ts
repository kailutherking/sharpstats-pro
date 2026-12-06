/** A post and its derived activity have the same audience. Callers use posts p and user_profiles pr. */
export function postVisibleTo(viewer: "$1" | "incoming.user_id"): string {
  return `(p.user_id = ${viewer} OR (pr.is_public AND (
    p.visibility = 'public' OR (p.visibility = 'followers' AND EXISTS (
      SELECT 1 FROM follows f WHERE f.follower_id = ${viewer} AND f.following_id = p.user_id
    ))
  )))`;
}
