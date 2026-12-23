const paths: Record<string, string> = {
  home: 'M3 11 12 3l9 8M5 10v10h5v-5h4v5h5V10',
  search: 'M21 21l-5-5m2-5a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z',
  heart:
    'M20.8 4.7a5.5 5.5 0 0 0-7.8 0l-1 1-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1 7.8 7.5 7.8-7.5 1-1a5.5 5.5 0 0 0 0-7.8Z',
  ticket: 'M3 5h18v4a3 3 0 0 0 0 6v4H3v-4a3 3 0 0 0 0-6V5Zm12 0v2m0 4v2m0 4v2',
  user: 'M20 21v-2a5 5 0 0 0-5-5H9a5 5 0 0 0-5 5v2m12-14a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  pin: 'M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Zm-5 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 8-3 9h18c0-1-3-2-3-9m-8 12a2 2 0 0 0 4 0',
  arrow: 'M4 12h15m-6-6 6 6-6 6',
  back: 'm15 18-6-6 6-6',
  down: 'm6 9 6 6 6-6',
  close: 'm6 6 12 12M18 6 6 18',
  filter: 'M4 7h5m4 0h7M9 4v6M4 17h9m4 0h3m-7-3v6',
  tag: 'M3 4h8l10 10-7 7L3 10V4Zm4 4h.01',
  shirt: 'm8 4-5 3 2 5 3-1v9h8v-9l3 1 2-5-5-3c-1 4-7 4-8 0Z',
  cart: 'M3 4h2l3 11h10l3-8H6m3 13h.01m8 0h.01',
  food: 'M4 11a8 7 0 0 1 16 0H4Zm0 4h16m-15 4h14M9 7h.01m6 0h.01',
  tech: 'M8 3h8a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm3 15h2',
  beauty: 'M8 12h8v9H8zm2 0V6l4-3v9',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Zm-10-5v5l3 2',
  check: 'm5 12 4 4L19 6',
  copy: 'M8 8h12v12H8zM16 4H4v12',
  share: 'M12 15V3m-4 4 4-4 4 4M5 12v8h14v-8',
  store: 'M4 10v10h16V10M3 10l2-6h14l2 6c-1 3-4 3-6 0-1 3-5 3-6 0-2 3-5 3-6 0Zm7 10v-5h4v5',
  map: 'm3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Zm6-3v15m6-12v15',
  spark: 'M12 2c0 6 4 10 10 10-6 0-10 4-10 10 0-6-4-10-10-10 6 0 10-4 10-10Z',
  plus: 'M12 4v16M4 12h16',
  chart: 'M4 4v16h17M8 15l4-4 3 2 5-6',
};
export default function Icon({ name, size = 22 }: { name: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0"
    >
      <path d={paths[name] || paths.tag} />
    </svg>
  );
}
