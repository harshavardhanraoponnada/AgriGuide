import fs from 'node:fs/promises';
import path from 'node:path';
import type { RagPipelineDomain } from '../../../types/api.ts';
import type { EmbeddingProvider } from '../embeddings.ts';
import {
  ingestTextDocumentDirectly,
  type DocumentUploadMetadata,
} from '../ingestionService.ts';

export interface CuratedCorpusEntry {
  relativePath: string;
  fileName: string;
  metadata: DocumentUploadMetadata;
}

export const CURATED_KNOWLEDGE_CORPUS: CuratedCorpusEntry[] = [
  // --- Domain 1: Agriculture RAG ---
  {
    relativePath: 'data/knowledge_base/agriculture/angrau_paddy_package.md',
    fileName: 'angrau_paddy_package.md',
    metadata: {
      domain: 'agriculture',
      title: 'ANGRAU & ICAR Kharif and Rabi Paddy Cultivation Guide (Andhra Pradesh)',
      sourceOrganization: 'ANGRAU / ICAR',
      topicOrCrop: 'Paddy (Rice)',
      region: 'Andhra Pradesh',
      language: 'en',
      lastVerifiedDate: '2026-01-15',
      sourceUrl: 'https://angrau.ac.in',
      version: '2026.1',
    },
  },
  {
    relativePath: 'data/knowledge_base/agriculture/icar_groundnut_package.md',
    fileName: 'icar_groundnut_package.md',
    metadata: {
      domain: 'agriculture',
      title: 'ICAR-DGR & ANGRAU Groundnut Cultivation Guide (Rayalaseema)',
      sourceOrganization: 'ICAR-DGR / ANGRAU',
      topicOrCrop: 'Groundnut',
      region: 'Rayalaseema / Andhra Pradesh',
      language: 'en',
      lastVerifiedDate: '2026-01-15',
      sourceUrl: 'https://icar.org.in',
      version: '2026.1',
    },
  },
  {
    relativePath: 'data/knowledge_base/agriculture/cicr_cotton_ipm.md',
    fileName: 'cicr_cotton_ipm.md',
    metadata: {
      domain: 'agriculture',
      title: 'ICAR-CICR & ANGRAU Cotton Cultivation and Pink Bollworm IPM Guide',
      sourceOrganization: 'ICAR-CICR / ANGRAU',
      topicOrCrop: 'Cotton',
      region: 'Andhra Pradesh (Black Cotton Soils)',
      language: 'en',
      lastVerifiedDate: '2026-01-15',
      sourceUrl: 'https://cicr.org.in',
      version: '2026.1',
    },
  },
  {
    relativePath: 'data/knowledge_base/agriculture/iimr_maize_package.md',
    fileName: 'iimr_maize_package.md',
    metadata: {
      domain: 'agriculture',
      title: 'ICAR-IIMR & ANGRAU Maize Production and Fall Armyworm IPM Guide',
      sourceOrganization: 'ICAR-IIMR / ANGRAU',
      topicOrCrop: 'Maize',
      region: 'Andhra Pradesh',
      language: 'en',
      lastVerifiedDate: '2026-01-15',
      sourceUrl: 'https://iimr.icar.gov.in',
      version: '2026.1',
    },
  },

  // --- Domain 2: Government Schemes RAG ---
  {
    relativePath: 'data/knowledge_base/schemes/pm_kisan_guidelines.md',
    fileName: 'pm_kisan_guidelines.md',
    metadata: {
      domain: 'schemes',
      title: 'PM-KISAN Operational Guidelines Summary',
      sourceOrganization: 'Ministry of Agriculture & Farmers Welfare, Govt. of India',
      topicOrCrop: 'PM-KISAN',
      region: 'All India',
      language: 'en',
      lastVerifiedDate: '2026-01-15',
      sourceUrl: 'https://pmkisan.gov.in',
      version: '2026.1',
    },
  },
  {
    relativePath: 'data/knowledge_base/schemes/pmfby_guidelines.md',
    fileName: 'pmfby_guidelines.md',
    metadata: {
      domain: 'schemes',
      title: 'PMFBY Crop Insurance Operational Guidelines Summary',
      sourceOrganization: 'Ministry of Agriculture & Farmers Welfare, Govt. of India',
      topicOrCrop: 'PMFBY',
      region: 'All India',
      language: 'en',
      lastVerifiedDate: '2026-01-15',
      sourceUrl: 'https://pmfby.gov.in',
      version: '2026.1',
    },
  },
  {
    relativePath: 'data/knowledge_base/schemes/aif_guidelines.md',
    fileName: 'aif_guidelines.md',
    metadata: {
      domain: 'schemes',
      title: 'Agriculture Infrastructure Fund (AIF) Operational Overview',
      sourceOrganization: 'Department of Agriculture & Farmers Welfare, Govt. of India',
      topicOrCrop: 'AIF',
      region: 'All India',
      language: 'en',
      lastVerifiedDate: '2026-01-15',
      sourceUrl: 'https://agriinfra.dac.gov.in',
      version: '2026.1',
    },
  },
  {
    relativePath: 'data/knowledge_base/schemes/ap_farmer_schemes_overview.md',
    fileName: 'ap_farmer_schemes_overview.md',
    metadata: {
      domain: 'schemes',
      title: 'Andhra Pradesh Farmer Welfare & Dairy Support Schemes Overview',
      sourceOrganization: 'Department of Agriculture, Govt. of Andhra Pradesh / DAHD',
      topicOrCrop: 'Annadata Sukhibhava / NLM / KCC',
      region: 'Andhra Pradesh / All India',
      language: 'en',
      lastVerifiedDate: '2026-01-15',
      sourceUrl: 'https://apagrisnet.gov.in',
      version: '2026.1',
    },
  },

  // --- Domain 3: Livestock RAG ---
  {
    relativePath: 'data/knowledge_base/livestock/nddb_dairy_nutrition_ration.md',
    fileName: 'nddb_dairy_nutrition_ration.md',
    metadata: {
      domain: 'livestock',
      title: 'NDDB & ICAR-NDRI Balanced Dairy Ration and Calf Feeding Guide',
      sourceOrganization: 'NDDB / ICAR-NDRI',
      topicOrCrop: 'Dairy Cow & Buffalo Nutrition',
      region: 'India / Andhra Pradesh',
      language: 'en',
      lastVerifiedDate: '2026-01-15',
      sourceUrl: 'https://www.nddb.coop',
      version: '2026.1',
    },
  },
  {
    relativePath: 'data/knowledge_base/livestock/dahd_cattle_vaccination_deworming.md',
    fileName: 'dahd_cattle_vaccination_deworming.md',
    metadata: {
      domain: 'livestock',
      title: 'DAHD & NADCP Preventive Vaccination and Deworming Calendar',
      sourceOrganization: 'Department of Animal Husbandry & Dairying (DAHD)',
      topicOrCrop: 'Cattle & Buffalo Vaccination',
      region: 'All India',
      language: 'en',
      lastVerifiedDate: '2026-01-15',
      sourceUrl: 'https://dahd.nic.in',
      version: '2026.1',
    },
  },
  {
    relativePath: 'data/knowledge_base/livestock/icar_mastitis_summer_care.md',
    fileName: 'icar_mastitis_summer_care.md',
    metadata: {
      domain: 'livestock',
      title: 'ICAR-IVRI & NDDB Mastitis Hygiene and Summer Heat-Stress Guide',
      sourceOrganization: 'ICAR-IVRI / NDDB',
      topicOrCrop: 'Mastitis & Summer Dairy Care',
      region: 'Andhra Pradesh / India',
      language: 'en',
      lastVerifiedDate: '2026-01-15',
      sourceUrl: 'https://www.ivri.nic.in',
      version: '2026.1',
    },
  },
];

export interface CorpusSeedSummary {
  total_documents: number;
  newly_indexed: number;
  already_indexed: number;
  failed: number;
  total_chunks: number;
  per_domain: Record<RagPipelineDomain, { documents: number; chunks: number }>;
}

/**
 * Idempotently ingests all curated verified Markdown documents into their three isolated RAG domains.
 */
export async function seedDomainKnowledgeBase(options: {
  domain?: RagPipelineDomain;
  embeddingProvider?: EmbeddingProvider;
} = {}): Promise<CorpusSeedSummary> {
  const entries = options.domain
    ? CURATED_KNOWLEDGE_CORPUS.filter((entry) => entry.metadata.domain === options.domain)
    : CURATED_KNOWLEDGE_CORPUS;

  const summary: CorpusSeedSummary = {
    total_documents: entries.length,
    newly_indexed: 0,
    already_indexed: 0,
    failed: 0,
    total_chunks: 0,
    per_domain: {
      agriculture: { documents: 0, chunks: 0 },
      schemes: { documents: 0, chunks: 0 },
      livestock: { documents: 0, chunks: 0 },
    },
  };

  for (const entry of entries) {
    const absPath = path.resolve(process.cwd(), entry.relativePath);
    const content = await fs.readFile(absPath, 'utf-8');
    const result = await ingestTextDocumentDirectly({
      fileName: entry.fileName,
      content,
      metadata: entry.metadata,
      embeddingProvider: options.embeddingProvider,
    });

    if (result.status === 'failed') {
      summary.failed += 1;
    } else if (result.duplicate) {
      summary.already_indexed += 1;
    } else {
      summary.newly_indexed += 1;
    }

    if (result.status === 'indexed') {
      summary.total_chunks += result.chunks_indexed;
      summary.per_domain[entry.metadata.domain].documents += 1;
      summary.per_domain[entry.metadata.domain].chunks += result.chunks_indexed;
    }
  }

  return summary;
}
