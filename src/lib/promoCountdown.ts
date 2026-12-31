// Un solo reloj para todas las tarjetas visibles, incluso entre islas React y Astro.
const visible = new Set<PromoCountdown>();
let timer: number | undefined;

function syncClock() {
  const active = visible.size > 0 && !document.hidden;
  if (active && timer === undefined) timer = window.setInterval(update, 1000);
  if (!active && timer !== undefined) {
    clearInterval(timer);
    timer = undefined;
  }
}

function update() {
  const now = Date.now();
  for (const clock of visible) clock.tick(now);
  syncClock();
}

const observer = new IntersectionObserver(entries => {
  for (const entry of entries) {
    const clock = entry.target as PromoCountdown;
    if (entry.isIntersecting && clock.isConnected) {
      visible.add(clock);
      clock.tick(Date.now());
    } else visible.delete(clock);
  }
  syncClock();
}, { rootMargin: '100px' });

const formatter = new Intl.DateTimeFormat('es-AR', {
  timeZone: 'America/Argentina/Buenos_Aires', day: '2-digit', month: '2-digit',
  year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});

const template = document.createElement('template');
template.innerHTML = `
  <span class="countdown-strip">
    <img src="/reloj-en-llamas.svg" alt="" />
    <span class="countdown-copy"><strong>Termina en</strong><span></span></span>
    <span class="countdown-digits" aria-hidden="true">
      <span><b></b>días</span><span><b></b>hs</span><span><b></b>min</span><span><b></b>seg</span>
    </span>
  </span>`;

class PromoCountdown extends HTMLElement {
  static observedAttributes = ['data-end'];
  private end = 0;
  private digits: HTMLElement[] = [];

  connectedCallback() {
    this.reset();
  }

  attributeChangedCallback() {
    if (this.isConnected) this.reset();
  }

  disconnectedCallback() {
    observer.unobserve(this);
    visible.delete(this);
    syncClock();
  }

  private reset() {
    this.disconnectedCallback();
    this.end = Date.parse(this.dataset.end ?? '');
    this.hidden = !Number.isFinite(this.end);
    this.replaceChildren();
    this.digits = [];
    if (!this.hidden) observer.observe(this);
  }

  tick(now: number) {
    const seconds = Math.ceil((this.end - now) / 1000);
    if (seconds <= 0) {
      this.disconnectedCallback();
      this.textContent = 'Finalizada';
      this.title = 'Finalizó el ' + formatter.format(this.end) + ' (Argentina)';
      this.setAttribute('aria-label', this.title);
      return;
    }
    if (!this.digits.length) {
      this.append(template.content.cloneNode(true));
      this.digits = [...this.querySelectorAll('b')];
      const date = formatter.format(this.end) + ' (Argentina)';
      this.title = 'Termina el ' + date;
      this.setAttribute('aria-label', this.title);
      this.querySelector('.countdown-copy span')!.textContent = date;
    }
    const values = [Math.floor(seconds / 86400), Math.floor(seconds / 3600) % 24,
      Math.floor(seconds / 60) % 60, seconds % 60];
    this.digits.forEach((digit, index) => {
      const text = String(values[index]).padStart(2, '0');
      if (digit.textContent !== text) digit.textContent = text;
    });
  }
}

document.addEventListener('visibilitychange', update);
customElements.define('promo-countdown', PromoCountdown);
