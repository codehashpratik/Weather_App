import Storage from '@react-native-async-storage/async-storage';

export type Place = {
  id: number;
  name: string;
  admin1?: string;
  country?: string;
  latitude: number;
  longitude: number;
  timezone?: string;
};

export type Forecast = {
  timezone: string;
  current: {
    time: string;
    temperature_2m: number;
    apparent_temperature: number;
    relative_humidity_2m: number;
    weather_code: number;
    is_day: number;
    wind_speed_10m: number;
    wind_gusts_10m: number;
    surface_pressure: number;
  };
  hourly: {
    time: string[];
    temperature_2m: (number | null)[];
    precipitation_probability: (number | null)[];
    precipitation: (number | null)[];
    wind_speed_10m: (number | null)[];
    visibility: (number | null)[];
  };
  daily: {
    time: string[];
    weather_code: (number | null)[];
    temperature_2m_max: (number | null)[];
    temperature_2m_min: (number | null)[];
    precipitation_probability_max: (number | null)[];
    uv_index_max: (number | null)[];
    sunrise: (string | null)[];
    sunset: (string | null)[];
  };
};
export type Snapshot = {data: Forecast; updatedAt: number};

export const defaultPlaces: Place[] = [
  {
    id: 1261481,
    name: 'New Delhi',
    country: 'India',
    latitude: 28.63576,
    longitude: 77.22445,
  },
  {
    id: 5128581,
    name: 'New York',
    country: 'United States',
    latitude: 40.71427,
    longitude: -74.00597,
  },
  {
    id: 2643743,
    name: 'London',
    country: 'United Kingdom',
    latitude: 51.50853,
    longitude: -0.12574,
  },
];

async function request<T>(url: string, signal?: AbortSignal): Promise<T> {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  if (signal?.aborted) {
    cancel();
  }
  signal?.addEventListener('abort', cancel);
  const timer = setTimeout(cancel, 12000);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
    } as unknown as RequestInit);
    if (!response.ok) {
      throw new Error(
        response.status === 429
          ? 'Weather service is busy. Try again shortly.'
          : 'Weather service is unavailable.',
      );
    }
    return (await response.json()) as T;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
  }
}

export async function searchPlaces(
  query: string,
  signal: AbortSignal,
): Promise<Place[]> {
  const name = query.trim();
  if (name.length < 2) {
    return [];
  }
  const payload = await request<{results?: Place[]}>(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
      name,
    )}&count=10&language=en`,
    signal,
  );
  return Array.isArray(payload.results)
    ? payload.results.filter(
        (item: Place) =>
          Number.isInteger(item.id) &&
          typeof item.name === 'string' &&
          Number.isFinite(item.latitude) &&
          Number.isFinite(item.longitude),
      )
    : [];
}

function hasSeries(
  value: Record<string, unknown> | undefined,
  fields: string[],
) {
  if (!value || !Array.isArray(value.time) || !value.time.length) {
    return false;
  }
  const length = value.time.length;
  return (
    value.time.every(time => typeof time === 'string') &&
    fields.every(field => {
      const series = value[field];
      return Array.isArray(series) && series.length === length;
    })
  );
}

const current =
  'temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,is_day,wind_speed_10m,wind_gusts_10m,surface_pressure';
const hourly =
  'temperature_2m,precipitation_probability,precipitation,wind_speed_10m,visibility';
const daily =
  'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max,sunrise,sunset';
const inflight = new Map<number, Promise<Snapshot>>();
const weatherKey = (place: Place) => `forecast.v1.${place.id}`;

export async function cachedForecast(place: Place): Promise<Snapshot | null> {
  try {
    const cached = await Storage.getItem(weatherKey(place));
    return cached ? JSON.parse(cached) : null;
  } catch {
    return null;
  }
}

export function loadForecast(place: Place): Promise<Snapshot> {
  const existing = inflight.get(place.id);
  if (existing) {
    return existing;
  }
  const pending = (async () => {
    const data = await request<Forecast>(
      `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&timezone=auto&forecast_days=7&current=${current}&hourly=${hourly}&daily=${daily}`,
    );
    if (
      typeof data.timezone !== 'string' ||
      typeof data.current?.time !== 'string' ||
      !Number.isFinite(data.current.temperature_2m) ||
      !hasSeries(data.hourly, hourly.split(',')) ||
      !hasSeries(data.daily, daily.split(','))
    ) {
      throw new Error('The forecast is incomplete. Please try again.');
    }
    const snapshot: Snapshot = {data, updatedAt: Date.now()};
    await Storage.setItem(weatherKey(place), JSON.stringify(snapshot)).catch(
      () => undefined,
    );
    return snapshot;
  })().finally(() => inflight.delete(place.id));
  inflight.set(place.id, pending);
  return pending;
}

export type AirQuality = {
  index: number;
  pm25: number | null;
  pm10: number | null;
  trend: {time: string; index: number}[];
};

export async function loadAirQuality(
  place: Place,
  signal: AbortSignal,
): Promise<AirQuality> {
  const data = await request<{
    current: {
      us_aqi: number;
      pm2_5: number | null;
      pm10: number | null;
      time: string;
    };
    hourly: {time: string[]; us_aqi: (number | null)[]};
  }>(
    `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${place.latitude}&longitude=${place.longitude}&timezone=auto&forecast_days=2&current=us_aqi,pm2_5,pm10&hourly=us_aqi`,
    signal,
  );
  if (!Number.isFinite(data.current?.us_aqi)) {
    throw new Error('Air quality is unavailable.');
  }
  const trend: AirQuality['trend'] = [];
  if (hasSeries(data.hourly, ['us_aqi'])) {
    const start = data.hourly.time.findIndex(
      (time: string) => time >= data.current.time,
    );
    if (start >= 0) {
      for (
        let index = start;
        index < Math.min(data.hourly.time.length, start + 24);
        index += 4
      ) {
        const value = data.hourly.us_aqi[index];
        if (typeof value === 'number' && Number.isFinite(value)) {
          trend.push({time: data.hourly.time[index], index: value});
        }
      }
    }
  }
  return {
    index: data.current.us_aqi,
    pm25: Number.isFinite(data.current.pm2_5) ? data.current.pm2_5 : null,
    pm10: Number.isFinite(data.current.pm10) ? data.current.pm10 : null,
    trend,
  };
}

export function conditions(code: number | null) {
  if (code === 0) {
    return 'Clear sky';
  }
  if (code === 1 || code === 2) {
    return 'Partly cloudy';
  }
  if (code === 3) {
    return 'Overcast';
  }
  if (code === 45 || code === 48) {
    return 'Fog';
  }
  if (
    code === 71 ||
    code === 73 ||
    code === 75 ||
    code === 77 ||
    code === 85 ||
    code === 86
  ) {
    return 'Snow';
  }
  if (code != null && code >= 95) {
    return 'Thunderstorms';
  }
  if (code != null && code >= 51 && code <= 82) {
    return 'Rain';
  }
  return 'Unavailable';
}

export function temperature(value: number | null, fahrenheit: boolean) {
  return value == null
    ? '—'
    : `${Math.round(fahrenheit ? (value * 9) / 5 + 32 : value)}°`;
}

export function daytime(value: string | null) {
  return value?.slice(11, 16) || '—';
}

export async function locationName(latitude: number, longitude: number) {
  const result = await request<{
    city?: string;
    locality?: string;
    principalSubdivision?: string;
    countryName?: string;
  }>(
    `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=en`,
  );
  return {
    name: result.city || result.locality || 'Current location',
    admin1: result.principalSubdivision,
    country: result.countryName,
  };
}
