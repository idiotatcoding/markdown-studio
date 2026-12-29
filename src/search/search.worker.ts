import { createSearcher, type SearchRequest } from './search';

const search = createSearcher();

self.addEventListener('message', ({ data }: MessageEvent<SearchRequest>) => {
  self.postMessage(search(data));
});
