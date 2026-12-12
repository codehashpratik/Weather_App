import {expect, it, jest} from '@jest/globals';
import Storage from '@react-native-async-storage/async-storage';
import {
  cachedForecast,
  defaultPlaces,
  loadForecast,
  searchPlaces,
} from '../src/weather/api';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const place = defaultPlaces[0];
const hour = '2026-12-12T10:00';
const daily = '2026-12-12';
const fixture = {
  timezone: 'Asia/Kolkata',
  current: {time: hour, temperature_2m: 20},
  hourly: {
    time: [hour],
    temperature_2m: [20],
    precipitation_probability: [30],
    precipitation: [0],
    wind_speed_10m: [6],
    visibility: [9000],
  },
  daily: {
    time: [daily],
    weather_code: [0],
    temperature_2m_max: [22],
    temperature_2m_min: [14],
    precipitation_probability_max: [30],
    uv_index_max: [4],
    sunrise: [hour],
    sunset: [hour],
  },
};

it('deduplicates a live request and retains its snapshot after a failed refresh', async () => {
  const fetch = jest
    .spyOn(global, 'fetch')
    .mockResolvedValueOnce({ok: true, json: async () => fixture} as Response)
    .mockRejectedValueOnce(new Error('offline'));
  try {
    const first = loadForecast(place);
    expect(loadForecast(place)).toBe(first);
    const live = await first;
    expect(fetch).toHaveBeenCalledTimes(1);
    await expect(loadForecast(place)).rejects.toThrow('offline');
    await expect(cachedForecast(place)).resolves.toEqual(live);
  } finally {
    await Storage.clear();
    fetch.mockRestore();
  }
});

it('encodes search input and returns an empty list when no cities match', async () => {
  const fetch = jest
    .spyOn(global, 'fetch')
    .mockResolvedValue({ok: true, json: async () => ({})} as Response);
  try {
    const signal = new AbortController().signal;
    await expect(searchPlaces('  São Paulo  ', signal)).resolves.toEqual([]);
    expect(fetch.mock.calls[0][0]).toEqual(
      expect.stringContaining('S%C3%A3o%20Paulo'),
    );
  } finally {
    fetch.mockRestore();
  }
});
