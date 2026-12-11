import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import { users } from './schema.ts';

const DEFAULT_BOOTSTRAP_ADMINS = ['harshavardhanraoponnada@gmail.com'];

export function isConfiguredAdminEmail(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;

  const envAdmins = (process.env['ADMIN_EMAILS'] ?? '')
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);

  const allowlist = new Set([...DEFAULT_BOOTSTRAP_ADMINS, ...envAdmins]);
  return allowlist.has(normalized);
}

export async function getOrCreateUser(uid: string, email: string, displayName?: string | null) {
  const initialRole = isConfiguredAdminEmail(email) ? 'admin' : 'farmer';
  try {
    const existing = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (existing.length > 0) {
      const current = existing[0];
      const nextRole = isConfiguredAdminEmail(email) ? 'admin' : current.role;
      const updated = await db
        .update(users)
        .set({
          email,
          displayName: displayName ?? current.displayName,
          role: nextRole,
          updatedAt: new Date(),
        })
        .where(eq(users.uid, uid))
        .returning();
      return updated[0];
    }

    const inserted = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: displayName ?? null,
        role: initialRole,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          displayName: displayName ?? null,
          updatedAt: new Date(),
        },
      })
      .returning();

    return inserted[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Unable to synchronize user account right now.', { cause: error });
  }
}
