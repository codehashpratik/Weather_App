import React, {useContext, useEffect, useState} from 'react';
import {
  ActivityIndicator,
  PermissionsAndroid,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import Geolocation from '@react-native-community/geolocation';
import {NativeStackScreenProps} from '@react-navigation/native-stack';
import {defaultPlaces, locationName, Place, searchPlaces} from './api';
import {PreferencesContext, Routes} from './preferences';
import {BottomBar, Button, colors, Page, styles} from './ui';

export function Places({navigation}: NativeStackScreenProps<Routes, 'Places'>) {
  const {preferences, change} = useContext(PreferencesContext);
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState<{
    query: string;
    results: Place[];
    error?: boolean;
  }>();
  const [revision, retry] = useState(0);
  const [locationStatus, setLocationStatus] = useState('');
  const [locating, setLocating] = useState(false);
  const trimmed = query.trim();
  useEffect(() => {
    if (trimmed.length < 2) {
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      searchPlaces(trimmed, controller.signal)
        .then(results => {
          if (!controller.signal.aborted) {
            setSearch({query: trimmed, results});
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setSearch({query: trimmed, results: [], error: true});
          }
        });
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [trimmed, revision]);

  const choose = (place: Place) => {
    change(previous => ({
      ...previous,
      place,
      recent: [
        place,
        ...previous.recent.filter(item => item.id !== place.id),
      ].slice(0, 5),
    }));
    navigation.popTo('Today');
  };
  async function locate() {
    if (locating) {
      return;
    }
    setLocating(true);
    setLocationStatus('');
    try {
      if (Platform.OS === 'android') {
        const permission = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
        );
        if (permission !== PermissionsAndroid.RESULTS.GRANTED) {
          setLocationStatus(
            'Location access declined. You can still search for a city.',
          );
          return;
        }
      }
      const {latitude, longitude} = await new Promise<{
        latitude: number;
        longitude: number;
      }>((resolve, reject) => {
        Geolocation.getCurrentPosition(
          result => resolve(result.coords),
          reject,
          {enableHighAccuracy: false, timeout: 10000, maximumAge: 300000},
        );
      });
      const north = Math.round(latitude * 100);
      const east = Math.round(longitude * 100);
      const address = await locationName(north / 100, east / 100).catch(() => ({
        name: 'Current location',
      }));
      if (navigation.isFocused()) {
        choose({
          id: -1 - (north + 9000) * 36001 - (east + 18000),
          ...address,
          latitude: north / 100,
          longitude: east / 100,
        });
      }
    } catch {
      setLocationStatus(
        'Location unavailable. Check location access or search for a city.',
      );
    } finally {
      setLocating(false);
    }
  }
  function moveUp(id: number) {
    change(previous => {
      const saved = [...previous.saved];
      const index = saved.findIndex(place => place.id === id);
      if (index > 0) {
        [saved[index - 1], saved[index]] = [saved[index], saved[index - 1]];
      }
      return {...previous, saved};
    });
  }
  function group(label: string, places: Place[], editable = false) {
    return (
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.heading}>
          {label}
        </Text>
        {places.length ? (
          places.map((place, index) => (
            <View
              key={place.id}
              style={[styles.divider, editable && styles.spaceBetween]}>
              <Pressable
                style={editable && styles.placeDetails}
                accessibilityRole="button"
                onPress={() => choose(place)}>
                <Text style={styles.body}>{place.name}</Text>
                <Text style={styles.muted}>
                  {[place.admin1, place.country].filter(Boolean).join(' · ')}
                </Text>
              </Pressable>
              {editable && (
                <View style={styles.row}>
                  {index > 0 && (
                    <Button label="Move up" onPress={() => moveUp(place.id)} />
                  )}
                  <Button
                    label="Remove"
                    onPress={() =>
                      change(previous => ({
                        ...previous,
                        saved: previous.saved.filter(
                          item => item.id !== place.id,
                        ),
                      }))
                    }
                  />
                </View>
              )}
            </View>
          ))
        ) : (
          <Text style={styles.muted}>No {label.toLowerCase()} yet.</Text>
        )}
      </View>
    );
  }
  return (
    <Page>
      <ScrollView
        contentContainerStyle={styles.page}
        keyboardShouldPersistTaps="handled">
        <View style={styles.spaceBetween}>
          <Text accessibilityRole="header" style={styles.heading}>
            Places
          </Text>
          <Button label="Done" onPress={navigation.goBack} />
        </View>
        <TextInput
          style={styles.input}
          placeholderTextColor={colors.muted}
          placeholder="Search city or postal code"
          accessibilityLabel="Search city or postal code"
          value={query}
          onChangeText={setQuery}
          returnKeyType="search"
        />
        {trimmed.length < 2 ? (
          <>
            <Button
              label={locating ? 'Finding location…' : 'Use my location'}
              onPress={locate}
            />
            {locationStatus ? (
              <Text accessibilityLiveRegion="polite" style={styles.muted}>
                {locationStatus}
              </Text>
            ) : null}
          </>
        ) : null}
        {trimmed.length >= 2 ? (
          search?.query !== trimmed ? (
            <ActivityIndicator
              accessibilityLabel="Searching places"
              color={colors.accent}
            />
          ) : search.error ? (
            <View style={styles.card}>
              <Text style={styles.body}>Place search unavailable.</Text>
              <Button
                label="Retry search"
                onPress={() => {
                  setSearch(undefined);
                  retry(value => value + 1);
                }}
              />
            </View>
          ) : (
            group('Search results', search.results)
          )
        ) : (
          <>
            {group('Saved cities', preferences.saved, true)}
            {preferences.recent.length
              ? group('Recent searches', preferences.recent)
              : null}
            {group('Popular cities', defaultPlaces)}
          </>
        )}
      </ScrollView>
      <BottomBar
        active="Places"
        select={tab => navigation.navigate(tab, undefined, {pop: true})}
      />
    </Page>
  );
}
