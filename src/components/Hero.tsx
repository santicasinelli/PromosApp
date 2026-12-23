import Icon from './Icon';
export default function Hero({ max }: { max: number }) {
  return (
    <section className="tandil">
      <img
        src="/promos/tandil.webp"
        alt="Pines de descuento sobre los comercios y adoquines de Tandil, al pie de las sierras"
        width="1774"
        height="887"
      />
      <div>
        {max > 0 && <span>Hasta {max}% OFF</span>}
        <h2>
          Todas las ofertas <em>en un mismo lugar</em>
        </h2>
        <a href="/buscar?orden=descuento" className="btn-primary">
          Ver ofertas <Icon name="arrow" size={17} />
        </a>
      </div>
    </section>
  );
}
