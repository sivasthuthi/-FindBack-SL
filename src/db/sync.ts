import { desc, inArray } from 'drizzle-orm';
import type {
  AdminNotificationItem,
  AuditLogItem,
  ClaimRecord,
  FoundReport,
  LostReport,
  PotentialMatch,
  StoreDatabase,
  UserRecord,
} from '../../server/types.ts';
import { db } from './index.ts';
import {
  adminNotifications,
  appState,
  auditLogs,
  claims,
  foundReports,
  lostReports,
  potentialMatches,
  users,
} from './schema.ts';

function toDate(iso?: string): Date {
  if (!iso) return new Date();
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

const APP_STATE_KEY = 'findback_meta_v1';

type MetaSnapshot = Pick<
  StoreDatabase,
  | 'adminCredentialHash'
  | 'adminAccount'
  | 'adminPasswordResets'
  | 'appSettings'
  | 'documents'
  | 'ocrResults'
  | 'drafts'
  | 'handoverLocations'
  | 'handovers'
  | 'messages'
  | 'notifications'
  | 'emailLogs'
  | 'trackingEvents'
  | 'supportRequests'
  | 'suspiciousReports'
  | 'translationCallCount'
>;

function extractMeta(store: StoreDatabase): MetaSnapshot {
  return {
    adminCredentialHash: store.adminCredentialHash,
    adminAccount: store.adminAccount,
    adminPasswordResets: store.adminPasswordResets || [],
    appSettings: store.appSettings,
    documents: store.documents || [],
    ocrResults: store.ocrResults || [],
    drafts: store.drafts || [],
    handoverLocations: store.handoverLocations || [],
    handovers: store.handovers || [],
    messages: store.messages || [],
    notifications: store.notifications || [],
    emailLogs: store.emailLogs || [],
    trackingEvents: store.trackingEvents || [],
    supportRequests: store.supportRequests || [],
    suspiciousReports: store.suspiciousReports || [],
    translationCallCount: store.translationCallCount || 0,
  };
}

export function isSqlConfigured(): boolean {
  return Boolean(
    process.env['SQL_HOST'] &&
      process.env['SQL_USER'] &&
      process.env['SQL_PASSWORD'] &&
      process.env['SQL_DB_NAME'],
  );
}

/**
 * Loads the normalized FindBack SL store from Cloud SQL PostgreSQL.
 * Returns null if PostgreSQL has not been seeded yet.
 */
export async function loadStoreFromPostgres(): Promise<StoreDatabase | null> {
  try {
    const metaRows = await db.select().from(appState);
    const metaRow = metaRows.find((r) => r.key === APP_STATE_KEY);
    if (!metaRow || !metaRow.value) {
      return null;
    }

    const [
      userRows,
      lostRows,
      foundRows,
      matchRows,
      claimRows,
      adminNotifRows,
      auditRows,
    ] = await Promise.all([
      db.select().from(users),
      db.select().from(lostReports).orderBy(desc(lostReports.createdAt)),
      db.select().from(foundReports).orderBy(desc(foundReports.createdAt)),
      db.select().from(potentialMatches).orderBy(desc(potentialMatches.createdAt)),
      db.select().from(claims).orderBy(desc(claims.createdAt)),
      db.select().from(adminNotifications).orderBy(desc(adminNotifications.createdAt)),
      db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)),
    ]);

    const meta = metaRow.value as MetaSnapshot;
    const loadedUsers: UserRecord[] = userRows
      .filter((r) => r.payload && typeof r.payload === 'object')
      .map((r) => r.payload as UserRecord);

    const loadedAdminNotifications: AdminNotificationItem[] = adminNotifRows.map((n) => ({
      id: n.id,
      category: n.category as AdminNotificationItem['category'],
      title: n.title,
      message: n.message,
      relatedRef: n.relatedRef ?? undefined,
      read: n.read,
      createdAt: n.createdAt ? n.createdAt.toISOString() : new Date().toISOString(),
    }));

    const loadedAuditLogs: AuditLogItem[] = auditRows.map((a) => ({
      id: a.id,
      actorId: a.actorId,
      actorRole: a.actorRole as AuditLogItem['actorRole'],
      action: a.action,
      targetRef: a.targetRef ?? undefined,
      detail: a.detail,
      createdAt: a.createdAt ? a.createdAt.toISOString() : new Date().toISOString(),
    }));

    return {
      users: loadedUsers,
      adminCredentialHash: meta.adminCredentialHash,
      adminAccount: meta.adminAccount,
      adminPasswordResets: meta.adminPasswordResets || [],
      adminNotifications: loadedAdminNotifications,
      appSettings: meta.appSettings,
      lostReports: lostRows.map((r) => r.payload as LostReport),
      foundReports: foundRows.map((r) => r.payload as FoundReport),
      documents: meta.documents || [],
      ocrResults: meta.ocrResults || [],
      drafts: meta.drafts || [],
      matches: matchRows.map((r) => r.payload as PotentialMatch),
      claims: claimRows.map((r) => r.payload as ClaimRecord),
      handoverLocations: meta.handoverLocations || [],
      handovers: meta.handovers || [],
      messages: meta.messages || [],
      notifications: meta.notifications || [],
      emailLogs: meta.emailLogs || [],
      trackingEvents: meta.trackingEvents || [],
      supportRequests: meta.supportRequests || [],
      suspiciousReports: meta.suspiciousReports || [],
      auditLogs: loadedAuditLogs,
      translationCallCount: meta.translationCallCount || 0,
    };
  } catch (error) {
    console.error('Failed to load FindBack SL store from PostgreSQL:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

/**
 * Persists the current StoreDatabase into normalized Cloud SQL PostgreSQL tables.
 * Uses a single transaction so deletes, archives, and updates stay consistent.
 */
export async function persistStoreToPostgres(store: StoreDatabase): Promise<void> {
  try {
    await db.transaction(async (tx) => {
      // 1. Metadata & auxiliary collections
      await tx
        .insert(appState)
        .values({
          key: APP_STATE_KEY,
          value: extractMeta(store),
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: appState.key,
          set: {
            value: extractMeta(store),
            updatedAt: new Date(),
          },
        });

      // 2. Users (preserve rows created solely by Firebase Auth with null payload)
      const existingUsers = await tx.select({ uid: users.uid, payload: users.payload }).from(users);
      const currentUserIds = new Set(store.users.map((u) => u.id));
      const staleAppUserUids = existingUsers
        .filter((u) => u.payload !== null && !currentUserIds.has(u.uid))
        .map((u) => u.uid);
      if (staleAppUserUids.length > 0) {
        await tx.delete(users).where(inArray(users.uid, staleAppUserUids));
      }
      for (const u of store.users) {
        await tx
          .insert(users)
          .values({
            uid: u.id,
            email: u.email,
            fullName: u.fullName,
            role: u.role,
            createdAt: toDate(u.createdAt),
            payload: u,
          })
          .onConflictDoUpdate({
            target: users.uid,
            set: {
              email: u.email,
              fullName: u.fullName,
              role: u.role,
              payload: u,
            },
          });
      }

      // 3. Lost Reports
      const existingLost = await tx.select({ id: lostReports.id }).from(lostReports);
      const currentLostIds = new Set(store.lostReports.map((r) => r.id));
      const staleLostIds = existingLost.filter((r) => !currentLostIds.has(r.id)).map((r) => r.id);
      if (staleLostIds.length > 0) {
        await tx.delete(lostReports).where(inArray(lostReports.id, staleLostIds));
      }
      for (const r of store.lostReports) {
        await tx
          .insert(lostReports)
          .values({
            id: r.id,
            referenceNumber: r.referenceNumber,
            userId: r.userId,
            fullName: r.fullName,
            nicNumber: r.nicNumber,
            district: r.district,
            status: r.status,
            archived: Boolean(r.archived || r.status === 'Archived'),
            createdAt: toDate(r.createdAt),
            updatedAt: toDate(r.updatedAt),
            payload: r,
          })
          .onConflictDoUpdate({
            target: lostReports.id,
            set: {
              referenceNumber: r.referenceNumber,
              userId: r.userId,
              fullName: r.fullName,
              nicNumber: r.nicNumber,
              district: r.district,
              status: r.status,
              archived: Boolean(r.archived || r.status === 'Archived'),
              updatedAt: toDate(r.updatedAt),
              payload: r,
            },
          });
      }

      // 4. Found Reports
      const existingFound = await tx.select({ id: foundReports.id }).from(foundReports);
      const currentFoundIds = new Set(store.foundReports.map((r) => r.id));
      const staleFoundIds = existingFound.filter((r) => !currentFoundIds.has(r.id)).map((r) => r.id);
      if (staleFoundIds.length > 0) {
        await tx.delete(foundReports).where(inArray(foundReports.id, staleFoundIds));
      }
      for (const r of store.foundReports) {
        await tx
          .insert(foundReports)
          .values({
            id: r.id,
            referenceNumber: r.referenceNumber,
            userId: r.userId,
            district: r.district,
            status: r.status,
            ocrStatus: r.ocrStatus,
            archived: Boolean(r.archived || r.status === 'Archived'),
            createdAt: toDate(r.createdAt),
            updatedAt: toDate(r.updatedAt),
            payload: r,
          })
          .onConflictDoUpdate({
            target: foundReports.id,
            set: {
              referenceNumber: r.referenceNumber,
              userId: r.userId,
              district: r.district,
              status: r.status,
              ocrStatus: r.ocrStatus,
              archived: Boolean(r.archived || r.status === 'Archived'),
              updatedAt: toDate(r.updatedAt),
              payload: r,
            },
          });
      }

      // 5. Potential Matches
      const existingMatches = await tx.select({ id: potentialMatches.id }).from(potentialMatches);
      const currentMatchIds = new Set(store.matches.map((m) => m.id));
      const staleMatchIds = existingMatches.filter((m) => !currentMatchIds.has(m.id)).map((m) => m.id);
      if (staleMatchIds.length > 0) {
        await tx.delete(potentialMatches).where(inArray(potentialMatches.id, staleMatchIds));
      }
      for (const m of store.matches) {
        await tx
          .insert(potentialMatches)
          .values({
            id: m.id,
            referenceNumber: m.referenceNumber,
            lostReportId: m.lostReportId,
            foundReportId: m.foundReportId,
            confidence: m.confidence,
            status: m.status,
            createdAt: toDate(m.createdAt),
            updatedAt: toDate(m.updatedAt),
            payload: m,
          })
          .onConflictDoUpdate({
            target: potentialMatches.id,
            set: {
              referenceNumber: m.referenceNumber,
              lostReportId: m.lostReportId,
              foundReportId: m.foundReportId,
              confidence: m.confidence,
              status: m.status,
              updatedAt: toDate(m.updatedAt),
              payload: m,
            },
          });
      }

      // 6. Recovery Claims
      const existingClaims = await tx.select({ id: claims.id }).from(claims);
      const currentClaimIds = new Set(store.claims.map((c) => c.id));
      const staleClaimIds = existingClaims.filter((c) => !currentClaimIds.has(c.id)).map((c) => c.id);
      if (staleClaimIds.length > 0) {
        await tx.delete(claims).where(inArray(claims.id, staleClaimIds));
      }
      for (const c of store.claims) {
        await tx
          .insert(claims)
          .values({
            id: c.id,
            referenceNumber: c.referenceNumber,
            lostReportId: c.lostReportId || '',
            foundReportId: c.foundReportId ?? null,
            ownerUserId: c.ownerUserId,
            status: c.status,
            archived: Boolean(c.archived),
            createdAt: toDate(c.createdAt),
            updatedAt: toDate(c.updatedAt),
            payload: c,
          })
          .onConflictDoUpdate({
            target: claims.id,
            set: {
              referenceNumber: c.referenceNumber,
              lostReportId: c.lostReportId || '',
              foundReportId: c.foundReportId ?? null,
              ownerUserId: c.ownerUserId,
              status: c.status,
              archived: Boolean(c.archived),
              updatedAt: toDate(c.updatedAt),
              payload: c,
            },
          });
      }

      // 7. Admin Notifications
      const notifs = store.adminNotifications || [];
      const existingNotifs = await tx.select({ id: adminNotifications.id }).from(adminNotifications);
      const currentNotifIds = new Set(notifs.map((n) => n.id));
      const staleNotifIds = existingNotifs.filter((n) => !currentNotifIds.has(n.id)).map((n) => n.id);
      if (staleNotifIds.length > 0) {
        await tx.delete(adminNotifications).where(inArray(adminNotifications.id, staleNotifIds));
      }
      for (const n of notifs) {
        await tx
          .insert(adminNotifications)
          .values({
            id: n.id,
            category: n.category,
            title: n.title,
            message: n.message,
            relatedRef: n.relatedRef ?? null,
            read: Boolean(n.read),
            createdAt: toDate(n.createdAt),
          })
          .onConflictDoUpdate({
            target: adminNotifications.id,
            set: {
              read: Boolean(n.read),
              title: n.title,
              message: n.message,
            },
          });
      }

      // 8. Audit Logs (append-only in PostgreSQL — never delete existing audit logs!)
      for (const a of store.auditLogs) {
        await tx
          .insert(auditLogs)
          .values({
            id: a.id,
            actorId: a.actorId,
            actorRole: a.actorRole,
            action: a.action,
            targetRef: a.targetRef ?? null,
            detail: a.detail,
            createdAt: toDate(a.createdAt),
          })
          .onConflictDoNothing({ target: auditLogs.id });
      }
    });
  } catch (error) {
    console.error('Failed to persist FindBack SL store to PostgreSQL:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}
