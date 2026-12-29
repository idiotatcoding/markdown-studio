import { renderMarkdown } from '../renderer/markdown';
import { createSearcher, type SearchRequest } from '../search/search';
import type { RenderRequest, RenderResponse } from '../types';

/** Ejecuta el renderizador o la búsqueda en el mismo hilo, pero responde de forma asíncrona como un worker. */
export class TestWorker extends EventTarget {
  static respond: (request: RenderRequest) => RenderResponse | null = ({
    token,
    markdown,
    labels,
  }) => ({ token, ok: true, blocks: renderMarkdown(markdown, labels) });

  private terminated = false;
  private readonly search = createSearcher();

  postMessage(request: RenderRequest | SearchRequest): void {
    queueMicrotask(() => {
      const data = 'query' in request ? this.search(request) : TestWorker.respond(request);
      if (data && !this.terminated) this.dispatchEvent(new MessageEvent('message', { data }));
    });
  }

  terminate(): void {
    this.terminated = true;
  }
}
