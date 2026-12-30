import { relations } from 'drizzle-orm';
import { boolean, jsonb, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  fullName: text('full_name').notNull().default(''),
  role: text('role').notNull().default('user'),
  createdAt: timestamp('created_at').defaultNow(),
  payload: jsonb('payload'),
});

export const lostReports = pgTable('lost_reports', {
  id: text('id').primaryKey(),
  referenceNumber: text('reference_number').notNull().unique(),
  userId: text('user_id').notNull(),
  fullName: text('full_name').notNull(),
  nicNumber: text('nic_number').notNull(),
  district: text('district').notNull(),
  status: text('status').notNull(),
  archived: boolean('archived').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
  payload: jsonb('payload').notNull(),
});

export const foundReports = pgTable('found_reports', {
  id: text('id').primaryKey(),
  referenceNumber: text('reference_number').notNull().unique(),
  userId: text('user_id').notNull(),
  district: text('district').notNull(),
  status: text('status').notNull(),
  ocrStatus: text('ocr_status').notNull().default('OCR Pending'),
  archived: boolean('archived').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
  payload: jsonb('payload').notNull(),
});

export const potentialMatches = pgTable('potential_matches', {
  id: text('id').primaryKey(),
  referenceNumber: text('reference_number').notNull().unique(),
  lostReportId: text('lost_report_id').notNull(),
  foundReportId: text('found_report_id').notNull(),
  confidence: text('confidence').notNull(),
  status: text('status').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
  payload: jsonb('payload').notNull(),
});

export const claims = pgTable('claims', {
  id: text('id').primaryKey(),
  referenceNumber: text('reference_number').notNull().unique(),
  lostReportId: text('lost_report_id').notNull().default(''),
  foundReportId: text('found_report_id'),
  ownerUserId: text('owner_user_id').notNull(),
  status: text('status').notNull(),
  archived: boolean('archived').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
  payload: jsonb('payload').notNull(),
});

export const adminNotifications = pgTable('admin_notifications', {
  id: text('id').primaryKey(),
  category: text('category').notNull(),
  title: text('title').notNull(),
  message: text('message').notNull(),
  relatedRef: text('related_ref'),
  read: boolean('read').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow(),
});

export const auditLogs = pgTable('audit_logs', {
  id: text('id').primaryKey(),
  actorId: text('actor_id').notNull(),
  actorRole: text('actor_role').notNull(),
  action: text('action').notNull(),
  targetRef: text('target_ref'),
  detail: text('detail').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const appState = pgTable('app_state', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const usersRelations = relations(users, ({ many }) => ({
  lostReports: many(lostReports),
  foundReports: many(foundReports),
  claims: many(claims),
}));

export const lostReportsRelations = relations(lostReports, ({ one }) => ({
  owner: one(users, {
    fields: [lostReports.userId],
    references: [users.uid],
  }),
}));

export const foundReportsRelations = relations(foundReports, ({ one }) => ({
  finder: one(users, {
    fields: [foundReports.userId],
    references: [users.uid],
  }),
}));

export const claimsRelations = relations(claims, ({ one }) => ({
  owner: one(users, {
    fields: [claims.ownerUserId],
    references: [users.uid],
  }),
}));
