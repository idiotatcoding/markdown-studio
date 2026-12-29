import { findHeadings, findWikiLinks, renderMarkdown } from '../renderer/markdown';
import { createSearcher, type SearchRequest } from '../search/search';
import type { AnalysisRequest, AnalysisResponse, RenderRequest, RenderResponse } from '../types';

const analyze = (request: AnalysisRequest): AnalysisResponse => {
  const { token } = request;
  return request.kind === 'headings'
    ? { token, ok: true, headings: findHeadings(request.markdown) }
    : { token, ok: true, links: request.texts.map(findWikiLinks) };
};

/** Ejecuta el renderizador o la búsqueda en el mismo hilo, pero responde de forma asíncrona como un worker. */
export class TestWorker extends EventTarget {
  static respond: (request: RenderRequest) => RenderResponse | null = ({
    token,
    markdown,
    labels,
  }) => ({ token, ok: true, blocks: renderMarkdown(markdown, labels) });

  private terminated = false;
  private readonly search = createSearcher();

  private answer(request: RenderRequest | AnalysisRequest | SearchRequest) {
    if ('query' in request) return this.search(request);
    return 'kind' in request ? analyze(request) : TestWorker.respond(request);
  }

  postMessage(request: RenderRequest | AnalysisRequest | SearchRequest): void {
    queueMicrotask(() => {
      const data = this.answer(request);
      if (data && !this.terminated) this.dispatchEvent(new MessageEvent('message', { data }));
    });
  }

  terminate(): void {
    this.terminated = true;
  }
}
