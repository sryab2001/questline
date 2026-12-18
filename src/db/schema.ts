import { index, integer, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';

// Every synced table shares these columns. Ids are client-generated UUIDv7s so
// rows can be created offline and pushed to the server later.
const syncColumns = {
  id: text('id').primaryKey(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
  deletedAt: integer('deleted_at', { mode: 'timestamp_ms' }),
  /** True until the row has been pushed to the server. */
  dirty: integer('dirty', { mode: 'boolean' }).notNull().default(true),
};

export const settings = sqliteTable('settings', {
  ...syncColumns,
  playerName: text('player_name').notNull().default(''),
  timeZone: text('time_zone').notNull(),
  /** A day runs from this hour to the same hour the next day (e.g. 4 = checks at 2am count for yesterday). */
  resetHour: integer('reset_hour').notNull().default(0),
  serverUrl: text('server_url'),
  lastPullAt: integer('last_pull_at', { mode: 'timestamp_ms' }),
  /** Opted in to the AI weekly summary. */
  aiReport: integer('ai_report', { mode: 'boolean' }).notNull().default(false),
  /** The AI summary may read journal text (otherwise numbers and names only). */
  aiReadsWriting: integer('ai_reads_writing', { mode: 'boolean' }).notNull().default(false),
  /** Evening "anything else you did today?" nudge for Log pages, "HH:MM"; '' = off. */
  logNudgeAt: text('log_nudge_at').notNull().default(''),
});

/** A page on the home screen: "Habits", "Meds", … */
export const lists = sqliteTable('lists', {
  ...syncColumns,
  name: text('name').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  /** 'items': things to track. 'log': a done list, things you did, one entry at a time. */
  kind: text('kind', { enum: ['items', 'log'] })
    .notNull()
    .default('items'),
});

/** Categories for log entries ("Home", "Family"), with a colour. Shared by all Log pages. */
export const tags = sqliteTable('tags', {
  ...syncColumns,
  name: text('name').notNull(),
  color: text('color').notNull().default('blue'),
  sortOrder: integer('sort_order').notNull().default(0),
});

/** One thing done, on a Log page: "Cooked lunch", "Walk 3.2 km", "Paid EB bill ₹1,240". */
export const entries = sqliteTable(
  'entries',
  {
    ...syncColumns,
    listId: text('list_id').notNull(),
    /** When it was done (epoch ms). */
    at: integer('at').notNull(),
    /** The day it counts for (reset hour applied). */
    day: text('day').notNull(),
    text: text('text').notNull(),
    /** '' = no tag. */
    tagId: text('tag_id').notNull().default(''),
    /** Optional amount with its unit: 3.2 km, 1240 ₹. */
    amount: real('amount'),
    unit: text('unit').notNull().default(''),
    note: text('note').notNull().default(''),
  },
  (t) => [index('entries_day_idx').on(t.day), index('entries_list_idx').on(t.listId)],
);

/** Something to track: a habit, a med, a screen-time limit, a "time since", or a set of topics to learn. */
export const items = sqliteTable(
  'items',
  {
    ...syncColumns,
    listId: text('list_id').notNull(),
    name: text('name').notNull(),
    /** Dose or any short note shown under the name ("1 drop, left eye"). */
    note: text('note').notNull().default(''),
    /**
     * 'count': tap to check, `target` times a period.
     * 'limit': kept by staying at or under `target` minutes of screen time a day.
     * 'since': each check is one occurrence (a haircut); shows the time since the last one.
     * 'topics': a subject with topics to learn (see `topics`); each topic learned is a check.
     */
    kind: text('kind', { enum: ['count', 'limit', 'since', 'topics'] })
      .notNull()
      .default('count'),
    /**
     * count: checks per period. limit: minutes. since: remind after this many days (0 = never).
     * topics: review a learned topic after this many days (0 = no reviews).
     */
    target: integer('target').notNull().default(1),
    /** For 'since' items: 'do' something regularly, or 'avoid' it (the run without it is the record). */
    aim: text('aim', { enum: ['do', 'avoid'] })
      .notNull()
      .default('do'),
    /** Colour key (see theme ITEM_COLORS). */
    color: text('color').notNull().default('blue'),
    /** Icon name; '' = the kind's default. */
    icon: text('icon').notNull().default(''),
    /** Count items (meds): units left; null = stock not tracked. Each check uses `perCheck`. */
    stock: real('stock'),
    perCheck: real('per_check').notNull().default(1),
    /** Remind to refill when about this many days are left. */
    lowDays: integer('low_days').notNull().default(5),
    period: text('period', { enum: ['day', 'week'] })
      .notNull()
      .default('day'),
    /** "daily" or weekdays like "1,3,5" (0 = Sunday); daily-period items only. */
    days: text('days').notNull().default('daily'),
    /** Reminder rules as JSON (see engine/tracker Reminders). */
    remindersJson: text('reminders_json').notNull().default('{}'),
    /** First day it counts. */
    startDay: text('start_day').notNull(),
    archived: integer('archived', { mode: 'boolean' }).notNull().default(false),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [index('items_list_idx').on(t.listId)],
);

/** One tap of the check (or one day's screen-time reading for a limit item). */
export const checks = sqliteTable(
  'checks',
  {
    ...syncColumns,
    itemId: text('item_id').notNull(),
    /** When it was checked (epoch ms). */
    at: integer('at').notNull(),
    /** The day it counts for (reset hour applied). */
    day: text('day').notNull(),
    /** 1 per check; minutes for a screen-time reading. */
    amount: integer('amount').notNull().default(1),
  },
  (t) => [index('checks_item_day_idx').on(t.itemId, t.day)],
);

/** A topic inside a 'topics' item: one thing to learn, grouped into sections. */
export const topics = sqliteTable(
  'topics',
  {
    ...syncColumns,
    itemId: text('item_id').notNull(),
    section: text('section').notNull().default(''),
    title: text('title').notNull(),
    /** Study material (http/https only). */
    link: text('link').notNull().default(''),
    note: text('note').notNull().default(''),
    /** When it was marked learned (epoch ms); null = not yet. */
    doneAt: integer('done_at'),
    /** When it was last reviewed (epoch ms). */
    reviewedAt: integer('reviewed_at'),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [index('topics_item_idx').on(t.itemId)],
);

/** Journal: one optional entry per day, with mood and energy ratings (1–5, 0 = not rated). */
export const journal = sqliteTable(
  'journal',
  {
    ...syncColumns,
    day: text('day').notNull(),
    mood: integer('mood').notNull().default(0),
    energy: integer('energy').notNull().default(0),
    text: text('text').notNull().default(''),
  },
  (t) => [index('journal_day_idx').on(t.day)],
);
