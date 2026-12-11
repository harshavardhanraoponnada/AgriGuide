import { Router, type Request, type Response } from 'express';
import { and, asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import { schemeEligibilityRules, schemes } from '../../db/schema.ts';
import { ensureSchemesSeeded } from '../../db/seedSchemes.ts';
import { optionalAuth, type AuthRequest } from '../../middleware/auth.ts';
import { checkSchemeEligibilityInDb } from '../eligibility/eligibilityService.ts';
import { parsePagination } from '../middleware/requestLogger.ts';

export const schemesRouter = Router();

export const checkEligibilityRequestSchema = z
  .object({
    scheme_slug: z.string().trim().min(2).max(128).optional(),
    scheme_id: z.number().int().positive().optional(),
    profile: z.record(z.string(), z.unknown()).default({}),
  })
  .refine((data) => Boolean(data.scheme_slug || data.scheme_id), {
    message: 'Either scheme_slug or scheme_id is required.',
  });

schemesRouter.get('/', async (req: Request, res: Response) => {
  try {
    await ensureSchemesSeeded();
    const { limit, offset } = parsePagination(req.query['limit'], req.query['offset'], 20, 50);
    const level = typeof req.query['level'] === 'string' ? req.query['level'].trim() : '';
    const search = typeof req.query['search'] === 'string' ? req.query['search'].trim().toLowerCase() : '';

    const allSchemes = await db.select().from(schemes).orderBy(asc(schemes.id));
    const activeRules = await db
      .select()
      .from(schemeEligibilityRules)
      .where(eq(schemeEligibilityRules.isActive, true));

    const ruleBySchemeId = new Map(activeRules.map((rule) => [rule.schemeId, rule]));

    const filtered = allSchemes.filter((item) => {
      const matchesLevel = !level || level === 'All' || item.level.toLowerCase() === level.toLowerCase();
      const matchesSearch =
        !search ||
        item.name.toLowerCase().includes(search) ||
        item.shortName.toLowerCase().includes(search) ||
        item.summary.toLowerCase().includes(search) ||
        item.ministryOrDept.toLowerCase().includes(search);
      return matchesLevel && matchesSearch;
    });

    const page = filtered.slice(offset, offset + limit).map((item) => {
      const rule = ruleBySchemeId.get(item.id);
      return {
        id: item.id,
        slug: item.slug,
        name: item.name,
        shortName: item.shortName,
        level: item.level,
        state: item.state,
        ministryOrDept: item.ministryOrDept,
        summary: item.summary,
        benefits: item.benefits,
        applicationProcess: item.applicationProcess,
        requiredDocuments: item.requiredDocuments,
        requiredEligibilityFields: rule?.requiredFields ?? [],
        officialUrl: item.officialUrl,
        ruleVersion: item.ruleVersion,
        lastVerifiedDate: item.lastVerifiedDate,
        verificationStatus: item.verificationStatus,
      };
    });

    res.json({
      total: filtered.length,
      limit,
      offset,
      schemes: page,
    });
  } catch (error) {
    console.error('Error fetching schemes:', error);
    res.status(500).json({ error: 'Unable to fetch government schemes right now.' });
  }
});

schemesRouter.post('/check-eligibility', optionalAuth, async (req: AuthRequest, res: Response) => {
  const parsed = checkEligibilityRequestSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid scheme eligibility request.',
      details: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  try {
    const result = await checkSchemeEligibilityInDb({
      schemeSlug: parsed.data.scheme_slug,
      schemeId: parsed.data.scheme_id,
      profile: parsed.data.profile,
      userId: req.dbUser?.id ?? null,
    });

    if (!result) {
      res.status(404).json({ error: 'Government scheme not found.' });
      return;
    }

    res.json(result);
  } catch (error) {
    console.error('Error evaluating scheme eligibility:', error);
    res.status(500).json({ error: 'Unable to evaluate scheme eligibility right now.' });
  }
});

schemesRouter.get('/:schemeId', async (req: Request, res: Response) => {
  try {
    await ensureSchemesSeeded();
    const rawId = String(req.params['schemeId'] ?? '').trim();
    if (!rawId) {
      res.status(400).json({ error: 'Scheme identifier is required.' });
      return;
    }

    const numericId = /^\d+$/.test(rawId) ? Number(rawId) : null;
    const rows = numericId
      ? await db.select().from(schemes).where(eq(schemes.id, numericId)).limit(1)
      : await db.select().from(schemes).where(eq(schemes.slug, rawId)).limit(1);

    if (rows.length === 0) {
      res.status(404).json({ error: 'Government scheme not found.' });
      return;
    }

    const item = rows[0];
    const rules = await db
      .select()
      .from(schemeEligibilityRules)
      .where(and(eq(schemeEligibilityRules.schemeId, item.id), eq(schemeEligibilityRules.isActive, true)))
      .limit(1);

    const activeRule = rules[0];

    res.json({
      scheme: {
        id: item.id,
        slug: item.slug,
        name: item.name,
        shortName: item.shortName,
        level: item.level,
        state: item.state,
        ministryOrDept: item.ministryOrDept,
        summary: item.summary,
        benefits: item.benefits,
        applicationProcess: item.applicationProcess,
        requiredDocuments: item.requiredDocuments,
        requiredEligibilityFields: activeRule?.requiredFields ?? [],
        officialUrl: item.officialUrl,
        ruleVersion: item.ruleVersion,
        lastVerifiedDate: item.lastVerifiedDate,
        verificationStatus: item.verificationStatus,
      },
    });
  } catch (error) {
    console.error('Error fetching scheme detail:', error);
    res.status(500).json({ error: 'Unable to load government scheme details.' });
  }
});
