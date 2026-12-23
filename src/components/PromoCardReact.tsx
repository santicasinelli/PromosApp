import type { PromoCardData } from '../lib/promos';
import { badge, peso, validity } from '../lib/promoDisplay';
import Icon from './Icon';
import FavoriteButton from './FavoriteButton';

export default function PromoCardReact({
  promo: p,
  horizontal = false,
}: {
  promo: PromoCardData;
  horizontal?: boolean;
}) {
  return (
    <article className="relative min-w-0 overflow-hidden rounded-[20px] border border-[#ece9ee] bg-white shadow-[0_3px_12px_#20203408]">
      <button
        type="button"
        aria-label={'Ver ' + p.title}
        onClick={() => window.dispatchEvent(new CustomEvent('promosapp:open-promo', { detail: p }))}
        className={
          'promo-card group grid h-full w-full text-left ' +
          (horizontal ? 'grid-cols-[34%_minmax(0,1fr)]' : 'grid-rows-[auto_1fr]')
        }
      >
        <span
          className={
            'relative block w-full overflow-hidden bg-blush ' + (horizontal ? 'min-h-36' : 'aspect-[1.62]')
          }
        >
          <img
            src={p.image_url || '/promos/logo.png'}
            loading="lazy"
            alt=""
            className={
              'absolute inset-0 size-full transition-transform group-hover:scale-105 ' +
              (p.image_url ? 'object-cover' : 'object-contain p-6')
            }
          />
          <span
            className={
              'absolute left-3 top-3 truncate rounded-full bg-action px-3 py-1.5 text-xs font-extrabold text-white ' +
              (horizontal ? 'max-w-[calc(100%-1rem)]' : 'max-w-[calc(100%-70px)]')
            }
          >
            {badge(p)}
          </span>
        </span>
        <span className="grid min-h-11 min-w-0 grid-cols-1 content-center gap-1.5 px-3.5 py-3 sm:p-4">
          <span className={'truncate font-semibold text-muted ' + (horizontal ? 'pr-10' : '')}>
            {p.seller.business_name}
          </span>
          <strong className={'break-words text-base leading-snug sm:text-lg ' + (horizontal ? 'pr-8' : '')}>
            {p.title}
          </strong>
          <span className="flex items-center gap-1.5 text-muted">
            <Icon name="clock" size={15} />
            <span className="truncate">{validity(p)}</span>
          </span>
          {p.exclusiva && <span className="text-xs font-bold text-action">Exclusiva de Promos</span>}
          {p.promo_price != null && (
            <span className="mt-1 flex flex-wrap items-baseline gap-x-2">
              <b className="text-[18px] text-action sm:text-[22px]">{peso(p.promo_price)}</b>
              {p.original_price != null && p.original_price > p.promo_price && (
                <del className="text-muted">{peso(p.original_price)}</del>
              )}
            </span>
          )}
        </span>
      </button>
      {p.seller.id !== 'preview' && (
        <div className="absolute right-2 top-2">
          <FavoriteButton promo={p} />
        </div>
      )}
    </article>
  );
}
