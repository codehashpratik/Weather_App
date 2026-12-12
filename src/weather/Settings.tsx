import React, {useContext} from 'react';
import {Linking, ScrollView, Text, View} from 'react-native';
import {NativeStackScreenProps} from '@react-navigation/native-stack';
import {PreferencesContext, Routes} from './preferences';
import {BottomBar, Button, Page, styles} from './ui';

export function Settings({
  navigation,
}: NativeStackScreenProps<Routes, 'Settings'>) {
  const {preferences, change} = useContext(PreferencesContext);
  return (
    <Page>
      <ScrollView contentContainerStyle={styles.page}>
        <View style={styles.spaceBetween}>
          <Text accessibilityRole="header" style={styles.heading}>
            Settings
          </Text>
          <Button label="Done" onPress={navigation.goBack} />
        </View>
        <View style={styles.card}>
          <Text style={styles.heading}>Start-up city</Text>
          <Text style={styles.muted}>
            {preferences.defaultPlace?.name ?? 'Last viewed city'}
          </Text>
          <View style={styles.row}>
            <Button
              label={`Start in ${preferences.place.name}`}
              onPress={() =>
                change(previous => ({
                  ...previous,
                  defaultPlace: previous.place,
                }))
              }
            />
            {preferences.defaultPlace ? (
              <Button
                label="Use last viewed"
                onPress={() =>
                  change(previous => ({...previous, defaultPlace: undefined}))
                }
              />
            ) : null}
          </View>
        </View>
        <View style={styles.card}>
          <Text style={styles.heading}>Units</Text>
          <View style={styles.row}>
            <Button
              label="Celsius · km/h"
              selected={!preferences.fahrenheit}
              onPress={() =>
                change(previous => ({...previous, fahrenheit: false}))
              }
            />
            <Button
              label="Fahrenheit · mph"
              selected={preferences.fahrenheit}
              onPress={() =>
                change(previous => ({...previous, fahrenheit: true}))
              }
            />
          </View>
        </View>
        <Button
          label="Forecast source · Open-Meteo"
          onPress={() =>
            Linking.openURL('https://open-meteo.com/').catch(() => undefined)
          }
        />
      </ScrollView>
      <BottomBar
        active="Settings"
        select={tab => navigation.navigate(tab, undefined, {pop: true})}
      />
    </Page>
  );
}
