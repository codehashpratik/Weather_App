import React from 'react';
import {it, expect, jest} from '@jest/globals';
import renderer, {act} from 'react-test-renderer';
import {AccessibilityInfo} from 'react-native';
import App from '../App';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('react-native-safe-area-context', () => {
  const {View} = require('react-native');
  return {SafeAreaProvider: View, SafeAreaView: View};
});
jest.mock('@react-navigation/native', () => ({
  DarkTheme: {colors: {}},
  NavigationContainer: require('react-native').View,
}));
jest.mock('@react-native-community/geolocation', () => ({}));
jest.mock('react-native-linear-gradient', () => require('react-native').View);
jest.mock('@react-navigation/native-stack', () => ({
  createNativeStackNavigator: () => ({
    Navigator: ({children}: React.PropsWithChildren) =>
      require('react').Children.toArray(children)[0],
    Screen: ({component: Component}: {component: React.ComponentType<any>}) => (
      <Component navigation={{navigate: jest.fn()}} />
    ),
  }),
}));

it('shows a retry action when the first forecast request fails', async () => {
  const motion = jest
    .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
    .mockResolvedValue(true);
  const fetch = jest
    .spyOn(global, 'fetch')
    .mockRejectedValue(new Error('offline'));
  let tree: renderer.ReactTestRenderer;
  try {
    await act(async () => {
      tree = renderer.create(<App />);
    });
    expect(tree!.root.findAllByProps({label: 'Retry forecast'})).toHaveLength(
      1,
    );
  } finally {
    act(() => tree?.unmount());
    fetch.mockRestore();
    motion.mockRestore();
  }
});
