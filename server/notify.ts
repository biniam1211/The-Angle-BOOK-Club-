import type { Tx } from './db.js';
import { query } from './db.js';

type Kind = 'like' | 'comment' | 'follow';

/** Creates a notification unless the actor is acting on their own content. */
export async function notify(
  recipient: string,
  actor: string,
  type: Kind,
  refs: { postId?: string; commentId?: string } = {},
  client?: Tx,
) {
  if (recipient === actor) return;
  const sql = `INSERT INTO notifications (user_id, actor_id, type, post_id, comment_id) VALUES ($1,$2,$3,$4,$5)`;
  const params = [recipient, actor, type, refs.postId ?? null, refs.commentId ?? null];
  if (client) await client.query(sql, params);
  else await query(sql, params);
}

export async function unnotify(actor: string, type: Kind, refs: { postId?: string; recipient?: string }) {
  if (type === 'follow') {
    await query(`DELETE FROM notifications WHERE actor_id = $1 AND type = 'follow' AND user_id = $2`, [
      actor,
      refs.recipient,
    ]);
  } else {
    await query(`DELETE FROM notifications WHERE actor_id = $1 AND type = $2 AND post_id = $3`, [
      actor,
      type,
      refs.postId,
    ]);
  }
}
