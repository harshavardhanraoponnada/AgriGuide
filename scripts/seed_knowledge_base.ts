import 'dotenv/config';
import type { RagPipelineDomain } from '../src/types/api.ts';
import { seedDomainKnowledgeBase } from '../src/server/rag/pipelines/corpusSeeder.ts';
import { createPool } from '../src/db/index.ts';

async function main() {
  const argDomain = process.argv[2] as RagPipelineDomain | undefined;
  const validDomains: RagPipelineDomain[] = ['agriculture', 'schemes', 'livestock'];
  const domain = argDomain && validDomains.includes(argDomain) ? argDomain : undefined;

  console.log(
    `[AgriGuide] Seeding curated knowledge base corpus (${domain ?? 'all 3 domains'})...`,
  );
  const startedAt = performance.now();
  const summary = await seedDomainKnowledgeBase({ domain });
  const elapsedMs = Math.round(performance.now() - startedAt);

  console.log(
    JSON.stringify(
      {
        ...summary,
        elapsed_ms: elapsedMs,
      },
      null,
      2,
    ),
  );

  await createPool().end();
  if (summary.failed > 0) {
    process.exit(1);
  }
}

main().catch(async (error) => {
  console.error('[AgriGuide] Corpus seeding failed:', error);
  try {
    await createPool().end();
  } catch {
    // ignore pool shutdown error
  }
  process.exit(1);
});
