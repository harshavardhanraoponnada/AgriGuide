import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

// 1. Users
export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    email: text('email').notNull().unique(),
    displayName: text('display_name'),
    role: text('role').notNull().default('farmer'), // 'farmer' | 'admin'
    preferredLanguage: text('preferred_language').notNull().default('auto'), // 'en' | 'te' | 'auto'
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_users_role').on(table.role)],
);

// 2. Conversations
export const conversations = pgTable(
  'conversations',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
    sessionToken: text('session_token').notNull(),
    title: text('title').notNull().default('New Advisory Session'),
    language: text('language').notNull().default('en'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_conversations_session').on(table.sessionToken),
    index('idx_conversations_user').on(table.userId),
  ],
);

// 3. Messages
export const messages = pgTable(
  'messages',
  {
    id: serial('id').primaryKey(),
    conversationId: integer('conversation_id')
      .references(() => conversations.id, { onDelete: 'cascade' })
      .notNull(),
    role: text('role').notNull(), // 'user' | 'assistant'
    content: text('content').notNull(),
    language: text('language').notNull().default('en'),
    inputMode: text('input_mode').notNull().default('text'), // 'text' | 'voice'
    detectedDomain: text('detected_domain'),
    nlpMetadata: jsonb('nlp_metadata'),
    sources: jsonb('sources'),
    eligibilityResult: jsonb('eligibility_result'),
    insufficientEvidence: boolean('insufficient_evidence').notNull().default(false),
    latencyMs: integer('latency_ms'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_messages_conversation').on(table.conversationId),
    index('idx_messages_created_at').on(table.createdAt),
  ],
);

// 4. Documents (Knowledge Base Registry)
export const documents = pgTable(
  'documents',
  {
    id: serial('id').primaryKey(),
    title: text('title').notNull(),
    sourceOrganization: text('source_organization').notNull(),
    domain: text('domain').notNull(), // 'agriculture' | 'schemes' | 'livestock'
    language: text('language').notNull().default('en'),
    publicationDate: text('publication_date'),
    lastVerifiedDate: text('last_verified_date').notNull(),
    region: text('region').notNull().default('Andhra Pradesh / India'),
    topicOrCrop: text('topic_or_crop').notNull(),
    sourceUrl: text('source_url'),
    version: text('version').notNull().default('1.0'),
    checksum: text('checksum').notNull().unique(),
    fileName: text('file_name').notNull(),
    mimeType: text('mime_type').notNull(),
    fileSizeBytes: integer('file_size_bytes').notNull(),
    status: text('status').notNull().default('uploaded'), // 'uploaded' | 'processing' | 'indexed' | 'failed'
    chunkCount: integer('chunk_count').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_documents_domain_status').on(table.domain, table.status),
  ],
);

// 5. Document Chunks Metadata (Links Relational DB <-> Vector Store & BM25)
export const documentChunksMetadata = pgTable(
  'document_chunks_metadata',
  {
    id: serial('id').primaryKey(),
    documentId: integer('document_id')
      .references(() => documents.id, { onDelete: 'cascade' })
      .notNull(),
    chunkIndex: integer('chunk_index').notNull(),
    content: text('content').notNull(),
    tokenCount: integer('token_count').notNull(),
    vectorPointId: text('vector_point_id').notNull(),
    sectionHeading: text('section_heading'),
    metadata: jsonb('metadata').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_chunks_document').on(table.documentId),
    index('idx_chunks_vector_point').on(table.vectorPointId),
  ],
);

// 6. Government Schemes
export const schemes = pgTable(
  'schemes',
  {
    id: serial('id').primaryKey(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    shortName: text('short_name').notNull(),
    level: text('level').notNull(), // 'central' | 'state'
    state: text('state').notNull().default('All India'),
    ministryOrDept: text('ministry_or_dept').notNull(),
    summary: text('summary').notNull(),
    benefits: text('benefits').notNull(),
    applicationProcess: text('application_process').notNull(),
    requiredDocuments: jsonb('required_documents').notNull(),
    officialUrl: text('official_url').notNull(),
    ruleVersion: text('rule_version').notNull().default('1.0'),
    lastVerifiedDate: text('last_verified_date').notNull(),
    verificationStatus: text('verification_status').notNull().default('verified'), // 'verified' | 'requires_verification'
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_schemes_level_state').on(table.level, table.state)],
);

// 7. Scheme Eligibility Rules (Deterministic Rule Engine Definitions)
export const schemeEligibilityRules = pgTable(
  'scheme_eligibility_rules',
  {
    id: serial('id').primaryKey(),
    schemeId: integer('scheme_id')
      .references(() => schemes.id, { onDelete: 'cascade' })
      .notNull(),
    ruleVersion: text('rule_version').notNull(),
    requiredFields: jsonb('required_fields').notNull(),
    inclusionRules: jsonb('inclusion_rules').notNull(),
    exclusionRules: jsonb('exclusion_rules').notNull(),
    sourceReference: text('source_reference').notNull(),
    verifiedAt: text('verified_at').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_rules_scheme_active').on(table.schemeId, table.isActive)],
);

// 8. Eligibility Assessments (Audit Trail — No Sensitive PII Stored)
export const eligibilityAssessments = pgTable(
  'eligibility_assessments',
  {
    id: serial('id').primaryKey(),
    schemeId: integer('scheme_id')
      .references(() => schemes.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
    submittedProfile: jsonb('submitted_profile').notNull(),
    outcome: text('outcome').notNull(), // 'Eligible' | 'Not eligible' | 'Needs more information'
    matchedRules: jsonb('matched_rules').notNull(),
    failedRules: jsonb('failed_rules').notNull(),
    missingFields: jsonb('missing_fields').notNull(),
    explanation: text('explanation').notNull(),
    ruleVersion: text('rule_version').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_assessments_scheme').on(table.schemeId),
    index('idx_assessments_outcome').on(table.outcome),
  ],
);

// 9. Query Logs (NLP + Retrieval + Latency Analytics)
export const queryLogs = pgTable(
  'query_logs',
  {
    id: serial('id').primaryKey(),
    conversationId: integer('conversation_id').references(() => conversations.id, {
      onDelete: 'set null',
    }),
    detectedLanguage: text('detected_language').notNull(),
    detectedIntent: text('detected_intent').notNull(),
    detectedDomain: text('detected_domain').notNull(),
    confidenceScore: real('confidence_score').notNull(),
    pipelinesInvoked: jsonb('pipelines_invoked').notNull(),
    retrievalLatencyMs: integer('retrieval_latency_ms').notNull().default(0),
    llmLatencyMs: integer('llm_latency_ms').notNull().default(0),
    totalLatencyMs: integer('total_latency_ms').notNull().default(0),
    insufficientEvidence: boolean('insufficient_evidence').notNull().default(false),
    status: text('status').notNull().default('success'), // 'success' | 'error'
    errorCode: text('error_code'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_query_logs_domain').on(table.detectedDomain),
    index('idx_query_logs_created_at').on(table.createdAt),
  ],
);

// 10. User Feedback
export const feedback = pgTable(
  'feedback',
  {
    id: serial('id').primaryKey(),
    messageId: integer('message_id')
      .references(() => messages.id, { onDelete: 'cascade' })
      .notNull(),
    helpful: boolean('helpful').notNull(),
    rating: integer('rating'),
    category: text('category'),
    comment: text('comment'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_feedback_message').on(table.messageId)],
);

// 11. Ingestion Jobs
export const ingestionJobs = pgTable(
  'ingestion_jobs',
  {
    id: serial('id').primaryKey(),
    documentId: integer('document_id')
      .references(() => documents.id, { onDelete: 'cascade' })
      .notNull(),
    domain: text('domain').notNull(),
    status: text('status').notNull().default('queued'), // 'queued' | 'extracting' | 'chunking' | 'indexing' | 'completed' | 'failed'
    chunksProcessed: integer('chunks_processed').notNull().default(0),
    errorMessage: text('error_message'),
    startedAt: timestamp('started_at').defaultNow().notNull(),
    completedAt: timestamp('completed_at'),
  },
  (table) => [
    index('idx_ingestion_jobs_document').on(table.documentId),
    index('idx_ingestion_jobs_status').on(table.status),
  ],
);

// Relations
export const usersRelations = relations(users, ({ many }) => ({
  conversations: many(conversations),
  eligibilityAssessments: many(eligibilityAssessments),
}));

export const conversationsRelations = relations(conversations, ({ one, many }) => ({
  user: one(users, { fields: [conversations.userId], references: [users.id] }),
  messages: many(messages),
}));

export const messagesRelations = relations(messages, ({ one, many }) => ({
  conversation: one(conversations, {
    fields: [messages.conversationId],
    references: [conversations.id],
  }),
  feedbackEntries: many(feedback),
}));

export const documentsRelations = relations(documents, ({ many }) => ({
  chunks: many(documentChunksMetadata),
  ingestionJobs: many(ingestionJobs),
}));

export const documentChunksRelations = relations(documentChunksMetadata, ({ one }) => ({
  document: one(documents, {
    fields: [documentChunksMetadata.documentId],
    references: [documents.id],
  }),
}));

export const schemesRelations = relations(schemes, ({ many }) => ({
  rules: many(schemeEligibilityRules),
  assessments: many(eligibilityAssessments),
}));

export const schemeRulesRelations = relations(schemeEligibilityRules, ({ one }) => ({
  scheme: one(schemes, {
    fields: [schemeEligibilityRules.schemeId],
    references: [schemes.id],
  }),
}));

export const eligibilityAssessmentsRelations = relations(eligibilityAssessments, ({ one }) => ({
  scheme: one(schemes, {
    fields: [eligibilityAssessments.schemeId],
    references: [schemes.id],
  }),
  user: one(users, {
    fields: [eligibilityAssessments.userId],
    references: [users.id],
  }),
}));

export const feedbackRelations = relations(feedback, ({ one }) => ({
  message: one(messages, {
    fields: [feedback.messageId],
    references: [messages.id],
  }),
}));

export const ingestionJobsRelations = relations(ingestionJobs, ({ one }) => ({
  document: one(documents, {
    fields: [ingestionJobs.documentId],
    references: [documents.id],
  }),
}));
