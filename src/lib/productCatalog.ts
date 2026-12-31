// Los rubros de navegación son independientes de los IDs históricos de Supabase.
// Cada tipo agrupa productos de cualquier comercio. Las reglas se aplican sin tildes.
function type(slug: string, name: string, match: RegExp, examples = '', options?: { showWhenEmpty: boolean }) {
  return { slug, name, match, examples, showWhenEmpty: options?.showWhenEmpty ?? false };
}

const tragos = /\b(tragos?|coctel(?:es)?|cocktails?|mojitos?|daiquiris?|caipirinhas?|gin tonic|fernet con coca)\b/;
const sushi = /\b(sushi|nigiris?|sashimi|makis?|uramaki|temakis?)\b/;
const combustible = /\b(combustibles?|naftas?|gasoil|diesel|gnc)\b/;
const panales = /\bpanal(?:es|itos?)?\b(?! de (?:miel|abejas?)\b)/;

// Posición 1..12 en la lámina local de cuatro columnas. No depende del orden de la lista.
export function photoPosition(photo: number) {
  return ((photo - 1) % 4 * 100 / 3) + '% ' + (Math.floor((photo - 1) / 4) * 50) + '%';
}

export const catalog = [
  { slug: 'alimentos', name: 'Alimentos', photo: 1, types: [
    type('lacteos', 'Lácteos y quesos', /\b(leches?|quesos?|yog(?:ur[te]?s?)?|manteca|crema de leche|ricota)\b/, 'Leche, yogur, queso'),
    type('desayuno', 'Desayuno e infusiones', /\b(yerba|mate cocido|cafe|te|granola|cereales?|copos|mermeladas?|miel|dulce de leche)\b/, 'Café, té, yerba, cereales'),
    type('almacen', 'Despensa', /\b(almacen|aceites?|azucar|arroz|harinas?|premezcla|fideos?|pastas?|garbanzos?|palmitos?|porotos?|maiz|sal|salsas?|sazonador|vinagre|mayonesa|pure|tapas|condimentos?|endulzante|conservas?)\b/, 'Arroz, fideos, aceites, harinas'),
    type('panaderia', 'Panadería y galletitas', /\b(pan|panes|panaderia|gallet\w+|bizcoch\w+|marineras|pepitos|tostadas|magdalenas?|budin\w*|tortas?|medialunas?)\b/),
    type('snacks', 'Snacks y golosinas', /\b(snacks?|golosinas?|alfajor\w*|chocolates?|turron\w*|caramelos?|obleas?|papas fritas|bombon\w*|pastillas?|regaliz|pochoclos?|barra de cereal)\b/),
    type('carnes', 'Carnes y fiambres', /\b(carnes?|pollo|pescado|cerdo|falda|lomo|milanesas?|jamon|salchichas?|longaniza|salam\w*|fiambres?)\b/),
    type('frescos', 'Frutas y verduras', /\b(frutas?|verduras?|tomates?|papas?|duraznos?|manzanas?|bananas?|naranjas?|zanahorias?|lechuga)\b/),
    type('naturales', 'Dietética y semillas', /\b(naturales|dietetica|semillas|pistachos?|castanas|granos|almendras?|frutos secos|nueces|sin tacc)\b/),
    type('congelados', 'Congelados y postres', /\b(congelad\w*|flan|postres?)\b/),
  ] },
  { slug: 'bebidas', name: 'Bebidas', photo: 2, types: [
    type('vinos', 'Vinos y espumantes', /\b(vinos?|espumantes?|esp|champagne|malbec|cabernet|chardonnay)\b/, 'Vino tinto, blanco, rosado'),
    type('cervezas', 'Cervezas', /\b(cervezas?|birras?|ipa|lager)\b/),
    type('aperitivos', 'Aperitivos y destilados', /\b(aperitivos?|fernet|gin|whisk[ey]+|ron|vodka|licor\w*|gancia|martini|cocktail|sidra|americano|tequila)\b/),
    type('aguas', 'Aguas y saborizadas', /\b(aguas?|sodas?)\b/),
    type('jugos', 'Gaseosas y jugos', /\b(gaseosas?|jugos?|terma|amargo|refrescos?|limonadas?|isotonica|energizante|cola)\b/),
  ] },
  { slug: 'hogar', name: 'Hogar y jardín', photo: 3, types: [
    type('limpieza', 'Limpieza', /\b(limpieza|lavandina|limpi\w*|detergentes?|desinfect\w*|trapos?|esponjas?|escob\w*|desengras\w*|cloro|curador|repelente|insecticida|clarificador|asurin|bolsas? (?:de |para )?(?:residuos|basura)|quita olor|ambient\w*|difusor|lavavajillas)\b/, 'Lavandina, detergente, desinfectante'),
    type('lavado', 'Lavado de ropa', /\b(quitamanchas?|suavizantes?|lavado|lavar ropa|jabon (?:en polvo|para ropa))\b/, 'Jabón para ropa, suavizante'),
    type('papeles', 'Papeles y descartables', /\b(papel\w*|servilletas?|rollos? (?:de )?cocina|panuelos?|descartables?)\b/, 'Papel higiénico, rollos de cocina'),
    type('decoracion', 'Decoración', /\b(deco\w*|almohadones?|lamparas?|iluminacion|adornos?|alfombras?|cortinas?|espejos?|cuadros?|velas?|floreros?)\b/, 'Luces, almohadones, lámparas'),
    type('plantas', 'Plantas y jardín', /\b(plantas?|jardin\w*|macetas?|vivero|flores|ramos?|suculentas?|sustrato|fertilizantes?|tierra fertil|semillas para|riego)\b/, 'Macetas, flores, vivero'),
    type('muebles', 'Muebles', /\b(muebles?|mesas?|sillas?|sillones?|escritorios?|placar\w*|sofas?|bibliotecas?)\b/),
    type('cocina', 'Cocina y bazar', /\b(bazar|vajilla|ollas?|sarten\w*|vasos?|tazas?|cubiertos?|platos?|termos?|utensilios?)\b/),
    type('blanco', 'Cama y baño', /\b(sabanas?|acolchados?|frazadas?|almohadas?|toallones?|colchones?|toallas?)\b/),
    type('herramientas', 'Ferretería', /\b(ferreterias?|taladros?|herramientas?|pinturas?|tornillos?|tarugos?|llaves inglesas|martillos?)\b/, 'Herramientas, tornillos, pintura', { showWhenEmpty: true }),
  ] },
  { slug: 'belleza', name: 'Salud y belleza', photo: 4, types: [
    type('higiene', 'Higiene personal', /\b(higiene|jab(?:on(?:es)?)?|desod\w*|anti ?tr\w*|afeit\w*|gillette|algodon|toallitas?|tampon\w*|toalla ultra|always|protectores diarios)\b/, 'Jabón, desodorante, afeitado'),
    type('panales', 'Pañales', panales, 'Pañales para bebés y adultos', { showWhenEmpty: true }),
    type('dental', 'Higiene bucal', /\b(bucal\w*|dental\w*|dientes|dentri?fric\w*|dentifric\w*|colgate|sensodyne)\b/, 'Pasta dental, cepillo, enjuague'),
    type('cabello', 'Pelo y peluquería', /\b(shamp\w*|champu\w*|acond\w*|pelo|cabello|capilar\w*|tintura\w*|peluquer\w*|barberia)\b/, 'Shampoo, acondicionador, cortes'),
    type('piel', 'Cuidado de la piel', /\b(micelar|cremas?|serum|piel|facial\w*|corporal\w*|solar\w*|protector labial|emulsion|desmaquill\w*|bronceador\w*)\b/, 'Cremas, protector solar'),
    type('maquillaje', 'Maquillaje y uñas', /\b(maquillaje|labiales?|rimel|mascara de pestanas|esmalte\w*|unas|manicur\w*|delineador\w*)\b/),
    type('perfumes', 'Perfumes', /\b(perfumes?|fragancias?|colonias?)\b/),
    type('estetica', 'Estética y bienestar', /\b(estetica|masajes?|spa|depilacion|tratamientos?)\b/),
  ] },
  { slug: 'comidas', name: 'Resto & Bar', photo: 5, types: [
    type('hamburguesas', 'Hamburguesas', /\b(hamburguesas?|burgers?|hamburgueserias?)\b/),
    type('pizzas', 'Pizzas y empanadas', /\b(pizzas?|pizzerias?|empanadas?)\b/),
    type('sushi', 'Sushi', sushi, 'Rolls, nigiri, sashimi', { showWhenEmpty: true }),
    type('tragos', 'Tragos', tragos, 'Cócteles, mojitos, gin tonic', { showWhenEmpty: true }),
    type('restaurantes', 'Restaurantes y parrillas', /\b(parrill\w*|restauran\w*|almuerzos?|cenas?|menu\w*|lomitos?|sandwich\w*|milanesas?)\b/),
    type('bares', 'Bares', /\b(bares|bar|happy hour)\b/),
  ] },
  { slug: 'cafe', name: 'Café & Helado', photo: 6, types: [
    type('cafeteria', 'Cafetería y meriendas', /\b(cafes?|cafeterias?|meriendas?|desayunos?|brunch|medialunas?)\b/),
    type('helados', 'Helados', /\b(helado\w*|heladeria\w*|cucuruchos?)\b/),
  ] },
  { slug: 'tecnologia', name: 'Tecnología y electro', photo: 7, types: [
    type('telefonia', 'Celulares y accesorios', /\b(celular\w*|telefon\w*|smartphone\w*|iphone\w*|cargador\w*|fundas?)\b/),
    type('audio', 'TV y audio', /\b(tv|televisor\w*|auriculares?|parlantes?|audio|audifonos?)\b/),
    type('computacion', 'Computación y gaming', /\b(computa\w*|notebook\w*|tablet\w*|mouse|teclado\w*|gamer\w*|gaming|consolas?)\b/),
    type('electro', 'Electrodomésticos', /\b(electro\w*|heladeras?|lavarropas|licuadoras?|microondas|aspiradoras?|freidoras?|aire acondicionado)\b/),
    type('energia', 'Pilas y baterías', /\b(pilas?|baterias?)\b/),
  ] },
  { slug: 'moda', name: 'Ropa y calzado', photo: 8, types: [
    type('ropa', 'Ropa', /\b(ropa|indumentaria|prendas?|remeras?|camisas?|pantalones|vestidos?|jeans?|buzos?|camperas?)\b/),
    type('calzado', 'Calzado', /\b(calzado\w*|zapatillas?|zapatos?|botas?|sandalias?)\b/),
    type('accesorios', 'Accesorios', /\b(accesorios?|carteras?|bolsos?|relojes|mochilas?|bijou\w*|anteojos)\b/),
  ] },
  { slug: 'deportes', name: 'Deportes y fitness', photo: 9, types: [
    type('gimnasios', 'Gimnasios y clases', /\b(gimnasios?|gym|fitness|yoga|pilates|pase mensual|inscripcion)\b/),
    type('deportivo', 'Equipamiento deportivo', /\b(pelotas?|raquetas?|pesas?|mancuernas?|deport\w*)\b/),
    type('suplementos', 'Suplementos', /\b(suplementos?|proteinas?|creatina)\b/),
  ] },
  { slug: 'salidas', name: 'Entretenimiento', photo: 10, types: [
    type('cine', 'Cine y espectáculos', /\b(cine|teatro|entradas?|recital\w*|shows?|pochoclos)\b/),
    type('actividades', 'Juegos y actividades', /\b(bowling|escape room|juegos?|parques?|excursiones?)\b/),
  ] },
  { slug: 'movilidad', name: 'Movilidad', photo: 11, types: [
    type('autos', 'Autos y motos', /\b(autos?|motos?|cubiertas?|frenos?|cascos?|neumaticos?)\b/),
    type('combustible', 'Combustible', combustible, 'Nafta, gasoil, GNC', { showWhenEmpty: true }),
    type('bicis', 'Bicicletas', /\b(bicis?|bicicletas?|ciclismo)\b/),
    type('viajes', 'Transporte y viajes', /\b(transporte|viajes?|pasajes?|remis\w*)\b/),
  ] },
  { slug: 'otros', name: 'Más productos', photo: 12, types: [
    type('bebes', 'Bebés y niños', /\b(bebes?|baby|mamaderas?|chupetes?|juguetes?)\b/),
    type('mascotas', 'Mascotas', /\b(mascotas?|perros?|gatos?|veterinaria|balanceado)\b/),
    type('regalos', 'Regalos y librería', /\b(regalos?|merchandising|libreria|cuadernos?|lapices|escolares?)\b/),
  ] },
];

export const normalize = (s: string) => s.toLowerCase().normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

export const catalogTypes = catalog.flatMap(group =>
  group.types.map(item => ({ ...item, group: group.slug })));

/** Devuelve la categoría y subcategoría del catálogo si el par es válido. */
export function catalogType(groupSlug: string | null | undefined, typeSlug: string | null | undefined) {
  const group = catalog.find(g => g.slug === groupSlug);
  const item = group?.types.find(t => t.slug === typeSlug);
  return group && item ? { group, item } : null;
}

const groupNames = new Map(catalog.map(g => [normalize(g.name), g.slug]));
for (const [name, slug] of Object.entries({
  'almacen super': 'alimentos', belleza: 'belleza', 'belleza e higiene': 'belleza', 'hogar deco': 'hogar',
  indumentaria: 'moda', electro: 'tecnologia', deportes: 'deportes',
  'movilidad transporte': 'movilidad', entretenimiento: 'salidas', otros: 'otros',
})) groupNames.set(name, slug);

export function groupForName(name: string) {
  return groupNames.get(normalize(name)) ?? 'otros';
}

// El editor sigue guardando el ID original. Alimentos y bebidas lo comparten.
export function sellerCategoryName(name: string) {
  const key = normalize(name);
  if (key === 'almacen super') return 'Alimentos y bebidas';
  return catalog.find(g => g.slug === groupNames.get(key))?.name ?? name;
}

export function catalogLink(group: string, item?: string) {
  return '/buscar?categoria=' + group + (item ? '&tipo=' + item : '');
}

// El producto manda sobre el rubro del comercio. Para palabras ambiguas
// (café en paquete vs. merienda, jabón para ropa vs. manos) se usa el contexto.
export function classifyProduct(title: string, fallback: string) {
  const text = normalize(title).replace(/^prueba /, '').replace(/^.*?\b(?:off|\dx\d) en /, '');
  let item: string | undefined;
  if (/\b(mascotas?|perros?|gatos?|balanceado)\b/.test(text)) item = 'mascotas';
  else if (panales.test(text)) item = 'panales';
  else if (sushi.test(text) && !/\bpara sushi\b/.test(text)) item = 'sushi';
  else if (tragos.test(text) && (fallback === 'comidas' || /\b(tragos?|coctel(?:es)?|gin tonic|fernet con coca)\b/.test(text))) item = 'tragos';
  else if (/\b(filtros?|bombas?|aditivos?) (?:de |para )?(?:combustible|nafta|diesel|gasoil)\b/.test(text)) item = 'autos';
  else if (combustible.test(text)) item = 'combustible';
  else if (/\b(dental\w*|bucal\w*|dientes)\b/.test(text)) item = 'dental';
  else if (/\b(desmaquill\w*|micelar|protector solar|protector labial)\b/.test(text)) item = 'piel';
  else if (/\b(para (?:la )?ropa|lavado de ropa|jab(?:on)? .*lavado|jabon (?:en polvo|de lavar|liquido .*\b(?:ala|skip|ariel|drive))|suavizante|quitamanchas)\b/.test(text)) item = 'lavado';
  else if (/\b(limpieza facial|limpieza de cutis|limpiador facial|gel de limpieza facial)\b/.test(text)) item = 'piel';
  else if (/\b(lavado de auto[s]?|limpieza de auto[s]?)\b/.test(text)) item = 'autos';
  else if (/\b(ambiente|detergente|lavandina|limpieza|desinfectante)\b/.test(text)) item = 'limpieza';
  else if (/^anti\b/.test(text) && fallback === 'belleza') item = 'higiene';
  else if (/^bebida (isotonica|energizante)/.test(text)) item = 'jugos';
  else if (/^dulce (?:de )?(?:leche|membrillo|batata)\b/.test(text)) item = 'desayuno';
  else if (/\b(accesorios gamer|gaming)\b/.test(text)) item = 'computacion';
  else if (/\b(plantas?|macetas?|vivero|ramos? de flores)\b/.test(text) && !/la planta de cafe/.test(text)) item = 'plantas';
  else if (/\b(merienda\w*|desayuno\w*)\b/.test(text)) item = 'cafeteria';
  else if (/^bebidas?\b/.test(text)) fallback = 'bebidas';
  else if (/\b(jabon (?:de tocador|de manos|facial|corporal|para manos|liquido para manos))\b/.test(text)) item = 'higiene';
  else if (/\b(jabon|jab)\b/.test(text)) item = fallback === 'hogar' ? 'lavado' : 'higiene';
  else if (/\b(hamburguesas?|burgers?)\b/.test(text)) item = 'hamburguesas';
  // La primera coincidencia identifica al producto antes que a su sabor
  // o ingrediente (ej. "galletitas de agua", "yogur de frutilla").
  let found = catalogTypes.find(t => t.slug === item);
  if (!found) {
    let first = Infinity;
    for (const t of catalogTypes) {
      const pos = text.search(t.match);
      if (pos === -1 || pos > first || (pos === first && t.group !== fallback)) continue;
      first = pos;
      found = t;
    }
  }
  return { group: found?.group ?? fallback, item: found?.slug ?? null };
}

// Equivalencias de búsqueda. Se conservan los números y las marcas para
// que "leche 1L" y "leche 2L" no se confundan.
const equivalents = new Map(Object.entries({
  champu: 'shampoo', shampu: 'shampoo', acond: 'acondicionador', jab: 'jabon',
  dentrifico: 'dentifrico', desod: 'desodorante', yog: 'yogur', yogurt: 'yogur',
  birra: 'cerveza', burger: 'hamburguesa', bici: 'bicicleta', celu: 'celular',
  panes: 'pan', zapas: 'zapatilla', deco: 'decoracion', pelo: 'cabello',
}));
export function tokens(value: string) {
  return normalize(value).replace(/(\d)\s+(kg|gr?s?|ml|lt?s?|litros?)\b/g, '$1$2')
    .split(' ').filter(Boolean).map(word => {
      const term = word.replace(/(on|or|al|ar|el|il|ol|an|en)es$/, '$1').replace(/([aeiou])s$/, '$1');
      return equivalents.get(word) ?? equivalents.get(term) ?? term.replace(/(\d)(?:lts?|litros?)$/, '$1l').replace(/(\d)grs?$/, '$1g');
    });
}
