import type { AnalysisRequest, AnalysisResponse } from '../types';
import { findHeadings, findQuestions, findWikiLinks } from './markdown';

/** Responde a una consulta suelta, en el worker. */
export function analyze(request: AnalysisRequest): AnalysisResponse {
  const { token } = request;
  if (request.kind === 'headings') {
    return { token, ok: true, headings: findHeadings(request.markdown) };
  }
  return request.kind === 'links'
    ? { token, ok: true, links: request.texts.map(findWikiLinks) }
    : { token, ok: true, questions: request.texts.map(findQuestions) };
}
