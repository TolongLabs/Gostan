import { integer, real, boolean, index, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import { user } from './auth-schema'

export * from './auth-schema'

/**
 * Example feature table. Copy this shape for your own tables, then run
 * `bun run db:generate` and `bun run db:migrate`.
 */
export const notes = pgTable(
  'notes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    body: text('body').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
  },
  (table) => [index('notes_user_id_idx').on(table.userId)]
)

export type Note = typeof notes.$inferSelect

export const controllerSessions = pgTable(
  'controller_sessions',
  {
    code: text('code').primaryKey(),
    hostHash: text('host_hash').notNull(),
    phoneHash: text('phone_hash'),
    challenge: text('challenge'),
    approved: boolean('approved').notNull().default(false),
    hostRevision: integer('host_revision').notNull().default(0),
    held: boolean('held').notNull().default(false),
    reviewed: boolean('reviewed').notNull().default(false),
    armed: boolean('armed').notNull().default(false),
    seq: integer('seq').notNull().default(0),
    drive: integer('drive').notNull().default(0),
    steer: real('steer').notNull().default(0),
    updated: timestamp('updated', { withTimezone: true }).notNull().defaultNow(),
    expires: timestamp('expires', { withTimezone: true }).notNull()
  },
  (table) => [index('controller_expiry_idx').on(table.expires)]
)

// Questions the paired phone asks GostanAI. A separate table, so pairing and driving never depend on it.
export const controllerQuestions = pgTable(
  'controller_questions',
  {
    code: text('code')
      .notNull()
      .references(() => controllerSessions.code, { onDelete: 'cascade' }),
    seq: integer('seq').notNull(),
    text: text('text').notNull(),
    created: timestamp('created', { withTimezone: true }).notNull().defaultNow(),
    // 'question' for Talk, or a phone command such as 'retry'.
    kind: text('kind').notNull().default('question')
  },
  (table) => [primaryKey({ columns: [table.code, table.seq] })]
)
