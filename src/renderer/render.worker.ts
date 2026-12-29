import type { RenderRequest, RenderResponse } from '../types';
import { renderMarkdown } from './markdown';

addEventListener('message', ({ data }: MessageEvent<RenderRequest>) => {
  let response: RenderResponse;
  try {
    response = { token: data.token, ok: true, blocks: renderMarkdown(data.markdown, data.labels) };
  } catch {
    response = { token: data.token, ok: false };
  }
  postMessage(response);
});
