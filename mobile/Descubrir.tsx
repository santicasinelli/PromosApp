import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  Image,
  FlatList,
  Pressable,
  Animated,
  StyleSheet,
  Alert,
  Share,
  Linking,
  AppState,
  AccessibilityInfo,
} from 'react-native';
import * as Location from 'expo-location';
import * as SecureStore from 'expo-secure-store';
import { randomUUID } from 'expo-crypto';
import { LinearGradient } from 'expo-linear-gradient';
import { useVideoPlayer, VideoView } from 'expo-video';
import { api, base } from './client';
import { Icon } from './Navegacion';

type Product = {
  nombre: string;
  descripcion: string;
  antes: number;
  precio: number;
  foto: string;
  disponible: boolean;
};
type Post = {
  id: string;
  key: string;
  title: string;
  description?: string;
  image_url?: string;
  original_price?: number;
  promo_price?: number;
  offer_label?: string;
  vence?: string;
  gustada?: boolean;
  distance_m?: number;
  sucursal?: string;
  verificado?: boolean;
  banco?: string;
  filtros?: string[];
  seller: {
    id: string;
    business_name: string;
    logo_url?: string;
    address?: string;
    online?: boolean;
    city: string;
    campania?: {
      tipo: string;
      valor: number;
      lleva: number;
      paga: number;
      canjeable?: boolean;
      fuente?: string;
      video?: string;
      productos?: Product[];
    };
  };
};
type Props = {
  user: string;
  city: string;
  geo?: Location.LocationObjectCoords;
  locate: (g: Location.LocationObjectCoords) => void;
  focus: string;
  open: (p: Post) => void;
  favorites: string[];
  save: (id: string) => Promise<void>;
  paused: boolean;
};
const labels = { vos: 'Para vos', cerca: 'Cerca tuyo', hoy: 'Terminan hoy' };
type Mode = keyof typeof labels;
const modes = Object.keys(labels) as Mode[];
const uri = (v: string) => (v.startsWith('/') ? base + v : v);
const money = (v: number) => '$' + v.toLocaleString('es-AR', { maximumFractionDigits: 2 });
const signal = (promo: string, tipo: string, extra = {}) =>
  api('descubrir', { promo, tipo, ...extra }).catch(() => {});
const link = (id: string) => base + '/descubrir?id=' + id;
const red = '#da1028';
const styles = StyleSheet.create({
  stage: { flex: 1, backgroundColor: '#101014' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28, gap: 14 },
  tabs: {
    position: 'absolute',
    alignSelf: 'center',
    top: 9,
    flexDirection: 'row',
    borderRadius: 30,
    backgroundColor: '#181720c9',
    padding: 4,
    maxWidth: '98%',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pill: { borderRadius: 22, paddingHorizontal: 11, minHeight: 38, justifyContent: 'center', flexShrink: 1 },
  light: { color: 'white', fontSize: 13, fontWeight: '600' },
  bold: { color: 'white', fontWeight: '800', fontSize: 16 },
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 26,
    backgroundColor: 'white',
    width: 44,
    height: 44,
  },
  cta: {
    position: 'absolute',
    bottom: 27,
    left: 16,
    right: 16,
    backgroundColor: 'white',
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatar: {
    height: 40,
    width: 40,
    backgroundColor: '#fff1f2',
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
function Video({ url, auto }: { url: string; auto: boolean }) {
  const [pause, stop] = useState(!auto),
    [muted, mute] = useState(true),
    [error, fail] = useState(false);
  const player = useVideoPlayer(url, (x) => {
    x.loop = true;
    x.muted = true;
  });
  useEffect(() => {
    const sub = player.addListener('statusChange', ({ status }) => {
      if (status === 'error') fail(true);
    });
    return () => sub.remove();
  }, [player]);
  useEffect(() => {
    player.muted = muted;
    if (pause) player.pause();
    else player.play();
  }, [player, pause, muted]);
  if (error) return null;
  return (
    <>
      <VideoView
        player={player}
        style={StyleSheet.absoluteFill}
        nativeControls={false}
        contentFit="cover"
        surfaceType="textureView"
      />
      <View style={[styles.row, { position: 'absolute', right: 12, top: 64 }]}>
        <Pressable
          accessibilityRole="button"
          style={[styles.pill, { backgroundColor: '#14151bd9' }]}
          onPress={() => stop(!pause)}
        >
          <Text style={styles.light}>{pause ? 'Reproducir' : 'Pausar'}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          style={[styles.pill, { backgroundColor: '#14151bd9' }]}
          onPress={() => mute(!muted)}
        >
          <Text style={styles.light}>{muted ? 'Sonido' : 'Silenciar'}</Text>
        </Pressable>
      </View>
    </>
  );
}
function Time({ end }: { end?: string }) {
  const [now, set] = useState(Date.now);
  useEffect(() => {
    const t = setInterval(() => set(Date.now()), 15000);
    return () => clearInterval(t);
  }, []);
  if (!end) return null;
  const m = Math.ceil((Date.parse(end) - now) / 60000);
  return (
    <Text style={styles.light}>
      {m <= 0
        ? 'Finalizada'
        : m < 180
          ? 'Quedan ' + m + ' min'
          : 'Hasta ' +
            new Date(Date.parse(end) - 1).toLocaleDateString('es-AR', {
              timeZone: 'America/Argentina/Buenos_Aires',
              day: 'numeric',
              month: 'short',
            })}
    </Text>
  );
}
type CardProps = {
  p: Post;
  height: number;
  active: boolean;
  liked: boolean;
  saved: boolean;
  reduced: boolean;
  like: (only: boolean) => void;
  save: () => void;
  open: () => void;
};
function Card({ p, height, active, liked, saved, reduced, like, save, open }: CardProps) {
  const [slide, set] = useState(0);
  const burst = useRef(new Animated.Value(0)).current,
    last = useRef(0);
  const s = p.seller,
    r = s.campania,
    exclusive = !!r?.canjeable,
    small = height < 570;
  const products = r?.productos?.filter((x) => x.disponible && x.foto) || [];
  const x = products[slide],
    title = x?.nombre || p.title,
    photo = x?.foto || p.image_url,
    price = x?.precio ?? p.promo_price,
    old = x?.antes ?? p.original_price;
  const saving = old != null && price != null && old > price ? old - price : 0;
  const label =
    r?.tipo === 'cantidad'
      ? r.lleva + '×' + r.paga
      : saving && old
        ? Math.round((100 * saving) / old) + '% OFF'
        : p.offer_label || (r?.valor ? r.valor + (r.tipo === 'pesos' ? ' ARS' : '% OFF') : 'Oferta');
  const where = [p.sucursal || s.address || s.business_name, s.city, 'Argentina'].join(', ');
  const distance =
    p.distance_m == null
      ? ''
      : p.distance_m < 1000
        ? ' · ' + Math.round(p.distance_m) + ' m'
        : ' · ' + (p.distance_m / 1000).toFixed(1) + ' km';
  const external = (url: string, event?: string) =>
    Linking.openURL(url)
      .then(() => {
        if (event) void signal(p.id, event);
      })
      .catch(() => Alert.alert('No se pudo abrir el enlace'));
  function tap() {
    const now = Date.now();
    if (now - last.current < 340) {
      last.current = 0;
      like(true);
      if (!reduced) {
        burst.setValue(0);
        Animated.sequence([
          Animated.timing(burst, { toValue: 1, duration: 160, useNativeDriver: true }),
          Animated.delay(340),
          Animated.timing(burst, { toValue: 0, duration: 220, useNativeDriver: true }),
        ]).start();
      }
    } else last.current = now;
  }
  function share() {
    const message = p.title + ' · ' + link(p.id);
    Alert.alert('Compartir oferta', p.title, [
      {
        text: 'WhatsApp',
        onPress: () => external('https://wa.me/?text=' + encodeURIComponent(message), 'compartir'),
      },
      {
        text: 'Compartir o copiar enlace',
        onPress: () =>
          Share.share({ message })
            .then((res) => {
              if (res.action === Share.sharedAction) void signal(p.id, 'compartir');
            })
            .catch(() => Alert.alert('No se pudo compartir')),
      },
      { text: 'Cancelar', style: 'cancel' },
    ]);
  }
  function action(name: string, label: string, fn: () => void, checked?: boolean) {
    const dim = small ? 39 : 44;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected: checked }}
        style={({ pressed }) => [styles.button, { height: dim, width: dim, opacity: pressed ? 0.7 : 1 }]}
        onPress={fn}
      >
        <Icon name={name} color={checked ? red : undefined} fill={checked} />
      </Pressable>
    );
  }
  return (
    <View style={{ height, backgroundColor: '#101014', overflow: 'hidden' }}>
      <View style={{ height: '78%' }}>
        <Image
          resizeMode="cover"
          style={StyleSheet.absoluteFill}
          source={photo ? { uri: uri(photo) } : require('./tandil.webp')}
        />
        {active && r?.video && !slide && <Video url={r.video} auto={!reduced} />}
      </View>
      <LinearGradient
        pointerEvents="none"
        colors={['#11111955', '#11111900', '#101014aa', '#101014']}
        locations={[0, 0.27, 0.54, 0.78]}
        style={StyleSheet.absoluteFill}
      />
      <Pressable
        accessible={false}
        onPress={tap}
        style={[StyleSheet.absoluteFill, { top: r?.video ? 108 : 54 }]}
      />
      <View
        pointerEvents="none"
        style={{ position: 'absolute', left: 16, top: 64, alignItems: 'flex-start', gap: 5, maxWidth: '65%' }}
      >
        <Text
          numberOfLines={1}
          style={[
            styles.bold,
            {
              backgroundColor: red,
              fontSize: small ? 19 : 25,
              paddingHorizontal: 14,
              paddingVertical: 6,
              borderRadius: 12,
            },
          ]}
        >
          {label}
        </Text>
        {(exclusive || r?.fuente) && (
          <Text
            style={{
              padding: 6,
              color: red,
              backgroundColor: 'white',
              borderRadius: 9,
              fontWeight: '800',
              fontSize: 12,
            }}
          >
            {exclusive ? 'Exclusiva de Promos' : 'Recopilada por Promos'}
          </Text>
        )}
      </View>
      {products.length > 1 && (
        <View
          style={[
            styles.row,
            {
              position: 'absolute',
              left: 16,
              top: small ? 125 : '32%',
              backgroundColor: '#181724bb',
              borderRadius: 30,
            },
          ]}
        >
          <Pressable
            accessibilityLabel="Producto anterior"
            style={styles.pill}
            onPress={() => set((slide + products.length - 1) % products.length)}
          >
            <Text style={styles.bold}>‹</Text>
          </Pressable>
          <Text style={styles.light}>
            {slide + 1} / {products.length}
          </Text>
          <Pressable
            accessibilityLabel="Producto siguiente"
            style={styles.pill}
            onPress={() => set((slide + 1) % products.length)}
          >
            <Text style={styles.bold}>›</Text>
          </Pressable>
        </View>
      )}
      <Animated.Image
        source={require('./logo.png')}
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: '32%',
          alignSelf: 'center',
          width: 95,
          height: 95,
          opacity: burst,
          transform: [{ scale: burst }],
        }}
      />
      <View
        pointerEvents="none"
        style={{ position: 'absolute', bottom: 88, left: 16, right: 67, gap: small ? 4 : 8 }}
      >
        <View style={styles.row}>
          {!small && (
            <View style={styles.avatar}>
              {s.logo_url ? (
                <Image style={StyleSheet.absoluteFill} source={{ uri: s.logo_url }} />
              ) : (
                <Text style={[styles.bold, { color: red }]}>{s.business_name[0]}</Text>
              )}
            </View>
          )}
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={styles.bold}>
              {s.business_name}
              {p.verificado ? ' ✓' : ''}
            </Text>
            <Text numberOfLines={1} style={styles.light}>
              {s.online ? 'Tienda online' : (p.sucursal || s.address || s.city) + distance}
            </Text>
          </View>
        </View>
        <Text
          numberOfLines={small ? 1 : 2}
          style={[styles.bold, { fontSize: small ? 20 : 26, letterSpacing: -0.8 }]}
        >
          {title}
        </Text>
        {!small && (
          <Text numberOfLines={2} style={styles.light}>
            {x?.descripcion || p.description}
          </Text>
        )}
        <View style={styles.row}>
          {price != null && (
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              style={[styles.bold, { fontSize: small ? 27 : 36, flexShrink: 1 }]}
            >
              {money(price)}
            </Text>
          )}
          {saving > 0 && (
            <Text style={[styles.light, { textDecorationLine: 'line-through' }]}>{money(old!)}</Text>
          )}
        </View>
        <View style={[styles.row, { flexWrap: 'wrap' }]}>
          {saving > 0 && (
            <Text
              style={{
                backgroundColor: '#fff1f2',
                color: red,
                fontSize: 12,
                fontWeight: '800',
                padding: 5,
                borderRadius: 7,
              }}
            >
              Ahorrás {money(saving)}
            </Text>
          )}
          <Time end={p.vence} />
        </View>
      </View>
      <View style={{ position: 'absolute', right: 12, bottom: 86, gap: small ? 4 : 10 }}>
        {action('heart', 'Me gusta', () => like(false), liked)}
        {action('bookmark', 'Guardar en favoritos', save, saved)}
        {action('share', 'Compartir', share)}
        {!s.online &&
          action('pin', 'Cómo llegar', () =>
            external(
              'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(where),
              'ruta',
            ),
          )}
        {action('store', 'Ver comercio', () => external(base + '/comercio/' + s.id, 'comercio'))}
        {action('more', 'Más opciones', () =>
          Alert.alert('Más opciones', title, [
            { text: 'Condiciones', onPress: open },
            { text: 'Compartir', onPress: share },
            { text: 'Cancelar', style: 'cancel' },
          ]),
        )}
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={open}
        style={[styles.cta, exclusive && { backgroundColor: red }]}
      >
        <Text style={[styles.bold, !exclusive && { color: '#17151c' }]}>
          {exclusive ? 'APLICAR CUPÓN' : 'Ver condiciones'}
        </Text>
      </Pressable>
    </View>
  );
}

export default function Descubrir(props: Props) {
  const { city, user, geo, locate, focus, paused } = props;
  const [height, measure] = useState(0),
    [mode, select] = useState<Mode>(),
    [rows, set] = useState<Post[]>([]),
    [active, index] = useState(0);
  const [error, msg] = useState(''),
    [busy, wait] = useState(false),
    [more, allow] = useState(true),
    [version, retry] = useState(0);
  const [likes, update] = useState<Record<string, boolean>>({}),
    [foreground, visible] = useState(AppState.currentState === 'active'),
    [reduced, reduce] = useState(true);
  const serial = useRef(0),
    lock = useRef(false),
    liking = useRef(false),
    cursor = useRef(null),
    first = useRef<string | null>(null);
  const storage = 'descubrir.' + (user || 'visita') + '.' + city.replace(/[^a-zA-Z0-9]/g, '');
  const needsGPS = mode === 'cerca' && !geo;
  const p = rows[active];
  const visit = useRef({ key: '', visita: '', duration: 0, seen: undefined as Promise<unknown> | undefined });
  useEffect(() => {
    let live = true;
    SecureStore.getItemAsync(storage)
      .then((m) => {
        if (live) select(!focus && modes.includes(m as Mode) ? (m as Mode) : 'vos');
      })
      .catch(() => select('vos'));
    AccessibilityInfo.isReduceMotionEnabled().then(reduce);
    const a = AppState.addEventListener('change', (s) => visible(s === 'active')),
      b = AccessibilityInfo.addEventListener('reduceMotionChanged', reduce);
    return () => {
      live = false;
      a.remove();
      b.remove();
    };
  }, []);
  useEffect(() => {
    if (!p || !mode || !foreground || paused) return;
    SecureStore.setItemAsync(storage + '.' + mode, p.id).catch(() => {});
    if (visit.current.key !== p.key)
      visit.current = { key: p.key, visita: randomUUID(), duration: 0, seen: undefined };
    const current = visit.current,
      t = Date.now(),
      visita = current.visita;
    const timer = setTimeout(
      () => {
        current.seen ??= signal(p.id, 'vista', { visita, tiempo: 800 });
      },
      Math.max(0, 800 - current.duration),
    );
    return () => {
      clearTimeout(timer);
      const tiempo = (current.duration = Math.max(0, Math.min(300000, current.duration + Date.now() - t)));
      current.seen?.then(() => signal(p.id, 'duracion', { visita, tiempo }));
    };
  }, [p?.key, foreground, paused]);
  const revalidated = useRef('');
  useEffect(() => {
    if (!foreground || paused || !p?.vence) return;
    const remaining = Date.parse(p.vence) - Date.now() + 5;
    if (!Number.isFinite(remaining) || remaining > 2147483647) return;
    if (remaining <= 0 && revalidated.current === p.id) return;
    const t = setTimeout(
      () => {
        revalidated.current = p.id;
        retry((x) => x + 1);
      },
      Math.max(0, remaining),
    );
    return () => clearTimeout(t);
  }, [p?.key, foreground, paused]);
  async function load(reset = false) {
    if (!mode || needsGPS || lock.current || (!reset && !more)) return;
    const current = serial.current;
    lock.current = true;
    wait(true);
    msg('');
    try {
      if (reset)
        first.current =
          focus && mode === 'vos' && version === 0
            ? focus
            : await SecureStore.getItemAsync(storage + '.' + mode).catch(() => null);
      if (current !== serial.current) return;
      const last = reset ? undefined : rows[rows.length - 1],
        round = !cursor.current;
      const data = await api('descubrir', {
        ciudad: city,
        modo: mode,
        coords: geo ? { lat: +geo.latitude.toFixed(3), lon: +geo.longitude.toFixed(3) } : null,
        cursor: cursor.current,
        foco: first.current,
        anterior: last?.seller.id,
      });
      if (current !== serial.current) return;
      if (data.ausente && focus && reset) Alert.alert('Esta oferta ya no está disponible');
      cursor.current = data.cursor;
      if (!data.cursor) first.current = null;
      const next: Post[] = data.items.map((x: Post) => ({ ...x, key: randomUUID() }));
      if (round && last && next[0]?.id === last.id) next.shift();
      allow(!!data.cursor || next.length > (reset ? 1 : 0));
      set((old) => (reset ? next : old.concat(next)));
    } catch (e: any) {
      if (current === serial.current) msg(e.message);
    } finally {
      if (current === serial.current) {
        lock.current = false;
        wait(false);
      }
    }
  }
  useEffect(() => {
    serial.current++;
    lock.current = false;
    cursor.current = null;
    set([]);
    index(0);
    msg('');
    wait(false);
    allow(true);
    if (mode) void load(true);
    return () => {
      serial.current++;
    };
  }, [mode, geo, version]);
  useEffect(() => {
    if (!busy && !error && more && p && active >= rows.length - 3) void load();
  }, [rows.length, active, busy, error, more]);
  async function gps() {
    wait(true);
    try {
      if (!(await Location.requestForegroundPermissionsAsync()).granted)
        throw Error('Sin permiso de ubicación. Podés seguir en Para vos.');
      locate((await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })).coords);
    } catch (e: any) {
      msg(e.message);
    } finally {
      wait(false);
    }
  }
  async function like(only: boolean) {
    if (!user) return Alert.alert('Ingresá desde Perfil para dar Me gusta');
    if (!p || liking.current) return;
    const before = likes[p.id] ?? !!p.gustada;
    if (before && only) return;
    liking.current = true;
    update({ ...likes, [p.id]: !before });
    try {
      await api('descubrir', { promo: p.id, tipo: before ? 'quitar' : 'gusta' });
    } catch (e: any) {
      update(likes);
      Alert.alert('Promos', e.message);
    } finally {
      liking.current = false;
    }
  }
  const list = useRef<FlatList<Post>>(null);
  const trimming = useRef(false);
  const onViewable = useRef(({ viewableItems }: { viewableItems: { index?: number | null }[] }) => {
    const i = viewableItems[0]?.index;
    if (i != null && !trimming.current) index(i);
  }).current;
  const visibility = useRef({ itemVisiblePercentThreshold: 65 }).current;
  useEffect(() => {
    if (rows.length > 52 && active > 32) {
      trimming.current = true;
      set(rows.slice(20));
      index(active - 20);
    }
  }, [active, rows.length]);
  useEffect(() => {
    if (trimming.current && active <= 32) {
      list.current?.scrollToOffset({ offset: active * height, animated: false });
      trimming.current = false;
    }
  }, [active]);
  return (
    <View style={styles.stage} onLayout={(e) => measure(e.nativeEvent.layout.height)}>
      {height > 0 && p ? (
        <FlatList
          ref={list}
          key={height}
          data={rows}
          initialScrollIndex={active}
          keyExtractor={(x) => x.key}
          pagingEnabled
          snapToInterval={height}
          decelerationRate="fast"
          disableIntervalMomentum
          showsVerticalScrollIndicator={false}
          windowSize={5}
          initialNumToRender={3}
          maxToRenderPerBatch={3}
          getItemLayout={(_, i) => ({ length: height, offset: i * height, index: i })}
          onViewableItemsChanged={onViewable}
          viewabilityConfig={visibility}
          onMomentumScrollEnd={(e) =>
            index(Math.min(rows.length - 1, Math.max(0, Math.round(e.nativeEvent.contentOffset.y / height))))
          }
          renderItem={({ item, index: i }) => (
            <Card
              p={item}
              height={height}
              active={active === i && foreground && !paused}
              reduced={reduced}
              liked={likes[item.id] ?? !!item.gustada}
              saved={props.favorites.includes(item.id)}
              like={(only) => active === i && like(only)}
              save={() => props.save(item.id)}
              open={() => props.open(item)}
            />
          )}
        />
      ) : (
        <View style={styles.center}>
          <Image source={require('./logo.png')} style={{ width: 90, height: 90 }} />
          <Text accessibilityLiveRegion="polite" style={styles.bold}>
            {busy
              ? 'Buscando ofertas…'
              : error || (needsGPS ? 'Explorá a 5 km a la redonda' : 'Sin ofertas disponibles en ' + city)}
          </Text>
        </View>
      )}
      {!busy && (error || !p) && (
        <Pressable
          style={[styles.cta, { bottom: 50 }]}
          onPress={() => (needsGPS ? gps() : retry((v) => v + 1))}
        >
          <Text style={{ fontWeight: '800' }}>{needsGPS ? 'Usar mi ubicación' : 'Volver a buscar'}</Text>
        </Pressable>
      )}
      <View style={styles.tabs}>
        {modes.map((m) => (
          <Pressable
            key={m}
            accessibilityRole="tab"
            accessibilityState={{ selected: mode === m }}
            style={[styles.pill, mode === m && { backgroundColor: 'white' }]}
            onPress={() => {
              select(m);
              SecureStore.setItemAsync(storage, m).catch(() => {});
            }}
          >
            <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.light, mode === m && { color: red }]}>
              {labels[m]}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
