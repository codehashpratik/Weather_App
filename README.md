# Weather App

A React Native forecast app for Android and iOS. Search for a city or postal code, use your approximate location, save places, and inspect hourly and seven-day forecasts. The last successful forecast for a visited city is available offline.

## Development

Use the Node major in `.node-version` and run `npm ci`. Android uses JDK 17 and the SDK, build tools, and NDK declared in `android/build.gradle`. For iOS, run `bundle install` and `bundle exec pod install --project-directory=ios`.

Start Metro with `npm start`, then run `npm run android` or `npm run ios` in another terminal. On a connected Android device, Metro can be forwarded with `adb reverse tcp:8081 tcp:8081`.

Run `npm run lint`, `npm run typecheck`, and `npm test -- --runInBand --no-watchman` for local checks.

## Weather data and location

The development build uses the public [Open-Meteo](https://open-meteo.com/) forecast, geocoding, and air-quality endpoints over HTTPS. Check [Open-Meteo's usage terms](https://open-meteo.com/en/pricing) before commercial distribution. A commercial provider credential belongs on a backend.

The app requests location only after tapping **Use my location**. Coordinates are rounded before lookup and retained locally with the active place and recent searches. Users can choose a city manually without granting device location access.
