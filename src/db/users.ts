import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import { lostReports, users } from './schema.ts';

export async function getOrCreateUser(uid: string, email: string, fullName = '') {
  try {
    const result = await db
      .insert(users)
      .values({ uid, email, fullName: fullName || email.split('@')[0] || 'Member', role: 'user' })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          ...(fullName ? { fullName } : {}),
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getLostReportsForFirebaseUid(uid: string) {
  try {
    return await db
      .select({
        id: lostReports.id,
        referenceNumber: lostReports.referenceNumber,
        district: lostReports.district,
        status: lostReports.status,
        createdAt: lostReports.createdAt,
      })
      .from(lostReports)
      .innerJoin(users, eq(lostReports.userId, users.uid))
      .where(eq(users.uid, uid));
  } catch (error) {
    console.error('Database query failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}
