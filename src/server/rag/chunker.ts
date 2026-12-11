export interface ChunkingOptions {
  chunkSizeTokens?: number;
  chunkOverlapTokens?: number;
}

export interface DocumentChunkDraft {
  chunkIndex: number;
  content: string;
  tokenCount: number;
  sectionHeading: string | null;
}

export function estimateTokenCount(text: string): number {
  const words = text
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  // Telugu words have slightly higher subword ratio; approximate conservatively
  const teluguChars = (text.match(/[\u0C00-\u0C7F]/g) ?? []).length;
  return Math.max(1, words.length + Math.ceil(teluguChars / 8));
}

function detectSectionHeading(paragraph: string): string | null {
  const firstLine = paragraph.split('\n')[0]?.trim() ?? '';
  if (!firstLine) return null;

  if (/^#{1,4}\s+/.test(firstLine)) {
    return firstLine.replace(/^#{1,4}\s+/, '').trim().slice(0, 120);
  }
  if (firstLine.length <= 90 && firstLine.endsWith(':') && !firstLine.includes('.')) {
    return firstLine.slice(0, -1).trim();
  }
  if (firstLine.length <= 70 && /^[A-Z0-9\s,&/-]+$/.test(firstLine) && /[A-Z]{3,}/.test(firstLine)) {
    return firstLine.trim();
  }
  return null;
}

function splitLongParagraph(paragraph: string, maxTokens: number, overlapTokens: number): string[] {
  const sentences = paragraph
    .split(/(?<=[.!?।])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (sentences.length <= 1) {
    // Hard word-window fallback for giant unbroken paragraphs
    const words = paragraph.split(/\s+/).filter(Boolean);
    const step = Math.max(1, maxTokens - overlapTokens);
    const slices: string[] = [];
    for (let i = 0; i < words.length; i += step) {
      const slice = words.slice(i, i + maxTokens).join(' ').trim();
      if (slice) slices.push(slice);
      if (i + maxTokens >= words.length) break;
    }
    return slices;
  }

  const results: string[] = [];
  let current: string[] = [];
  let currentTokens = 0;

  for (const sentence of sentences) {
    const sTokens = estimateTokenCount(sentence);
    if (current.length > 0 && currentTokens + sTokens > maxTokens) {
      results.push(current.join(' ').trim());

      // Retain trailing overlap sentences
      const overlap: string[] = [];
      let overlapSum = 0;
      for (let i = current.length - 1; i >= 0; i -= 1) {
        const t = estimateTokenCount(current[i]);
        if (overlapSum + t > overlapTokens && overlap.length > 0) break;
        overlap.unshift(current[i]);
        overlapSum += t;
      }
      current = [...overlap, sentence];
      currentTokens = overlapSum + sTokens;
    } else {
      current.push(sentence);
      currentTokens += sTokens;
    }
  }

  if (current.length > 0) {
    results.push(current.join(' ').trim());
  }

  return results;
}

export function chunkDocumentText(
  cleanedText: string,
  options: ChunkingOptions = {},
): DocumentChunkDraft[] {
  const chunkSizeTokens = Math.max(
    80,
    options.chunkSizeTokens ?? Number(process.env['CHUNK_SIZE_TOKENS'] ?? 320),
  );
  const chunkOverlapTokens = Math.min(
    Math.floor(chunkSizeTokens / 2),
    Math.max(0, options.chunkOverlapTokens ?? Number(process.env['CHUNK_OVERLAP_TOKENS'] ?? 60)),
  );

  const paragraphs = cleanedText
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (paragraphs.length === 0) return [];

  const drafts: DocumentChunkDraft[] = [];
  let currentHeading: string | null = null;
  let bufferParagraphs: string[] = [];
  let bufferTokens = 0;
  let bufferHeading: string | null = null;

  const flushBuffer = () => {
    const text = bufferParagraphs.join('\n\n').trim();
    if (!text) return;
    drafts.push({
      chunkIndex: drafts.length,
      content: text,
      tokenCount: estimateTokenCount(text),
      sectionHeading: bufferHeading,
    });
  };

  for (const para of paragraphs) {
    const heading = detectSectionHeading(para);
    if (heading) {
      currentHeading = heading;
    }

    const paraTokens = estimateTokenCount(para);

    // If a single paragraph exceeds max chunk size, flush buffer and split paragraph cleanly
    if (paraTokens > chunkSizeTokens) {
      if (bufferParagraphs.length > 0) {
        flushBuffer();
        bufferParagraphs = [];
        bufferTokens = 0;
      }
      const pieces = splitLongParagraph(para, chunkSizeTokens, chunkOverlapTokens);
      for (const piece of pieces) {
        drafts.push({
          chunkIndex: drafts.length,
          content: piece,
          tokenCount: estimateTokenCount(piece),
          sectionHeading: currentHeading,
        });
      }
      bufferHeading = currentHeading;
      continue;
    }

    if (bufferParagraphs.length > 0 && bufferTokens + paraTokens > chunkSizeTokens) {
      flushBuffer();

      // Overlap trailing paragraph(s) up to overlap budget
      const overlapParas: string[] = [];
      let overlapSum = 0;
      for (let i = bufferParagraphs.length - 1; i >= 0; i -= 1) {
        const t = estimateTokenCount(bufferParagraphs[i]);
        if (overlapSum + t > chunkOverlapTokens && overlapParas.length > 0) break;
        overlapParas.unshift(bufferParagraphs[i]);
        overlapSum += t;
      }

      bufferParagraphs = [...overlapParas, para];
      bufferTokens = overlapSum + paraTokens;
      bufferHeading = currentHeading;
    } else {
      if (bufferParagraphs.length === 0) {
        bufferHeading = currentHeading;
      }
      bufferParagraphs.push(para);
      bufferTokens += paraTokens;
    }
  }

  if (bufferParagraphs.length > 0) {
    flushBuffer();
  }

  return drafts;
}
