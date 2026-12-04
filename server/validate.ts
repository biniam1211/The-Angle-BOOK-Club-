import { z } from 'zod';

export const uuid = z.string().uuid('Invalid identifier');
export const idParam = z.object({ id: uuid });

export const limitQ = z.coerce.number().int().min(1).max(50).default(20);

export function encodeCursor(createdAt: Date | string, id: string) {
  const iso = createdAt instanceof Date ? createdAt.toISOString() : createdAt;
  return Buffer.from(`${iso}|${id}`).toString('base64url');
}

export function decodeCursor(cursor: string | undefined): { createdAt: string; id: string } | null {
  if (!cursor) return null;
  try {
    const [createdAt, id] = Buffer.from(cursor, 'base64url').toString('utf8').split('|');
    if (!createdAt || !id || Number.isNaN(Date.parse(createdAt)) || !uuid.safeParse(id).success) return null;
    return { createdAt, id };
  } catch {
    return null;
  }
}
