// Two things a family notices at once: a player who appears without being
// saved, and Premium landing on the wrong child.
import React from 'react';
import { render, act, waitFor, fireEvent } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
const mockNav = { screen: 'createProfile', params: {}, go: jest.fn(), back: jest.fn(), replace: jest.fn(), toast: jest.fn(), reward: jest.fn() };
jest.mock('../nav/Router', () => ({ useRouter: () => mockNav, useHardwareBack: jest.fn() }));

/* eslint-disable import/first */
import { AppStateProvider, useApp } from '../state/AppState';
import { BillingProvider, useBilling } from '../billing/BillingProvider';
import { __resetBillingBackend } from '../billing/backend';
import { AppThemeProvider } from '../theme/AppTheme';
import CreateProfile from '../views/CreateProfile';
import Paywall from '../views/Paywall';
/* eslint-enable import/first */

let app: ReturnType<typeof useApp>;
let billing: ReturnType<typeof useBilling>;
function Probe() { app = useApp(); billing = useBilling(); return null; }

const show = (screen?: React.ReactElement) => render(
  <AppThemeProvider><BillingProvider><AppStateProvider><Probe />{screen}</AppStateProvider></BillingProvider></AppThemeProvider>,
);

beforeEach(async () => { await AsyncStorage.clear(); __resetBillingBackend(); jest.clearAllMocks(); });

describe('adding a player', () => {
  it('adds nobody until the form is saved', async () => {
    const r = show(<CreateProfile />);
    await waitFor(() => expect(app).toBeTruthy());
    const before = app.profiles.length;
    fireEvent.changeText(r.getByPlaceholderText('Type a name'), 'Nina');
    expect(app.profiles).toHaveLength(before);
    fireEvent.press(r.getByText(/^continue$/i));
    await waitFor(() => expect(app.profiles).toHaveLength(before + 1));
    expect(app.activeProfile?.name).toBe('Nina');
    expect(mockNav.replace).toHaveBeenCalledWith('onboarding');
  });
});

describe('a one-person plan', () => {
  it('goes to whoever bought it, not the first player in the list', async () => {
    const r = show(<Paywall />);
    await waitFor(() => expect(billing.products.length).toBeGreaterThan(0));
    let second = '';
    await act(async () => {
      const base = { avatar: 'cool', bg: '#fff', color: '#58CC02', levelId: 'kg', grade: 1, placed: true, path: 'chords' as const, lastUnit: '', lang: 'en', xp: 0, streak: 0, gems: 0, hearts: 5 };
      app.addProfile({ ...base, name: 'Eldest' });
      second = app.addProfile({ ...base, name: 'Parent' });
    });
    await act(async () => { app.setActive(second); });
    expect(app.premium).toBe(false);
    fireEvent.press(r.getByText('Individual'));
    await act(async () => { fireEvent.press(r.getByText(/free trial/i)); });
    await waitFor(() => expect(mockNav.replace).toHaveBeenCalledWith('premiumWelcome'));
    expect(app.premium).toBe(true);
    await act(async () => { app.setActive(app.profiles[0].id); });
    expect(app.premium).toBe(false);
  });
});
