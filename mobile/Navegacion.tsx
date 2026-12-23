import React, { useRef, useEffect } from 'react';
import { Animated, Image, View, Text, Pressable, AccessibilityInfo } from 'react-native';
import Svg, { Path } from 'react-native-svg';
const paths: Record<string, string> = {
  home: 'M3 11 12 3l9 8M5 10v10h5v-5h4v5h5V10',
  heart:
    'M20.8 4.7a5.5 5.5 0 0 0-7.8 0l-1 1-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1 7.8 7.5 7.8-7.5 1-1a5.5 5.5 0 0 0 0-7.8Z',
  ticket: 'M3 5h18v4a3 3 0 0 0 0 6v4H3v-4a3 3 0 0 0 0-6V5Zm12 0v2m0 4v2m0 4v2',
  user: 'M20 21v-2a5 5 0 0 0-5-5H9a5 5 0 0 0-5 5v2m12-14a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  pin: 'M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Zm-5 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  share: 'M12 15V3m-4 4 4-4 4 4M5 12v8h14v-8',
  store: 'M4 10v10h16V10M3 10l2-6h14l2 6c-1 3-4 3-6 0-1 3-5 3-6 0-2 3-5 3-6 0Zm7 10v-5h4v5',
  bookmark: 'M5 3h14v18l-7-5-7 5V3Z',
  more: 'M5 12h.1M12 12h.1M19 12h.1',
};
export function Icon({
  name,
  color = '#25222a',
  fill = false,
}: {
  name: string;
  color?: string;
  fill?: boolean;
}) {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24">
      <Path
        d={paths[name]}
        fill={fill ? color : 'none'}
        stroke={color}
        strokeWidth={name === 'more' ? 3 : 1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
const tabs = [
  ['Inicio', 'home'],
  ['Cupones', 'ticket'],
  ['Promos', ''],
  ['Favoritos', 'heart'],
  ['Perfil', 'user'],
];
export function Navegacion({ tab, go }: { tab: string; go: (t: string) => void }) {
  const scale = useRef(new Animated.Value(1)).current;
  const reduced = useRef(true);
  function spring(toValue: number) {
    if (!reduced.current)
      Animated.spring(scale, { toValue, useNativeDriver: true, speed: 25, bounciness: 6 }).start();
  }
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then((x) => {
      reduced.current = x;
      if (!x) {
        scale.setValue(0.7);
        spring(1);
      }
    });
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (x) => {
      reduced.current = x;
      scale.setValue(1);
    });
    return () => sub.remove();
  }, []);
  return (
    <View style={{ flexDirection: 'row', height: 64, backgroundColor: 'white', paddingHorizontal: 4 }}>
      {tabs.map(([t, icon]) => {
        const active = tab === t;
        const color = active || !icon ? '#ce1029' : '#525467';
        return (
          <Pressable
            key={t}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={t}
            onPressIn={() => !icon && spring(0.86)}
            onPressOut={() => !icon && spring(1)}
            onPress={() => go(t)}
            style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 5 }}
          >
            {icon ? (
              <Icon name={icon} color={color} />
            ) : (
              <View style={{ height: 22, alignItems: 'center' }}>
                <Animated.View
                  style={{
                    transform: [{ scale }],
                    position: 'absolute',
                    bottom: 0,
                    width: 56,
                    height: 56,
                    borderRadius: 28,
                    backgroundColor: '#e7102e',
                    borderWidth: 4,
                    borderColor: 'white',
                    alignItems: 'center',
                    justifyContent: 'center',
                    elevation: 7,
                    shadowColor: '#960d2b',
                    shadowOffset: { width: 0, height: 4 },
                    shadowRadius: 5,
                    shadowOpacity: 0.25,
                  }}
                >
                  <Image source={require('./logo.png')} style={{ width: 39, height: 39 }} />
                </Animated.View>
              </View>
            )}
            <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 12, fontWeight: '800', color }}>
              {t}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
