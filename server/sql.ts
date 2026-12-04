// Reusable SQL fragments that build API-shaped JSON directly in Postgres.

export const userJson = (a: string) => `json_build_object(
  'id', ${a}.id, 'username', ${a}.username, 'name', ${a}.name,
  'avatarUrl', CASE WHEN ${a}.avatar_version IS NULL THEN NULL
    ELSE '/api/avatars/' || ${a}.id || '?v=' || ${a}.avatar_version END)`;

export const bookJson = (a: string) => `json_build_object(
  'id', ${a}.id, 'title', ${a}.title, 'author', ${a}.author, 'coverUrl', ${a}.cover_url,
  'description', ${a}.description, 'publishedYear', ${a}.published_year,
  'pageCount', ${a}.page_count, 'categories', ${a}.categories)`;

/**
 * Selects posts as API JSON. `$1` must be the viewer id (uuid or null).
 * Append WHERE/ORDER/LIMIT via `where` and `tail`.
 */
export const postSelect = (where: string, tail: string) => `
  SELECT json_build_object(
    'id', p.id, 'kind', p.kind, 'text', p.text, 'rating', p.rating,
    'createdAt', p.created_at, 'updatedAt', p.updated_at,
    'author', ${userJson('u')},
    'book', CASE WHEN b.id IS NULL THEN NULL ELSE ${bookJson('b')} END,
    'likeCount', (SELECT count(*) FROM likes l WHERE l.post_id = p.id),
    'commentCount', (SELECT count(*) FROM comments c WHERE c.post_id = p.id),
    'liked', EXISTS (SELECT 1 FROM likes l WHERE l.post_id = p.id AND l.user_id = $1::uuid)
  ) AS post, p.created_at, p.id
  FROM posts p
  JOIN users u ON u.id = p.user_id
  LEFT JOIN books b ON b.id = p.book_id
  ${where}
  ${tail}`;
