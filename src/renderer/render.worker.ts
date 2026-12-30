import type { AnalysisRequest, AnalysisResponse, RenderRequest, RenderResponse } from '../types';
import { analyze } from './analyze';
import { renderMarkdown } from './markdown';

function respond(request: RenderRequest | AnalysisRequest): RenderResponse | AnalysisResponse {
  const { token } = request;
  try {
    return 'kind' in request
      ? analyze(request)
      : { token, ok: true, blocks: renderMarkdown(request.markdown, request.labels) };
  } catch {
    return { token, ok: false };
  }
}

addEventListener('message', ({ data }: MessageEvent<RenderRequest | AnalysisRequest>) => {
  postMessage(respond(data));
});
