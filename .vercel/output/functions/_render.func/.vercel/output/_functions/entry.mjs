import { renderers } from './renderers.mjs';
import { c as createExports } from './chunks/entrypoint_Oljlj5fs.mjs';
import { manifest } from './manifest_C1PzCdUg.mjs';

const _page0 = () => import('./pages/_image.astro.mjs');
const _page1 = () => import('./pages/api/auth/callback.astro.mjs');
const _page2 = () => import('./pages/api/categories.astro.mjs');
const _page3 = () => import('./pages/api/checkout/activate-free.astro.mjs');
const _page4 = () => import('./pages/api/checkout/create-preference.astro.mjs');
const _page5 = () => import('./pages/api/checkout/webhook.astro.mjs');
const _page6 = () => import('./pages/api/ciudades.astro.mjs');
const _page7 = () => import('./pages/api/favorites.astro.mjs');
const _page8 = () => import('./pages/api/geocode.astro.mjs');
const _page9 = () => import('./pages/api/geocode-forward.astro.mjs');
const _page10 = () => import('./pages/api/map-pins.astro.mjs');
const _page11 = () => import('./pages/api/ofertas.astro.mjs');
const _page12 = () => import('./pages/api/promos.astro.mjs');
const _page13 = () => import('./pages/api/search.astro.mjs');
const _page14 = () => import('./pages/api/seller/promos/_id_.astro.mjs');
const _page15 = () => import('./pages/api/seller/promos.astro.mjs');
const _page16 = () => import('./pages/api/seller/upgrade-pro.astro.mjs');
const _page17 = () => import('./pages/buscar.astro.mjs');
const _page18 = () => import('./pages/checkout/resultado.astro.mjs');
const _page19 = () => import('./pages/checkout.astro.mjs');
const _page20 = () => import('./pages/comercio/_id_.astro.mjs');
const _page21 = () => import('./pages/cuenta/ajustes.astro.mjs');
const _page22 = () => import('./pages/login.astro.mjs');
const _page23 = () => import('./pages/mapa.astro.mjs');
const _page24 = () => import('./pages/register.astro.mjs');
const _page25 = () => import('./pages/seller/dashboard.astro.mjs');
const _page26 = () => import('./pages/seller/nuevo-comercio.astro.mjs');
const _page27 = () => import('./pages/seller/onboarding.astro.mjs');
const _page28 = () => import('./pages/seller/plan-pro.astro.mjs');
const _page29 = () => import('./pages/seller/promo/nuevo.astro.mjs');
const _page30 = () => import('./pages/seller/promo/_id_.astro.mjs');
const _page31 = () => import('./pages/index.astro.mjs');

const pageMap = new Map([
    ["node_modules/astro/dist/assets/endpoint/generic.js", _page0],
    ["src/pages/api/auth/callback.ts", _page1],
    ["src/pages/api/categories.ts", _page2],
    ["src/pages/api/checkout/activate-free.ts", _page3],
    ["src/pages/api/checkout/create-preference.ts", _page4],
    ["src/pages/api/checkout/webhook.ts", _page5],
    ["src/pages/api/ciudades.ts", _page6],
    ["src/pages/api/favorites.ts", _page7],
    ["src/pages/api/geocode.ts", _page8],
    ["src/pages/api/geocode-forward.ts", _page9],
    ["src/pages/api/map-pins.ts", _page10],
    ["src/pages/api/ofertas.ts", _page11],
    ["src/pages/api/promos.ts", _page12],
    ["src/pages/api/search.ts", _page13],
    ["src/pages/api/seller/promos/[id].ts", _page14],
    ["src/pages/api/seller/promos.ts", _page15],
    ["src/pages/api/seller/upgrade-pro.ts", _page16],
    ["src/pages/buscar.astro", _page17],
    ["src/pages/checkout/resultado.astro", _page18],
    ["src/pages/checkout.astro", _page19],
    ["src/pages/comercio/[id].astro", _page20],
    ["src/pages/cuenta/ajustes.astro", _page21],
    ["src/pages/login.astro", _page22],
    ["src/pages/mapa.astro", _page23],
    ["src/pages/register.astro", _page24],
    ["src/pages/seller/dashboard.astro", _page25],
    ["src/pages/seller/nuevo-comercio.astro", _page26],
    ["src/pages/seller/onboarding.astro", _page27],
    ["src/pages/seller/plan-pro.astro", _page28],
    ["src/pages/seller/promo/nuevo.astro", _page29],
    ["src/pages/seller/promo/[id].astro", _page30],
    ["src/pages/index.astro", _page31]
]);
const serverIslandMap = new Map();
const _manifest = Object.assign(manifest, {
    pageMap,
    serverIslandMap,
    renderers,
    middleware: () => import('./_astro-internal_middleware.mjs')
});
const _args = {
    "middlewareSecret": "9dce7b1a-f351-471f-a804-94d56c99e113",
    "skewProtection": false
};
const _exports = createExports(_manifest, _args);
const __astrojsSsrVirtualEntry = _exports.default;

export { __astrojsSsrVirtualEntry as default, pageMap };
