// Going back must always lead somewhere sensible, on every way back there is.
import React from 'react';
import { BackHandler, Text } from 'react-native';
import { render, act } from '@testing-library/react-native';

jest.mock('../theme/AppTheme', () => ({ useAppTheme: () => ({ colors: { bg: '#fff', ink: '#000' } }) }));
jest.mock('../nav/Stage', () => ({ __esModule: true, default: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('../ui/RewardPopup', () => ({ __esModule: true, default: () => null }));
jest.mock('../audio/ambient', () => ({ kick: jest.fn(), setSuppressed: jest.fn() }));

// eslint-disable-next-line import/first
import { RouterProvider, useRouter, useHardwareBack } from '../nav/Router';

let nav: ReturnType<typeof useRouter>;
let handlers: (() => boolean)[] = [];
const screenOf = (name: string) => function Probe() { nav = useRouter(); return <Text>{name}</Text>; };
function Busy() { nav = useRouter(); useHardwareBack(() => true); return <Text>busy</Text>; }
const screens = Object.fromEntries(['home', 'songs', 'practice', 'profile', 'settings', 'signIn', 'account'].map((n) => [n, screenOf(n)]));

const start = () => render(<RouterProvider initial="home" screens={{ ...screens, busy: Busy }} />);
/** Press Android's back button; false means the app would close. */
const pressBack = () => {
  let handled = false;
  act(() => { handled = [...handlers].reverse().some((h) => h()); });
  return handled;
};

beforeEach(() => {
  handlers = [];
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_e, h) => {
    const fn = h as () => boolean; handlers.push(fn);
    return { remove: () => { handlers = handlers.filter((x) => x !== fn); } };
  });
});
afterEach(() => jest.restoreAllMocks());

describe('Router', () => {
  it('goes back one screen, with what that screen was showing', () => {
    start();
    act(() => nav.go('settings', { tab: 'sound' }));
    act(() => nav.go('account'));
    act(() => nav.back());
    expect(nav.screen).toBe('settings');
    expect(nav.params).toEqual({ tab: 'sound' });
  });
  it('the phone’s back button goes back instead of closing the app', () => {
    start();
    act(() => nav.go('settings'));
    expect(pressBack()).toBe(true);
    expect(nav.screen).toBe('home');
    expect(pressBack()).toBe(false);
  });
  it('tabs do not pile up: back from any tab is Home', () => {
    start();
    act(() => nav.go('songs')); act(() => nav.go('practice')); act(() => nav.go('practice')); act(() => nav.go('profile'));
    expect(pressBack()).toBe(true);
    expect(nav.screen).toBe('home');
    expect(pressBack()).toBe(false);
  });
  it('replace leaves nothing behind to return to', () => {
    start();
    act(() => nav.go('settings')); act(() => nav.go('signIn')); act(() => nav.replace('account'));
    act(() => nav.back());
    expect(nav.screen).toBe('settings');
  });
  it('a busy screen can refuse the back button', () => {
    start();
    act(() => nav.go('busy'));
    expect(pressBack()).toBe(true);
    expect(nav.screen).toBe('busy');
  });
});
