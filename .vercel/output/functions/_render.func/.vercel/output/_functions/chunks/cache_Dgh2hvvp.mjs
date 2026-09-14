const S_MAXAGE = 60;
const SWR_WINDOW = 300;
function publicCacheHeaders(maxAge = S_MAXAGE, swr = SWR_WINDOW) {
  return {
    "Cache-Control": `public, s-maxage=${maxAge}, stale-while-revalidate=${swr}`
  };
}
const NO_CACHE_HEADERS = {
  "Cache-Control": "private, no-store"
};

export { NO_CACHE_HEADERS as N, publicCacheHeaders as p };
