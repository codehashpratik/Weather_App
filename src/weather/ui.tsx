import React, {useEffect, useRef, useState} from 'react';
import {
  AccessibilityInfo,
  Image,
  Animated,
  AppState,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import {conditions, daytime, Forecast, temperature} from './api';

export const colors = {
  background: '#101A27',
  panel: '#1D2C3F',
  ink: '#F4F8FF',
  muted: '#B9C9D9',
  accent: '#92EDD5',
  border: '#344A60',
};

export function Button({
  label,
  onPress,
  selected,
}: {
  label: string;
  onPress: () => void;
  selected?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={selected === undefined ? undefined : {selected}}
      onPress={onPress}
      style={({pressed}) => [
        styles.button,
        selected && styles.selected,
        pressed && styles.pressed,
      ]}>
      <Text style={[styles.buttonText, selected && styles.selectedText]}>
        {label}
      </Text>
    </Pressable>
  );
}

export function useReducedMotion() {
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then(value => {
        if (active) {
          setReduced(value);
        }
      })
      .catch(() => undefined);
    const listener = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      setReduced,
    );
    return () => {
      active = false;
      listener.remove();
    };
  }, []);
  return reduced;
}

function sky(code: number, day: number) {
  if (!day) {
    return ['#20254D', '#101A27'];
  }
  if (code <= 2) {
    return ['#225A83', '#15263C'];
  }
  if (code >= 95) {
    return ['#49365D', '#1E2238'];
  }
  if (code >= 51) {
    return ['#254960', '#142637'];
  }
  return ['#3A566A', '#1F2B3C'];
}

const rainStreaks = [
  {right: 22, top: 12},
  {right: 54, top: 36},
  {right: 86, top: 18},
  {right: 110, top: 68},
  {right: 38, top: 90},
  {right: 74, top: 108},
  {right: 12, top: 138},
  {right: 111, top: 125},
  {right: 58, top: 158},
];

export function WeatherHero({
  forecast,
  name,
  region,
  fahrenheit,
}: {
  forecast: Forecast;
  region?: string;
  name: string;
  fahrenheit: boolean;
}) {
  const reduced = useReducedMotion();
  const opacity = useRef(new Animated.Value(1)).current;
  const current = forecast.current;
  const condition = conditions(current.weather_code);
  const wet =
    condition === 'Rain' ||
    condition === 'Thunderstorms' ||
    condition === 'Snow';
  const snow = condition === 'Snow';

  const drift = useRef(new Animated.Value(0)).current;
  const [foreground, setForeground] = useState(
    AppState.currentState === 'active',
  );
  useEffect(() => {
    const listener = AppState.addEventListener('change', state =>
      setForeground(state === 'active'),
    );
    return () => listener.remove();
  }, []);
  useEffect(() => {
    if (!foreground || reduced) {
      drift.setValue(0);
      return;
    }
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(drift, {
          toValue: 1,
          duration: 5600,
          useNativeDriver: true,
        }),
        Animated.timing(drift, {
          toValue: 0,
          duration: 5600,
          useNativeDriver: true,
        }),
      ]),
    );
    animation.start();
    return () => animation.stop();
  }, [drift, foreground, reduced]);
  useEffect(() => {
    if (reduced) {
      opacity.setValue(1);
      return;
    }
    opacity.setValue(0.55);
    const transition = Animated.timing(opacity, {
      toValue: 1,
      duration: 350,
      useNativeDriver: true,
    });
    transition.start();
    return () => transition.stop();
  }, [name, current.weather_code, current.is_day, reduced, opacity]);
  return (
    <Animated.View style={[styles.hero, {opacity}]}>
      <LinearGradient
        colors={sky(current.weather_code, current.is_day)}
        start={{x: 0, y: 0}}
        end={{x: 1, y: 1}}
        style={styles.heroGradient}>
        <View pointerEvents="none" style={styles.orbitOuter} />
        <Animated.View
          pointerEvents="none"
          style={[
            styles.orbitInner,
            !current.is_day && styles.moon,
            {
              transform: [
                {
                  translateX: drift.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, -24],
                  }),
                },
              ],
            },
          ]}
        />
        {wet && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.particles,
              {
                transform: [
                  {
                    translateY: drift.interpolate({
                      inputRange: [0, 1],
                      outputRange: [-15, 22],
                    }),
                  },
                ],
              },
            ]}>
            {rainStreaks.map(position => (
              <View
                key={position.right}
                style={[styles.streak, position, snow && styles.flake]}
              />
            ))}
          </Animated.View>
        )}
        <Image
          accessible={false}
          resizeMode="contain"
          style={styles.weatherIcon}
          source={
            wet
              ? require('../assets/icons/rainy.png')
              : current.weather_code > 1 || !current.is_day
              ? require('../assets/icons/cloudy.png')
              : require('../assets/icons/sunny.png')
          }
        />
        <Text accessibilityRole="header" style={styles.city}>
          {name}
        </Text>
        {region ? <Text style={styles.muted}>{region}</Text> : null}
        <Text style={styles.temperature}>
          {temperature(current.temperature_2m, fahrenheit)}
        </Text>
        <Text style={styles.condition}>{condition}</Text>
        <Text style={styles.muted}>
          Feels like {temperature(current.apparent_temperature, fahrenheit)}
        </Text>
        <Text style={styles.muted}>
          High {temperature(forecast.daily.temperature_2m_max[0], fahrenheit)}
          {'   '}Low{' '}
          {temperature(forecast.daily.temperature_2m_min[0], fahrenheit)}
        </Text>
      </LinearGradient>
    </Animated.View>
  );
}

const modes = ['Temperature', 'Rain', 'Wind'] as const;
type Mode = (typeof modes)[number];

export function Timeline({
  forecast,
  fahrenheit,
  day,
}: {
  forecast: Forecast;
  fahrenheit: boolean;
  day: string | null;
}) {
  const [mode, setMode] = useState<Mode>('Temperature');
  const [cursor, setCursor] = useState(0);
  const chart = useRef<React.ComponentRef<typeof View>>(null);
  const frame = useRef({left: 0, width: 0});
  const touch = useRef({x: 0, y: 0});
  const hourly = forecast.hourly;
  const start = Math.max(
    0,
    hourly.time.findIndex(time =>
      day ? time.startsWith(day) : time >= forecast.current.time,
    ),
  );
  const count = Math.min(24, hourly.time.length - start);
  const selected = Math.min(cursor, count - 1);
  const index = start + selected;
  const values =
    mode === 'Rain'
      ? hourly.precipitation_probability
      : mode === 'Wind'
      ? hourly.wind_speed_10m
      : hourly.temperature_2m;
  const window = values.slice(start, start + count);
  const numbers = window.filter((value): value is number => value !== null);
  const low = Math.min(0, ...numbers);
  const range = Math.max(1, Math.max(0, ...numbers) - low);
  const format = (value: number | null) => {
    if (value == null) {
      return '—';
    }
    if (mode === 'Temperature') {
      return temperature(value, fahrenheit);
    }
    return mode === 'Rain'
      ? `${value}%`
      : `${Math.round(fahrenheit ? value / 1.609344 : value)} ${
          fahrenheit ? 'mph' : 'km/h'
        }`;
  };

  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.heading}>
        {day ? `Hourly · ${day.slice(5)}` : 'Next 24 hours'}
      </Text>
      <View style={styles.row}>
        {modes.map(item => (
          <Button
            key={item}
            label={item}
            selected={mode === item}
            onPress={() => setMode(item)}
          />
        ))}
      </View>
      <Text style={styles.reading}>
        {daytime(hourly.time[index])} · {format(values[index])}
      </Text>
      <Text style={styles.muted}>
        Rain chance {hourly.precipitation_probability[index] ?? '—'}% ·{' '}
        {hourly.precipitation[index] ?? '—'} mm
      </Text>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={`${mode} by hour`}
        accessibilityValue={{
          text: `${daytime(hourly.time[index])}, ${format(values[index])}`,
        }}
        accessibilityActions={[{name: 'increment'}, {name: 'decrement'}]}
        onAccessibilityAction={event =>
          setCursor(
            Math.max(
              0,
              Math.min(
                count - 1,
                selected +
                  (event.nativeEvent.actionName === 'increment' ? 1 : -1),
              ),
            ),
          )
        }
        ref={chart}
        onTouchStart={event => {
          const {pageX, pageY} = event.nativeEvent;
          touch.current = {x: pageX, y: pageY};
          chart.current?.measure((_x, _y, width, _height, left) => {
            frame.current = {left, width};
          });
        }}
        onMoveShouldSetResponderCapture={event => {
          const {pageX, pageY} = event.nativeEvent;
          return (
            Math.abs(pageX - touch.current.x) >
            Math.max(6, Math.abs(pageY - touch.current.y))
          );
        }}
        onResponderMove={event => {
          const {left, width} = frame.current;
          if (width > 0) {
            setCursor(
              Math.max(
                0,
                Math.min(
                  count - 1,
                  Math.floor(
                    ((event.nativeEvent.pageX - left) * count) / width,
                  ),
                ),
              ),
            );
          }
        }}
        style={styles.chart}>
        {window.map((value, offset) => {
          const height = value == null ? 3 : 10 + 56 * ((value - low) / range);
          return (
            <Pressable
              key={hourly.time[start + offset]}
              onPress={() => setCursor(offset)}
              style={styles.barTap}
              accessible={false}>
              <View
                style={[
                  styles.bar,
                  {height},
                  offset === selected && styles.activeBar,
                ]}
              />
            </Pressable>
          );
        })}
      </View>
      <View style={styles.spaceBetween}>
        <Text style={styles.muted}>{daytime(hourly.time[start])}</Text>
        <Text style={styles.muted}>
          {daytime(hourly.time[start + count - 1])}
        </Text>
      </View>
    </View>
  );
}

export const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: colors.background},
  page: {
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
    padding: 18,
    gap: 16,
  },
  hero: {
    overflow: 'hidden',
    borderRadius: 28,
    borderColor: colors.border,
    borderWidth: 1,
  },
  heroGradient: {gap: 7, padding: 25, minHeight: 246, overflow: 'hidden'},
  orbitOuter: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
    right: -44,
    top: -60,
    borderWidth: 1,
    borderColor: '#FFFFFF38',
  },
  orbitInner: {
    position: 'absolute',
    width: 132,
    height: 132,
    borderRadius: 66,
    right: -3,
    top: -12,
    backgroundColor: '#FFFFFF24',
  },
  moon: {backgroundColor: '#C9CFFF42'},
  particles: {...StyleSheet.absoluteFill},
  streak: {
    position: 'absolute',
    width: 2,
    height: 22,
    borderRadius: 2,
    backgroundColor: '#BBE7FF7A',
    transform: [{rotate: '14deg'}],
  },
  flake: {width: 6, height: 6, borderRadius: 3, backgroundColor: '#FFFFFFB3'},

  city: {fontSize: 24, color: colors.ink, fontWeight: '700'},
  temperature: {
    fontSize: 72,
    color: colors.ink,
    fontWeight: '200',
    fontVariant: ['tabular-nums'],
  },
  condition: {fontSize: 20, color: colors.ink, fontWeight: '600'},
  heading: {fontSize: 19, color: colors.ink, fontWeight: '700'},
  reading: {
    fontSize: 23,
    color: colors.ink,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  muted: {color: colors.muted, fontSize: 14, lineHeight: 21},
  body: {color: colors.ink, fontSize: 16},
  card: {
    backgroundColor: colors.panel,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 20,
    padding: 16,
    gap: 10,
  },
  hourCell: {
    padding: 8,
    minWidth: 56,
    borderRadius: 10,
    backgroundColor: colors.background,
  },
  row: {flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center'},
  spaceBetween: {
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  button: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 11,
    minHeight: 44,
    justifyContent: 'center',
  },
  selected: {backgroundColor: colors.accent, borderColor: colors.accent},
  pressed: {opacity: 0.62},
  buttonText: {color: colors.ink, fontWeight: '600'},
  selectedText: {color: colors.background},
  chart: {height: 75, flexDirection: 'row', gap: 3, alignItems: 'stretch'},
  barTap: {flex: 1, justifyContent: 'flex-end'},
  bar: {borderRadius: 4, backgroundColor: '#688CA8'},
  activeBar: {backgroundColor: colors.accent},
  input: {
    color: colors.ink,
    backgroundColor: colors.panel,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 15,
    padding: 14,
    fontSize: 16,
  },
  placeDetails: {flex: 1},
  divider: {
    borderBottomWidth: 1,
    borderColor: colors.border,
    paddingVertical: 10,
  },
  weatherIcon: {
    position: 'absolute',
    top: 22,
    right: 22,
    width: 64,
    height: 64,
  },
  navItem: {
    flex: 1,
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
  },
  navActive: {backgroundColor: colors.panel},
  navIcon: {fontSize: 22, color: colors.muted},
  navLabel: {fontSize: 13, color: colors.muted},
  navHighlight: {color: colors.accent},
  toolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    padding: 10,
    borderTopWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
});

export function Page({children}: React.PropsWithChildren) {
  return <SafeAreaView style={styles.root}>{children}</SafeAreaView>;
}

type Tab = 'Today' | 'Places' | 'Settings';
const tabs: {name: Tab; icon: string}[] = [
  {name: 'Today', icon: '☀'},
  {name: 'Places', icon: '⌖'},
  {name: 'Settings', icon: '⚙'},
];
export function BottomBar({
  active,
  select,
}: {
  active: Tab;
  select: (tab: Tab) => void;
}) {
  return (
    <View style={styles.toolbar}>
      {tabs.map(({name, icon}) => (
        <Pressable
          key={name}
          accessibilityRole="tab"
          accessibilityLabel={name}
          accessibilityState={{selected: active === name}}
          style={[styles.navItem, active === name && styles.navActive]}
          onPress={() => {
            if (active !== name) {
              select(name);
            }
          }}>
          <Text
            style={[styles.navIcon, active === name && styles.navHighlight]}>
            {icon}
          </Text>
          <Text
            style={[styles.navLabel, active === name && styles.navHighlight]}>
            {name}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
