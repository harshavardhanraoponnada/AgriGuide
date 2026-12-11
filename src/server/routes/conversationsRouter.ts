import { Router, type Response } from 'express';
import { and, asc, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import { conversations, feedback, messages } from '../../db/schema.ts';
import { optionalAuth, type AuthRequest } from '../../middleware/auth.ts';
import { parsePagination } from '../middleware/requestLogger.ts';

export const conversationsRouter = Router();

export const createConversationSchema = z.object({
  session_token: z.string().min(8).max(128),
  title: z.string().min(1).max(200).optional(),
  language: z.enum(['en', 'te', 'auto']).optional(),
});

export const feedbackPayloadSchema = z.object({
  message_id: z.number().int().positive(),
  helpful: z.boolean(),
  rating: z.number().int().min(1).max(5).optional(),
  category: z.string().max(64).optional(),
  comment: z.string().max(1000).optional(),
});

conversationsRouter.get('/conversations', optionalAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { limit, offset } = parsePagination(req.query['limit'], req.query['offset'], 20, 50);
    const sessionToken =
      typeof req.query['session_token'] === 'string' ? req.query['session_token'].trim() : '';

    if (!req.dbUser && !sessionToken) {
      res.status(400).json({ error: 'session_token query parameter or authentication is required.' });
      return;
    }

    const rows = req.dbUser
      ? await db
          .select()
          .from(conversations)
          .where(eq(conversations.userId, req.dbUser.id))
          .orderBy(desc(conversations.updatedAt))
          .limit(limit)
          .offset(offset)
      : await db
          .select()
          .from(conversations)
          .where(eq(conversations.sessionToken, sessionToken))
          .orderBy(desc(conversations.updatedAt))
          .limit(limit)
          .offset(offset);

    res.json({ conversations: rows, limit, offset });
  } catch (error) {
    console.error('Failed to list conversations:', error);
    res.status(500).json({ error: 'Unable to load conversation history.' });
  }
});

conversationsRouter.post('/conversations', optionalAuth, async (req: AuthRequest, res: Response) => {
  const parsed = createConversationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid conversation request.',
      details: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  try {
    const inserted = await db
      .insert(conversations)
      .values({
        userId: req.dbUser?.id ?? null,
        sessionToken: parsed.data.session_token,
        title: parsed.data.title ?? 'New Advisory Session',
        language: parsed.data.language ?? 'en',
      })
      .returning();

    res.status(201).json({ conversation: inserted[0] });
  } catch (error) {
    console.error('Failed to create conversation:', error);
    res.status(500).json({ error: 'Unable to create conversation session.' });
  }
});

conversationsRouter.get(
  '/conversations/:id/messages',
  optionalAuth,
  async (req: AuthRequest, res: Response) => {
    const convId = Number(req.params['id']);
    if (!Number.isInteger(convId) || convId <= 0) {
      res.status(400).json({ error: 'Invalid conversation ID.' });
      return;
    }

    const sessionToken =
      typeof req.query['session_token'] === 'string' ? req.query['session_token'].trim() : '';

    try {
      const ownerCondition = req.dbUser
        ? and(eq(conversations.id, convId), eq(conversations.userId, req.dbUser.id))
        : and(eq(conversations.id, convId), eq(conversations.sessionToken, sessionToken));

      const owned = await db.select().from(conversations).where(ownerCondition).limit(1);
      if (owned.length === 0) {
        res.status(404).json({ error: 'Conversation not found.' });
        return;
      }

      const items = await db
        .select()
        .from(messages)
        .where(eq(messages.conversationId, convId))
        .orderBy(asc(messages.createdAt));

      res.json({ conversation: owned[0], messages: items });
    } catch (error) {
      console.error('Failed to load conversation messages:', error);
      res.status(500).json({ error: 'Unable to load conversation messages.' });
    }
  },
);

conversationsRouter.post('/feedback', optionalAuth, async (req: AuthRequest, res: Response) => {
  const parsed = feedbackPayloadSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid feedback payload.',
      details: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  try {
    const existingMsg = await db
      .select({ id: messages.id })
      .from(messages)
      .where(eq(messages.id, parsed.data.message_id))
      .limit(1);

    if (existingMsg.length === 0) {
      res.status(404).json({ error: 'Referenced message not found.' });
      return;
    }

    const saved = await db
      .insert(feedback)
      .values({
        messageId: parsed.data.message_id,
        helpful: parsed.data.helpful,
        rating: parsed.data.rating ?? null,
        category: parsed.data.category ?? null,
        comment: parsed.data.comment ?? null,
      })
      .returning();

    res.status(201).json({ id: saved[0].id, status: 'recorded' });
  } catch (error) {
    console.error('Failed to persist feedback:', error);
    res.status(500).json({ error: 'Unable to record feedback right now.' });
  }
});
