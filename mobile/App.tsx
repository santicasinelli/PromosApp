import React, { useState, useEffect } from 'react';
import {
  Alert,
  AppState,
  Image,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import MapView, { Marker } from 'react-native-maps';
import * as Location from 'expo-location';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Picker from 'expo-image-picker';
import QRCode from 'react-native-qrcode-svg';
import { api, call, base, supa, configured, push } from './client';
const pesos = (n: number) => '$' + Number(n).toLocaleString('es-AR');
import Descubrir from './Descubrir';
import { Navegacion } from './Navegacion';
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#f6f6f9' },
  bar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    backgroundColor: 'white',
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, alignItems: 'center' },
  content: { padding: 15, gap: 13, paddingBottom: 44 },
  h: { fontWeight: '900', fontSize: 27, letterSpacing: -1, color: '#19191f' },
  title: { fontWeight: '800', fontSize: 18, color: '#171720' },
  card: { backgroundColor: '#fff', borderRadius: 22, padding: 16, gap: 11 },
  img: { width: '100%', height: 240, borderRadius: 16 },
  input: {
    padding: 13,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: '#dedee6',
    backgroundColor: 'white',
    fontSize: 16,
    color: '#171720',
  },
  btn: { backgroundColor: '#d71c35', padding: 13, borderRadius: 15, alignItems: 'center' },
  label: { fontWeight: '800', color: '#fff', fontSize: 15 },
});
function Btn({ t, fn, alt = false }: { t: string; fn: () => void; alt?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={fn}
      style={({ pressed }) => [s.btn, alt && { backgroundColor: '#23232d' }, pressed && { opacity: 0.7 }]}
    >
      <Text style={s.label}>{t}</Text>
    </Pressable>
  );
}
function Field({
  label,
  value,
  on,
  number = false,
  secret = false,
}: {
  label: string;
  value: string;
  on: (v: string) => void;
  number?: boolean;
  secret?: boolean;
}) {
  return (
    <View>
      <Text>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={on}
        keyboardType={number ? 'decimal-pad' : 'default'}
        autoCapitalize="none"
        secureTextEntry={secret}
        style={s.input}
      />
    </View>
  );
}
function money(v: string) {
  return Number(v.replace(',', '.'));
}
function pic(url: string) {
  return url ? <Image style={s.img} source={{ uri: url.startsWith('/') ? base + url : url }} /> : null;
}
export default function App() {
  return (
    <SafeAreaProvider>
      <SafeAreaView style={s.page}>
        {configured ? (
          <Promos />
        ) : (
          <Text style={s.content}>
            Configurá las tres variables EXPO_PUBLIC de mobile/.env y reiniciá Expo.
          </Text>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
function Promos() {
  const [nombre, first] = useState(''),
    [apellido, last] = useState('');
  const [tab, go] = useState('Inicio'),
    [user, login] = useState(''),
    [mail, email] = useState(''),
    [pass, password] = useState('');
  const [city, choose] = useState('Tandil'),
    [term, search] = useState(''),
    [cards, list] = useState<any[]>([]),
    [pins, map] = useState<any[]>([]),
    [profile, info] = useState<any>(),
    [banks, bank] = useState<any[]>([]);
  const [detail, show] = useState<any>(),
    [code, qr] = useState<any>(),
    [favorites, save] = useState<string[]>([]),
    [busy, wait] = useState(false),
    [geo, locate] = useState<any>(),
    [radio, radius] = useState(0);
  const [local, shop] = useState(''),
    [total, price] = useState(''),
    [saved, discount] = useState(''),
    [category, cat] = useState('');
  async function run(fn: () => Promise<any>) {
    wait(true);
    try {
      await fn();
    } catch (e: any) {
      Alert.alert('Promos', e.message);
    } finally {
      wait(false);
    }
  }
  const [focus, link] = useState('');
  async function open(
    promo: string,
    feed?: { filtros?: string[]; banco?: string; sucursal?: string; vence?: string },
  ) {
    const x = await call('detalle', { promo });
    show({ ...x, feed });
    qr(null);
    if (!feed) call('evento', { promo, tipo: 'vista' }).catch(() => {});
    if (x.card.seller.campania?.canjeable && user) qr(await call('consultar', { promo }));
  }
  useEffect(() => {
    const { data } = supa.auth.onAuthStateChange((_, session) => {
      login(session?.user.id || '');
      if (!session) {
        info(null);
        save([]);
        show(null);
        qr(null);
      }
    });
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') supa.auth.startAutoRefresh();
      else supa.auth.stopAutoRefresh();
    });
    const handle = (url: string | null | undefined) => {
      if (url?.startsWith('promos://descubrir?id=')) {
        const id = new URL(url).searchParams.get('id');
        if (id && /^[a-f0-9-]{36}$/i.test(id)) {
          link(id);
          go('Promos');
        }
      }
      if (url?.startsWith('promos://oferta?id=')) run(() => open(new URL(url).searchParams.get('id')!));
    };
    Linking.getInitialURL().then(handle);
    const links = Linking.addEventListener('url', (e) => handle(e.url));
    return () => {
      sub.remove();
      data.subscription.unsubscribe();
      links.remove();
    };
  }, []);
  useEffect(() => {
    if (!code?.vence) return;
    const t = setTimeout(() => qr(null), Math.max(0, Date.parse(code.vence) - Date.now()));
    return () => clearTimeout(t);
  }, [code]);
  async function refresh() {
    if (tab === 'Bancos') {
      bank(await call('bancos'));
    }
    if (['Perfil', 'Cupones'].includes(tab) && user) info(await call('perfil'));
    if (tab === 'Mapa') map(await api('map-pins?ciudad=' + encodeURIComponent(city)));
    if (tab === 'Inicio') {
      const q = new URLSearchParams({ ciudad: city, q: term });
      if (geo) {
        q.set('lat', String(geo.latitude));
        q.set('lon', String(geo.longitude));
      }
      list(await api('search?' + q.toString()));
    }
    if (['Inicio', 'Favoritos', 'Mapa', 'Cupones', 'Promos'].includes(tab) && user) {
      const f = (await api('favorites')).favorites;
      save(f.map((p: any) => p.id));
      if (tab === 'Favoritos') list(f);
      if (tab === 'Cupones') list(f.filter((p: any) => p.seller.campania?.canjeable));
    }
  }
  useEffect(() => {
    list([]);
    run(refresh);
  }, [tab, user, geo]);
  async function auth(create: boolean) {
    const credentials = { email: mail.trim(), password: pass };
    const { error } = create
      ? await supa.auth.signUp({
          ...credentials,
          options: {
            data: {
              nombre: nombre.trim(),
              apellido: apellido.trim(),
              full_name: (nombre + ' ' + apellido).trim(),
            },
          },
        })
      : await supa.auth.signInWithPassword(credentials);
    if (error) throw error;
    password('');
    if (create) Alert.alert('Revisá tu correo para confirmar la cuenta');
  }
  const filtered = pins.filter(
    (pin) =>
      !radio ||
      !geo ||
      Math.hypot(
        pin.lat - geo.latitude,
        (pin.lon - geo.longitude) * Math.cos((geo.latitude * Math.PI) / 180),
      ) *
        111.2 <=
        radio,
  );
  const p = detail?.card,
    r = p?.seller.campania;
  const close = () => {
    show(null);
    qr(null);
  };
  const visible = cards.filter(
    (p) =>
      ['Favoritos', 'Cupones'].includes(tab) ||
      !radio ||
      (p.distance_m != null && p.distance_m <= radio * 1000),
  );
  const month = new Date(Date.now() - 10800000).toISOString().slice(0, 7);
  const current = (x: any) => new Date(Date.parse(x.fecha) - 10800000).toISOString().startsWith(month);
  const movements = profile?.movimientos ?? [];
  const sum = (rows: any[]) => rows.reduce((n, x) => n + x.ahorro, 0);
  return (
    <>
      <View style={s.bar}>
        <View style={s.row}>
          <Image source={require('./logo.png')} style={{ width: 30, height: 30 }} />
          <Text style={s.title}>
            Promos<Text style={{ color: '#ce1925' }}>.</Text>
          </Text>
        </View>
        <Text style={s.title}>{tab === 'Promos' ? 'Descubrir' : tab}</Text>
        {busy && <ActivityIndicator color="#d71c35" />}
      </View>
      {tab === 'Promos' ? (
        <Descubrir
          key={focus + user + city}
          city={city.trim() || 'Tandil'}
          geo={geo}
          locate={locate}
          user={user}
          focus={focus}
          paused={!!detail}
          open={(item) => run(() => open(item.id, item))}
          favorites={favorites}
          save={(id) =>
            run(async () => {
              if (!user) throw Error('Ingresá desde Perfil para guardar ofertas.');
              if (busy) return;
              const added = favorites.includes(id);
              await api('favorites', { promo_id: id, action: added ? 'remove' : 'add', descubrir: true });
              save((old) => (added ? old.filter((x) => x !== id) : [...old, id]));
            })
          }
        />
      ) : (
        <ScrollView key={tab} keyboardShouldPersistTaps="handled" contentContainerStyle={s.content}>
          {tab === 'Inicio' && (
            <View style={s.row}>
              <Btn t="Mapa" alt fn={() => go('Mapa')} />
              <Btn t="Beneficios bancarios" alt fn={() => go('Bancos')} />
            </View>
          )}
          {tab === 'Cupones' && (
            <>
              <Text style={s.title}>Canjes confirmados</Text>
              {movements
                .filter((x: any) => x.promo)
                .map((x: any) => (
                  <Text key={x.id}>
                    {x.local} · {x.fecha.slice(0, 10)} · Ahorraste {pesos(x.ahorro)}
                  </Text>
                ))}
              {!movements.some((x: any) => x.promo) && <Text>Sin canjes registrados.</Text>}
              <Text style={s.title}>Cupones guardados</Text>
              <Btn t="Descubrir promociones" fn={() => go('Promos')} />
            </>
          )}
          {['Inicio', 'Mapa'].includes(tab) && (
            <>
              <Field
                label="Ciudad"
                value={city}
                on={(v) => {
                  choose(v);
                  locate(null);
                  radius(0);
                }}
              />
              {tab === 'Inicio' && <Field label="Producto o comercio" value={term} on={search} />}
              <View style={s.row}>
                <Btn t="Buscar" fn={() => run(refresh)} />
                <Btn
                  alt
                  t="Cerca mío"
                  fn={() =>
                    run(async () => {
                      if (!(await Location.requestForegroundPermissionsAsync()).granted)
                        throw Error('Elegí la ciudad manualmente');
                      const { coords } = await Location.getCurrentPositionAsync({
                        accuracy: Location.Accuracy.Balanced,
                      });
                      const places = await Location.reverseGeocodeAsync(coords);
                      if (places[0]?.city) choose(places[0].city);
                      locate(coords);
                      radius(5);
                    })
                  }
                />
                {geo &&
                  [0, 1, 5, 10].map((n) => (
                    <Btn key={n} alt={radio !== n} t={n ? n + ' km' : 'Todos'} fn={() => radius(n)} />
                  ))}
              </View>
            </>
          )}
          {tab === 'Mapa' &&
            (filtered.length ? (
              <MapView
                style={{ height: 440 }}
                key={filtered[0].id + pins.length}
                showsUserLocation={!!geo}
                initialRegion={{
                  latitude: filtered[0].lat,
                  longitude: filtered[0].lon,
                  latitudeDelta: 0.08,
                  longitudeDelta: 0.08,
                }}
              >
                {filtered.map((p, i) => (
                  <Marker
                    key={i}
                    coordinate={{ latitude: p.lat, longitude: p.lon }}
                    title={p.title}
                    description={p.business_name}
                    onCalloutPress={() => run(() => open(p.id))}
                  />
                ))}
              </MapView>
            ) : (
              <Text>Sin ubicaciones disponibles.</Text>
            ))}
          {['Favoritos', 'Inicio', 'Cupones'].includes(tab) && (
            <>
              {tab === 'Inicio' && (
                <View style={s.card}>
                  <Text style={s.h}>
                    Todas las ofertas <Text style={{ color: '#ce1925' }}>en un mismo lugar</Text>
                  </Text>
                  <Image
                    source={require('./tandil.webp')}
                    style={{ width: '100%', aspectRatio: 2, borderRadius: 18 }}
                  />
                </View>
              )}
              {!visible.length && !busy && (
                <Text>
                  {['Favoritos', 'Cupones'].includes(tab) && !user
                    ? 'Ingresá desde Perfil para ver tus guardados.'
                    : 'Sin promociones para mostrar.'}
                </Text>
              )}
              {visible.map((c) => (
                <Pressable key={c.id} style={s.card} onPress={() => run(() => open(c.id))}>
                  {pic(c.image_url)}
                  <Text>{c.seller.business_name}</Text>
                  <Text style={s.title}>{c.title}</Text>
                  <Text style={{ color: '#cb122b', fontWeight: '800' }}>
                    {c.promo_price != null ? pesos(c.promo_price) : c.offer_label}{' '}
                    {c.seller.campania?.canjeable ? ' · QR' : ''}
                  </Text>
                </Pressable>
              ))}
            </>
          )}
          {tab === 'Bancos' && (
            <>
              <Text style={s.title}>Bancos y billeteras</Text>
              {!banks.length && <Text>Sin beneficios verificados.</Text>}
              {banks.map(({ datos: b, id }) => (
                <View key={id} style={s.card}>
                  <Text style={s.title}>
                    {b.medio} · {b.porcentaje}%
                  </Text>
                  <Text>
                    {b.condiciones} · {b.inicio} al {b.fin}
                  </Text>
                  <Btn t="Fuente oficial" fn={() => Linking.openURL(b.fuente)} />
                </View>
              ))}
            </>
          )}
          {tab === 'Perfil' &&
            (!user ? (
              <View style={s.card}>
                <Field label="Correo" value={mail} on={email} />
                <Field label="Contraseña" value={pass} on={password} secret />
                <Btn t="Ingresar" fn={() => run(() => auth(false))} />
                <Field label="Nombre para registrarte" value={nombre} on={first} />
                <Field label="Apellido" value={apellido} on={last} />
                <Btn t="Crear cuenta" alt fn={() => run(() => auth(true))} />
              </View>
            ) : (
              <>
                <View style={s.row}>
                  <Btn t="Mi comercio" fn={() => go('Comercio')} />
                  <Btn
                    t="Salir"
                    alt
                    fn={() =>
                      run(async () => {
                        await call('push', { token: null }).catch(() => {});
                        await supa.auth.signOut();
                      })
                    }
                  />
                </View>
                <View style={s.card}>
                  <Text style={s.title}>Mi ahorro · {month}</Text>
                  <Text style={s.h}>{pesos(sum(movements.filter(current)))}</Text>
                  <Text>Histórico {pesos(sum(movements))}</Text>
                  <Text>
                    Canjes verificados {pesos(sum(movements.filter((x: any) => current(x) && x.promo)))}
                  </Text>
                  <Text selectable>ID para caja · {user}</Text>
                  {movements.map((x: any) => (
                    <Text key={x.id}>
                      {x.local} · {x.fecha.slice(0, 10)} · {x.promo ? 'Verificado' : 'Declarado'} ·{' '}
                      {pesos(x.compra)} − {pesos(x.ahorro)} = {pesos(x.total)}
                    </Text>
                  ))}
                </View>
                <View style={s.card}>
                  <Text style={s.title}>Declarar ahorro</Text>
                  <Field label="Comercio" value={local} on={shop} />
                  <Field label="Categoría" value={category} on={cat} />
                  <Field label="Importe original" value={total} on={price} number />
                  <Field label="Ahorrado" value={saved} on={discount} number />
                  <Btn
                    t="Guardar"
                    fn={() =>
                      run(async () => {
                        await call('manual', {
                          local,
                          categoria: category,
                          compra: money(total),
                          ahorro: money(saved),
                        });
                        price('');
                        discount('');
                        await refresh();
                      })
                    }
                  />
                </View>
                {profile && (
                  <View style={s.card}>
                    <Text style={s.title}>Alertas · {profile.ajustes.frecuencia}</Text>
                    <Btn
                      t="Activar avisos diarios de guardados y seguidos"
                      fn={() =>
                        run(async () => {
                          await push();
                          await call('ajustes', {
                            ...profile.ajustes,
                            frecuencia: 'diaria',
                            ciudad: city,
                            tipos: [...new Set([...profile.ajustes.tipos, 'favoritos', 'vencen'])],
                          });
                          await refresh();
                        })
                      }
                    />
                    <Btn alt t="Desactivar push" fn={() => run(() => call('push', { token: null }))} />
                    {profile.avisos.map((x: any) => (
                      <Text key={x.id}>{x.mensaje}</Text>
                    ))}
                  </View>
                )}
                <Btn
                  alt
                  t="Invitar a alguien"
                  fn={() => Share.share({ message: 'Conocé Promos · ' + base })}
                />
              </>
            ))}
          {tab === 'Comercio' && <Comercio run={run} />}
        </ScrollView>
      )}
      <Navegacion
        tab={tab}
        go={(t) => {
          link('');
          go(t);
        }}
      />
      <Modal visible={!!p} animationType="slide" onRequestClose={close}>
        <SafeAreaView style={s.page}>
          <ScrollView contentContainerStyle={s.content}>
            {p && (
              <>
                <Btn t="Cerrar" alt fn={close} />
                {pic(p.image_url)}
                <Text style={s.h}>{p.title}</Text>
                <Text style={s.title}>{p.seller.business_name}</Text>
                <Text>
                  {p.description} · {p.offer_label} {p.promo_price != null && pesos(p.promo_price)}
                </Text>
                {detail.feed && (
                  <>
                    <Text>
                      {detail.feed.sucursal || p.seller.address || p.seller.city}{' '}
                      {detail.feed.vence &&
                        ' · Hasta ' +
                          new Date(Date.parse(detail.feed.vence) - 1).toLocaleDateString('es-AR', {
                            timeZone: 'America/Argentina/Buenos_Aires',
                          })}
                    </Text>
                    <Text>
                      {[
                        detail.feed.filtros?.includes('enefectivo') && 'Efectivo',
                        detail.feed.filtros?.includes('contarjeta') && 'Tarjeta',
                        detail.feed.banco,
                      ]
                        .filter(Boolean)
                        .join(' · ') || 'Consultá medios de pago en el local.'}
                    </Text>
                  </>
                )}
                {r?.fuente && <Btn alt t="Fuente de la oferta" fn={() => Linking.openURL(r.fuente)} />}
                {user && !detail.interesado && (
                  <Btn
                    t="Me interesa"
                    fn={() =>
                      run(async () => {
                        await call('evento', { promo: p.id, tipo: 'interes' });
                        show({ ...detail, interesado: true });
                      })
                    }
                  />
                )}
                {r && (
                  <>
                    <Text>
                      {r.tipo === 'cantidad'
                        ? r.lleva + '×' + r.paga
                        : r.valor + (r.tipo === 'pesos' ? ' ARS' : '%')}{' '}
                      · {r.inicio} al {r.fin} · {r.condiciones}
                    </Text>
                    <Text>
                      Mínimo {pesos(r.minimo)} · Tope por compra {r.tope ? pesos(r.tope) : 'sin límite'} ·
                      Incluye {r.incluidos} · Excluye {r.excluidos}
                    </Text>
                    {r.productos.map((x: any, i: number) => (
                      <View key={i} style={s.card}>
                        {pic(x.foto)}
                        <Text>
                          {x.nombre} · {x.disponible ? pesos(x.precio) : 'Agotado'}
                        </Text>
                      </View>
                    ))}
                    {r.canjeable && (
                      <>
                        <Text>
                          Exclusiva · Cupo {code?.cupo ?? 'sin informar'} · Tope restante{' '}
                          {code?.restante != null ? pesos(code.restante) : 'sin informar'}
                        </Text>
                        {code?.token ? (
                          <View style={s.card}>
                            <QRCode value={code.url} size={210} quietZone={15} />
                            <Text style={s.h}>{code.pin}</Text>
                            <Text>Válido 2 minutos · Vence {new Date(code.vence).toLocaleTimeString()}</Text>
                          </View>
                        ) : (
                          <Btn
                            t={user ? 'Generar QR de 2 minutos' : 'Ingresar para canjear'}
                            fn={() =>
                              user
                                ? run(async () =>
                                    qr(
                                      await call('emitir', {
                                        promo: p.id,
                                        desde: detail.feed ? 'descubrir' : undefined,
                                      }),
                                    ),
                                  )
                                : (close(), go('Perfil'))
                            }
                          />
                        )}
                      </>
                    )}
                  </>
                )}
                <Btn
                  t={favorites.includes(p.id) ? 'Quitar de guardados' : 'Guardar'}
                  fn={() =>
                    run(async () => {
                      await api('favorites', {
                        promo_id: p.id,
                        descubrir: !!detail.feed,
                        action: favorites.includes(p.id) ? 'remove' : 'add',
                      });
                      await refresh();
                    })
                  }
                />
                <Btn
                  t={detail.seguido ? 'Dejar de seguir' : 'Seguir comercio'}
                  fn={() =>
                    run(async () => {
                      await call('seguir', { comercio: p.seller.id, seguir: !detail.seguido });
                      show({ ...detail, seguido: !detail.seguido });
                    })
                  }
                />
                <Btn
                  t="Compartir"
                  alt
                  fn={() => Share.share({ message: p.title + ' ' + base + '/oferta?id=' + p.id })}
                />
                {!p.seller.online &&
                  (detail.sucursales.length ? detail.sucursales : [p.seller]).map((x: any) => (
                    <Btn
                      key={x.id}
                      t={'Cómo llegar · ' + (x.direccion || x.address)}
                      alt
                      fn={() => {
                        (detail.feed
                          ? api('descubrir', { promo: p.id, tipo: 'ruta' })
                          : call('evento', { promo: p.id, tipo: 'ruta' })
                        ).catch(() => {});
                        Linking.openURL(
                          'https://www.google.com/maps/dir/?api=1&destination=' +
                            encodeURIComponent(x.lat ? x.lat + ',' + x.lon : x.address + ' ' + p.seller.city),
                        );
                      }}
                    />
                  ))}
              </>
            )}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </>
  );
}

function Comercio({ run }: { run: (fn: () => Promise<unknown>) => Promise<void> }) {
  const [metrics, stats] = useState<any>();
  const [receipt, confirm] = useState('');
  const [permiso, pedir] = useCameraPermissions();
  const [scan, camera] = useState(false),
    [codigo, code] = useState(''),
    [compra, amount] = useState(''),
    [unidades, units] = useState('1'),
    [sucursal, branch] = useState(''),
    [q, quote] = useState<any>();
  const [seller, set] = useState<any>(),
    [cats, categories] = useState<any[]>([]),
    [locales, shops] = useState<any[]>([]);
  const [nombre, title] = useState(''),
    [foto, image] = useState(''),
    [id_categoria, select] = useState(''),
    [precio, price] = useState(''),
    [antes, original] = useState(''),
    [dia, date] = useState(''),
    [id, draft] = useState('');
  async function load() {
    shops(await api('plataforma/sucursales'));
    set(await api('seller/promos').catch(() => ({ promos: [] })));
    categories(await api('categories'));
  }
  useEffect(() => {
    run(load);
  }, []);
  async function subir() {
    const result = await Picker.launchImageLibraryAsync({ quality: 0.75 });
    if (result.canceled) return;
    const file = result.assets[0],
      body = await (await fetch(file.uri)).arrayBuffer();
    if (body.byteLength > 5242880 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.mimeType || ''))
      throw Error('Elegí JPEG, PNG o WebP hasta 5 MB');
    const bucket = supa.storage.from('promo-images');
    const { error, data } = await bucket.upload(
      'promos/' + seller.seller.id + '-' + Date.now() + '.' + file.mimeType!.split('/')[1],
      body,
      { contentType: file.mimeType },
    );
    if (error) throw error;
    image(bucket.getPublicUrl(data.path).data.publicUrl);
  }
  async function guardar(publicar = false) {
    if (!nombre || !foto || !id_categoria || !(money(antes) > money(precio) && money(precio) > 0))
      throw Error('Revisá título, imagen, categoría y precios');
    const promo_id = id || (await api('seller/promos', { nombre })).promo.id;
    draft(promo_id);
    await api(
      'seller/promos/' + promo_id,
      { nombre, precio: money(precio), precio_anterior: money(antes), id_categoria, image_url: foto },
      'PATCH',
    );
    if (publicar) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) throw Error('Indicá una fecha AAAA-MM-DD');
      await api('checkout/activate-free', {
        items: [
          {
            promo_id,
            duration: '1d',
            blocks: [{ duration: '1d', startDate: dia, dates: [dia] }],
            highlight_home: false,
            highlight_instagram: false,
            highlight_home_dates: [],
            highlight_instagram_dates: [],
          },
        ],
      });
    }
    draft('');
    title('');
    image('');
    original('');
    price('');
    await load();
    Alert.alert(publicar ? 'Publicación confirmada' : 'Borrador guardado');
  }
  if (!seller) return <Text>Ingresá con una cuenta comercial.</Text>;
  return (
    <>
      <Text style={s.h}>{seller.seller?.business_name || 'Caja de sucursal'}</Text>
      <View style={s.card}>
        <Text style={s.title}>Validar en caja</Text>
        <Btn
          alt
          t={scan ? 'Cerrar cámara' : 'Escanear QR'}
          fn={() =>
            run(async () => {
              if (scan) return camera(false);
              if (permiso?.granted || (await pedir()).granted) camera(true);
            })
          }
        />
        {scan && (
          <CameraView
            style={{ height: 270 }}
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={({ data }) => {
              const token = data.split('#').pop();
              if (token && /^[a-f0-9]{64}$/.test(token)) {
                code(token);
                quote(null);
                camera(false);
              }
            }}
          />
        )}
        {!!receipt && (
          <Pressable style={s.row} onPress={() => confirm('')}>
            <Image source={require('./logo.png')} style={{ width: 42, height: 42 }} />
            <Text style={{ flex: 1 }}>Canje confirmado · {receipt}</Text>
          </Pressable>
        )}
        <Field
          label="Código"
          value={codigo}
          on={(v) => {
            quote(null);
            code(v);
          }}
        />
        <Field
          label="Compra elegible"
          number
          value={compra}
          on={(v) => {
            quote(null);
            amount(v);
          }}
        />
        <Field
          label="Unidades de igual valor"
          number
          value={unidades}
          on={(v) => {
            quote(null);
            units(v);
          }}
        />
        {[{ id: '', direccion: 'Casa central' }, ...locales].map((l) => (
          <Btn
            key={l.id}
            t={l.direccion}
            alt={l.id !== sucursal}
            fn={() => {
              branch(l.id);
              quote(null);
            }}
          />
        ))}
        {q && (
          <Text>
            {q.nombre} · {q.reglas.condiciones} · {pesos(q.compra)} − {pesos(q.ahorro)} = {pesos(q.total)} ·
            Comisión {pesos(q.comision)}
          </Text>
        )}
        <Btn
          t={q ? 'Confirmo que apliqué el descuento' : 'Calcular'}
          fn={() =>
            run(async () => {
              const x = await call(q ? 'confirmar' : 'cotizar', {
                codigo,
                compra: money(compra),
                unidades: Number(unidades),
                sucursal,
                ahorro: q?.ahorro,
                cotizacion: q?.cotizacion,
                comision: q?.comision,
              });
              if (x.recibo) {
                confirm(x.recibo);
                Alert.alert('Canje confirmado', x.recibo);
                quote(null);
                amount('');
                code('');
              } else quote(x);
            })
          }
        />
      </View>
      {seller.seller && (
        <View style={s.card}>
          <Btn t="Métricas de Descubrir" alt fn={() => run(async () => stats(await call('metricas')))} />
          {metrics?.descubrir &&
            [
              { nombre: 'Total', id: 'total', descubrir: metrics.descubrir },
              ...metrics.promos.filter((x: any) => x.descubrir),
            ].map((p: any) => (
              <View key={p.id}>
                <Text style={s.title}>{p.nombre}</Text>
                {Object.entries(p.descubrir).map(([k, v]) => (
                  <Text key={k}>
                    {k} · {k === 'Comisiones' ? pesos(Number(v)) : String(v)}
                  </Text>
                ))}
              </View>
            ))}
        </View>
      )}
      {seller.seller && (
        <View style={s.card}>
          <Text style={s.title}>Nueva oferta pública</Text>
          <Field label="Producto" value={nombre} on={title} />
          {pic(foto)}
          <Btn alt t="Elegir foto" fn={() => run(subir)} />
          <View style={s.row}>
            {cats.map((c) => (
              <Btn key={c.id} alt={c.id !== id_categoria} t={c.nombre} fn={() => select(c.id)} />
            ))}
          </View>
          <Field label="Antes" number value={antes} on={original} />
          <Field label="Ahora" number value={precio} on={price} />
          <Btn t="Guardar borrador" fn={() => run(() => guardar())} />
          <Field label="Publicar un día (AAAA-MM-DD)" value={dia} on={date} />
          <Btn t="Publicar gratis" fn={() => run(() => guardar(true))} />
        </View>
      )}
      {seller.promos.map((p: any) => (
        <Text key={p.id}>
          {p.nombre} · {p.estado}
        </Text>
      ))}
    </>
  );
}
