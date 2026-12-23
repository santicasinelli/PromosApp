import Icon from './Icon';
export default function Hero({ max }: { max: number }) {
  return (
    <section className="relative isolate min-h-[235px] overflow-hidden rounded-[24px] bg-[linear-gradient(112deg,#ffe8e4_5%,#ffd8d2_58%,#ffb2a7_100%)] px-5 py-6 sm:min-h-[286px] sm:px-10 sm:py-8">
      <div
        aria-hidden="true"
        className="absolute -right-12 -bottom-[76%] -z-10 size-[420px] rounded-[44%] bg-[#ff958baa] sm:-right-8 sm:-bottom-[110%] sm:size-[680px]"
      />
      <div
        aria-hidden="true"
        className="absolute -top-24 right-[7%] -z-10 size-56 rounded-[42%] bg-[#ffede7]/[.65] sm:-top-56 sm:size-[410px]"
      />
      <div className="relative z-10 w-[67%] sm:w-[58%]">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3 py-1.5 max-[374px]:text-[10px] text-xs font-extrabold tracking-[.13em] text-action">
          <Icon name="spark" size={13} /> OFERTAS DEL DÍA
        </span>
        <h2 className="mt-3 text-[29px] max-[374px]:text-[23px] leading-[1.08] font-extrabold tracking-[-.055em] sm:text-[50px]">
          {max > 0 ? (
            <>
              Hasta <span className="ml-1 text-action">{max}% OFF</span>
            </>
          ) : (
            <>
              Promos <span className="text-action">para vos</span>
            </>
          )}
        </h2>
        <p className="mt-2 max-w-[16rem] max-[374px]:max-w-[8rem] font-semibold text-ink sm:max-w-none sm:text-[18px]">
          En tus marcas favoritas
        </p>
        <a href="/buscar?orden=descuento" className="btn-primary mt-4 sm:mt-6">
          Ver ofertas <Icon name="arrow" size={17} />
        </a>
      </div>
      <img
        src="/promos/mascot.webp"
        alt=""
        className="pointer-events-none absolute right-[-4px] bottom-3 h-[62%] w-[47%] max-[374px]:w-[39%] max-[374px]:right-0 object-contain drop-shadow-[0_12px_10px_#b5282645] sm:right-[9%] sm:bottom-1 sm:h-[96%] sm:w-[37%]"
      />
      <span aria-hidden="true" className="absolute top-[19%] right-[12%] text-action/[.55] max-lg:hidden">
        <Icon name="spark" size={27} />
      </span>
      <span aria-hidden="true" className="absolute bottom-[16%] right-[42%] text-action/40 max-lg:hidden">
        <Icon name="spark" size={18} />
      </span>
    </section>
  );
}
