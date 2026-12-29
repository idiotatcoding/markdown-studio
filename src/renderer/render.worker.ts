import type { AnalysisRequest, AnalysisResponse, RenderRequest, RenderResponse } from '../types';
import { findHeadings, findWikiLinks, renderMarkdown } from './markdown';

function respond(request: RenderRequest | AnalysisRequest): RenderResponse | AnalysisResponse {
  const { token } = request;
  try {
    if (!('kind' in request)) {
      return { token, ok: true, blocks: renderMarkdown(request.markdown, request.labels) };
    }
    return request.kind === 'headings'
      ? { token, ok: true, headings: findHeadings(request.markdown) }
      : { token, ok: true, links: request.texts.map(findWikiLinks) };
  } catch {
    return { token, ok: false };
  }
}

addEventListener('message', ({ data }: MessageEvent<RenderRequest | AnalysisRequest>) => {
  postMessage(respond(data));
});
