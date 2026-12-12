import React, {useEffect, useState} from 'react';
import {ActivityIndicator, StatusBar} from 'react-native';
import Storage from '@react-native-async-storage/async-storage';
import {DarkTheme, NavigationContainer} from '@react-navigation/native';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {Places} from './src/weather/Places';
import {Settings} from './src/weather/Settings';
import {Today} from './src/weather/Today';
import {
  initial,
  PreferencesContext,
  Routes,
  storageKey,
} from './src/weather/preferences';
import {colors, Page, useReducedMotion} from './src/weather/ui';

const Stack = createNativeStackNavigator<Routes>();
const theme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: colors.background,
    text: colors.ink,
  },
};

function migrateLocationLabel(place: import('./src/weather/api').Place) {
  return place.id < 0 && place.name.startsWith('Current location (')
    ? {...place, name: 'Current location'}
    : place;
}

export default function App() {
  const [preferences, change] = useState(initial);
  const [ready, setReady] = useState(false);
  const reduced = useReducedMotion();
  useEffect(() => {
    let active = true;
    Storage.getItem(storageKey)
      .then(raw => {
        if (raw && active) {
          const value = JSON.parse(raw);
          if (
            value.place &&
            Array.isArray(value.saved) &&
            Array.isArray(value.recent) &&
            typeof value.fahrenheit === 'boolean'
          ) {
            change({
              ...value,
              place: migrateLocationLabel(value.defaultPlace ?? value.place),
              defaultPlace:
                value.defaultPlace && migrateLocationLabel(value.defaultPlace),
              recent: value.recent.map(migrateLocationLabel),
              saved: value.saved.map(migrateLocationLabel),
            });
          }
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) {
          setReady(true);
        }
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (ready) {
      Storage.setItem(storageKey, JSON.stringify(preferences)).catch(
        () => undefined,
      );
    }
  }, [ready, preferences]);

  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" />
      {ready ? (
        <PreferencesContext.Provider value={{preferences, change}}>
          <NavigationContainer theme={theme}>
            <Stack.Navigator
              screenOptions={{
                headerShown: false,
                animation: reduced ? 'none' : 'default',
              }}>
              <Stack.Screen name="Today" component={Today} />
              <Stack.Screen name="Places" component={Places} />
              <Stack.Screen name="Settings" component={Settings} />
            </Stack.Navigator>
          </NavigationContainer>
        </PreferencesContext.Provider>
      ) : (
        <Page>
          <ActivityIndicator
            accessibilityLabel="Loading preferences"
            color={colors.accent}
          />
        </Page>
      )}
    </SafeAreaProvider>
  );
}
