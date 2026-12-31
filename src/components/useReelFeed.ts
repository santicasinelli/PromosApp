import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import type { Reel } from '../lib/reelFeed';

export function useReelFeed(city: string | null, scroller: RefObject<HTMLDivElement>) {
  const [promos, setPromos] = useState<Reel[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const activeIndexRef = useRef(0);
  const current = useRef<Reel[]>([]);
  const lastChange = useRef(0);
  const hasMore = useRef(false);
  const viewed = useRef(new Set<string>());
  const interested = useRef(new Set<string>());
  const skipped = useRef(new Set<string>());
  const request = useRef<AbortController | null>(null);
  const first = useRef(true);
  const refreshTimer = useRef<number>();

  const replace = useCallback((rows: Reel[]) => {
    const active = current.current[activeIndexRef.current];
    const index = rows.findIndex(row => row.id === active?.id);
    const next = index >= 0 ? index : Math.max(0, Math.min(activeIndexRef.current, rows.length - 1));
    current.current = rows;
    activeIndexRef.current = next;
    if (rows[next]) viewed.current.add(rows[next].id);
    if (active?.id !== rows[next]?.id) lastChange.current = performance.now();
    setPromos(rows);
  }, []);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTo({ top: activeIndexRef.current * el.clientHeight, behavior: 'instant' });
  }, [promos, loading, scroller]);

  const refresh = useCallback(async () => {
    if (!city || document.hidden) return;
    if (request.current) {
      window.clearTimeout(refreshTimer.current);
      refreshTimer.current = window.setTimeout(refresh, 600);
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    const index = activeIndexRef.current;
    const keep = current.current.slice(Math.max(0, index - 23), index + 1).map(p => p.id);
    const anchor = keep.at(-1);
    const shared = first.current ? new URLSearchParams(location.search).get('promo') : null;
    let coords;
    try { coords = JSON.parse(localStorage.getItem('promosapp_coords') || 'null'); } catch {}
    const timeout = window.setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch('/api/reels', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          city, lat: coords?.lat, lon: coords?.lon, keep, shared,
          viewed: [...viewed.current].slice(-2000),
          interested: [...interested.current].slice(-32), skipped: [...skipped.current].slice(-32),
        }),
      });
      if (!response.ok) throw new Error();
      const data: { rows: Reel[]; hasMore: boolean } = await response.json();
      if (controller.signal.aborted) return;
      // Si hubo otro deslizamiento durante la consulta, usar la posición nueva.
      if (current.current[activeIndexRef.current]?.id !== anchor) {
        window.clearTimeout(refreshTimer.current);
        refreshTimer.current = window.setTimeout(refresh, 500);
        return;
      }
      first.current = false;
      hasMore.current = data.hasMore;
      replace(data.rows.filter(p => p.expiresAt > Date.now()));
      setFailed(false);
    } catch {
      if (request.current === controller) setFailed(true);
    } finally {
      window.clearTimeout(timeout);
      if (request.current === controller) {
        request.current = null;
        setLoading(false);
      }
    }
  }, [city, replace]);

  const schedule = useCallback(() => {
    window.clearTimeout(refreshTimer.current);
    refreshTimer.current = window.setTimeout(refresh, 550);
  }, [refresh]);

  function engage(id: string) {
    skipped.current.delete(id);
    interested.current.add(id);
    schedule();
  }

  const moveTo = useCallback((index: number) => {
    const old = activeIndexRef.current;
    const rows = current.current;
    if (index === old || !rows[index]) return;
    const previous = rows[old];
    if (index > old && previous && lastChange.current && performance.now() - lastChange.current < 1500 &&
        !interested.current.has(previous.id)) skipped.current.add(previous.id);
    lastChange.current = performance.now();
    activeIndexRef.current = index;
    viewed.current.add(rows[index].id);
    if ((hasMore.current && index >= rows.length - 6) || viewed.current.size % 8 === 0) schedule();
  }, [schedule]);

  useEffect(() => {
    if (!city) { setLoading(false); return; }
    setLoading(true);
    void refresh();
    const interval = window.setInterval(refresh, 60000);
    const resume = () => {
      lastChange.current = 0;
      if (!document.hidden) void refresh();
    };
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('online', resume);
    return () => {
      request.current?.abort();
      request.current = null;
      window.clearInterval(interval);
      window.clearTimeout(refreshTimer.current);
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('online', resume);
    };
  }, [city, refresh]);

  useEffect(() => {
    if (!promos.length) return;
    const expiry = Math.min(...promos.map(p => p.expiresAt));
    const timer = window.setTimeout(() => {
      replace(current.current.filter(p => p.expiresAt > Date.now()));
      void refresh();
    }, Math.max(0, expiry - Date.now()) + 10);
    return () => window.clearTimeout(timer);
  }, [promos, replace, refresh]);

  return { promos, loading, failed, activeIndexRef, moveTo, engage, refresh, schedule };
}
