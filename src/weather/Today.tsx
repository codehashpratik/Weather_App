import React, {useContext, useEffect, useState} from 'react';
import {
  ActivityIndicator,
  AppState,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import {NativeStackScreenProps} from '@react-navigation/native-stack';
import {
  AirQuality,
  cachedForecast,
  conditions,
  daytime,
  Forecast,
  loadAirQuality,
  loadForecast,
  Place,
  Snapshot,
  temperature,
} from './api';
import {PreferencesContext, Routes} from './preferences';
import {
  BottomBar,
  Button,
  colors,
  Page,
  styles,
  Timeline,
  WeatherHero,
} from './ui';

export function Today({navigation}: NativeStackScreenProps<Routes, 'Today'>) {
  const {
    preferences: {place, fahrenheit, saved},
    change,
  } = useContext(PreferencesContext);
  const [weather, setWeather] = useState<{id: number; snapshot: Snapshot}>();
  const [failed, setFailed] = useState<number>();
  const [loading, setLoading] = useState(true);
  const [revision, refresh] = useState(0);
  const [day, setDay] = useState<string | null>(null);
  const snapshot = weather?.id === place.id ? weather.snapshot : undefined;
  const error = failed === place.id;
  const isSaved = saved.some(item => item.id === place.id);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFailed(undefined);
    cachedForecast(place).then(result => {
      if (active && result) {
        setWeather(previous =>
          previous?.id === place.id &&
          previous.snapshot.updatedAt >= result.updatedAt
            ? previous
            : {id: place.id, snapshot: result},
        );
      }
    });
    loadForecast(place)
      .then(result => {
        if (active) {
          setWeather({id: place.id, snapshot: result});
        }
      })
      .catch(() => {
        if (active) {
          setFailed(place.id);
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [place, revision]);

  useEffect(() => setDay(null), [place.id]);

  useEffect(() => {
    const listener = AppState.addEventListener('change', state => {
      if (
        state === 'active' &&
        (!snapshot || Date.now() - snapshot.updatedAt > 15 * 60_000)
      ) {
        refresh(value => value + 1);
      }
    });
    return () => listener.remove();
  }, [snapshot]);

  return (
    <Page>
      <ScrollView
        contentContainerStyle={styles.page}
        refreshControl={
          <RefreshControl
            refreshing={loading && !!snapshot}
            onRefresh={() => refresh(value => value + 1)}
          />
        }>
        <View style={styles.spaceBetween}>
          <Text accessibilityRole="header" style={styles.heading}>
            Today
          </Text>
          <Button
            label="Change city"
            onPress={() => navigation.navigate('Places')}
          />
        </View>
        {snapshot ? (
          <>
            <WeatherHero
              forecast={snapshot.data}
              name={place.name}
              region={[place.admin1, place.country].filter(Boolean).join(' · ')}
              fahrenheit={fahrenheit}
            />
            <Text accessibilityLiveRegion="polite" style={styles.muted}>
              {error ? 'Showing saved forecast · ' : ''}Updated{' '}
              {new Date(snapshot.updatedAt).toLocaleString()}
            </Text>
            <View style={styles.row}>
              <Button
                label={isSaved ? 'Remove saved city' : 'Save city'}
                onPress={() =>
                  change(prefs => ({
                    ...prefs,
                    saved: isSaved
                      ? prefs.saved.filter(item => item.id !== place.id)
                      : [...prefs.saved, place],
                  }))
                }
              />
            </View>
            <Timeline
              key={`${place.id}-${day}`}
              forecast={snapshot.data}
              fahrenheit={fahrenheit}
              day={day}
            />
            <ForecastDetails
              forecast={snapshot.data}
              fahrenheit={fahrenheit}
              day={day}
              selectDay={setDay}
              place={place}
            />
          </>
        ) : (
          <View style={styles.card}>
            <Text style={styles.heading}>{place.name}</Text>
            {error ? (
              <>
                <Text accessibilityLiveRegion="polite" style={styles.muted}>
                  Forecast unavailable. Check your connection and try again.
                </Text>
                <Button
                  label="Retry forecast"
                  onPress={() => refresh(value => value + 1)}
                />
              </>
            ) : (
              <ActivityIndicator
                accessibilityLabel="Loading forecast"
                color={colors.accent}
              />
            )}
          </View>
        )}
      </ScrollView>
      <BottomBar
        active="Today"
        select={tab => navigation.navigate(tab, undefined, {pop: true})}
      />
    </Page>
  );
}

function ForecastDetails({
  forecast,
  fahrenheit,
  day,
  selectDay,
  place,
}: {
  forecast: Forecast;
  fahrenheit: boolean;
  day: string | null;
  selectDay: (value: string | null) => void;
  place: Place;
}) {
  const {daily, hourly, current} = forecast;
  const next = Math.max(
    0,
    hourly.time.findIndex(value => value >= current.time),
  );
  const rain = hourly.precipitation_probability.slice(next, next + 12);
  const lowest = rain
    .slice(0, -1)
    .reduce<{index: number; chance: number} | null>((best, a, index) => {
      const b = rain[index + 1];
      if (a == null || b == null) {
        return best;
      }
      const chance = Math.max(a, b);
      return !best || chance < best.chance ? {index, chance} : best;
    }, null);
  const visibility = hourly.visibility[next];
  const [aqi, setAqi] = useState<AirQuality | 'loading' | 'error'>();
  const [showAqi, setShowAqi] = useState(false);
  useEffect(() => {
    if (!showAqi) {
      return;
    }
    const controller = new AbortController();
    setAqi('loading');
    loadAirQuality(place, controller.signal)
      .then(value => {
        if (!controller.signal.aborted) {
          setAqi(value);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setAqi('error');
        }
      });
    return () => controller.abort();
  }, [place, showAqi]);

  const wind = (value: number) =>
    Number.isFinite(value)
      ? `${Math.round(fahrenheit ? value / 1.609344 : value)} ${
          fahrenheit ? 'mph' : 'km/h'
        }`
      : '—';
  return (
    <>
      {lowest && lowest.chance <= 30 && (
        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.heading}>
            Lowest rain chance
          </Text>
          <Text style={styles.body}>
            {daytime(hourly.time[next + lowest.index])} and{' '}
            {daytime(hourly.time[next + lowest.index + 1])}
          </Text>
          <Text style={styles.muted}>
            Up to {lowest.chance}% chance in these two forecast hours · local
            time
          </Text>
        </View>
      )}
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.heading}>
          Seven-day outlook
        </Text>
        {daily.time.map((date, index) => (
          <Pressable
            key={date}
            style={[styles.divider, styles.spaceBetween]}
            accessibilityRole="button"
            accessibilityState={{selected: date === day}}
            accessibilityHint="Changes the hourly forecast above"
            onPress={() => selectDay(day === date ? null : date)}>
            <View>
              <Text style={styles.body}>
                {index === 0 ? 'Today' : date.slice(5)}
                {day === date ? ' · Selected' : ''}
              </Text>
              <Text style={styles.muted}>
                {conditions(daily.weather_code[index])} · Rain{' '}
                {daily.precipitation_probability_max[index] ?? '—'}%
              </Text>
            </View>
            <Text style={styles.body}>
              {temperature(daily.temperature_2m_min[index], fahrenheit)} /{' '}
              {temperature(daily.temperature_2m_max[index], fahrenheit)}
            </Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.heading}>
          Conditions
        </Text>
        <Text style={styles.body}>
          Wind {wind(current.wind_speed_10m)} · Gusts{' '}
          {wind(current.wind_gusts_10m)}
        </Text>
        <Text style={styles.body}>
          Humidity {current.relative_humidity_2m ?? '—'}% · Pressure{' '}
          {current.surface_pressure ?? '—'} hPa
        </Text>
        <Text style={styles.body}>
          Visibility{' '}
          {visibility == null
            ? '—'
            : fahrenheit
            ? `${(visibility / 1609.344).toFixed(1)} mi`
            : `${(visibility / 1000).toFixed(1)} km`}{' '}
          · UV max {daily.uv_index_max[0] ?? '—'}
        </Text>
        <Text style={styles.body}>
          Sunrise {daytime(daily.sunrise[0])} · Sunset{' '}
          {daytime(daily.sunset[0])}
        </Text>
        <Text style={styles.muted}>
          {forecast.timezone} · {fahrenheit ? '°F' : '°C'}
        </Text>
      </View>
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.heading}>
          Air quality
        </Text>
        {showAqi ? (
          typeof aqi === 'object' ? (
            <>
              <Text style={styles.reading}>{aqi.index} · US AQI</Text>
              <Text style={styles.muted}>
                Modeled air quality · CAMS via Open-Meteo
              </Text>
              <Text style={styles.body}>
                PM₂.₅ {aqi.pm25 ?? '—'} µg/m³ · PM₁₀ {aqi.pm10 ?? '—'} µg/m³
              </Text>
              {aqi.trend.length > 0 ? (
                <View style={styles.row}>
                  {aqi.trend.map(point => (
                    <View key={point.time} style={styles.hourCell}>
                      <Text style={styles.muted}>{daytime(point.time)}</Text>
                      <Text style={styles.body}>{point.index}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </>
          ) : (
            <Text accessibilityLiveRegion="polite" style={styles.body}>
              {aqi === 'error'
                ? 'Air quality unavailable.'
                : 'Loading air quality…'}
            </Text>
          )
        ) : null}
        <Button
          label={showAqi ? 'Hide air quality' : 'Show air quality'}
          onPress={() => setShowAqi(value => !value)}
        />
      </View>
    </>
  );
}
