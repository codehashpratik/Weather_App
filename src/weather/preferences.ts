import React, {createContext} from 'react';
import {defaultPlaces, Place} from './api';

export type Routes = {Today: undefined; Places: undefined; Settings: undefined};
type Preferences = {
  place: Place;
  saved: Place[];
  recent: Place[];
  fahrenheit: boolean;
  defaultPlace?: Place;
};
export const initial: Preferences = {
  place: defaultPlaces[0],
  saved: [],
  recent: [],
  fahrenheit: false,
};
export const storageKey = 'weather.preferences.v1';
export const PreferencesContext = createContext<{
  preferences: Preferences;
  change: React.Dispatch<React.SetStateAction<Preferences>>;
}>({preferences: initial, change: () => undefined});
