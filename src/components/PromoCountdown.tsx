import { createElement } from 'react';

export default function PromoCountdown({ end, detail = false }: { end?: string | null; detail?: boolean }) {
  if (!end || !Number.isFinite(Date.parse(end))) return null;
  return createElement('promo-countdown', { 'data-end': end, className: detail ? 'countdown-detail' : undefined });
}
