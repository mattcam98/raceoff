import { afterEach, expect, it, vi } from 'vitest';
import { prefs } from '../lib/storage';
import { askForTilt, drivingHelp, savedSteer, tiltNeedsTap } from './steering';

afterEach(() => vi.unstubAllGlobals());

it('turns both assists on or off together, and remembers whether it was asked', () => {
  expect(drivingHelp.asked()).toBe(false);
  drivingHelp.set(true);
  expect(drivingHelp.asked()).toBe(true);
  expect([prefs.get('smart', false), prefs.get('autoDrift', false), drivingHelp.on()]).toEqual([true, true, true]);
  // Turning one off in the race controls is no longer the full help.
  prefs.set('autoDrift', false);
  expect(drivingHelp.on()).toBe(false);
  drivingHelp.set(false);
  expect(prefs.get('smart', true)).toBe(false);
});

it('starts on the slide stick where tilt cannot work', () => {
  prefs.set('steer', 'tilt');
  vi.stubGlobal('window', { isSecureContext: false });
  expect(savedSteer()).toBe('touch');
  vi.stubGlobal('window', { isSecureContext: true });
  expect(savedSteer()).toBe('tilt');
});

it('says why tilt cannot be used, and asks an iPhone only once a page', async () => {
  vi.stubGlobal('window', {});
  expect(await askForTilt()).toMatch(/no tilt sensor/);
  vi.stubGlobal('window', { DeviceMotionEvent: {}, isSecureContext: false });
  expect(await askForTilt()).toMatch(/https/);
  const phone = (answer: string) => vi.stubGlobal('window', { DeviceMotionEvent: { requestPermission: async () => answer }, isSecureContext: true });
  phone('denied');
  expect(await askForTilt()).toMatch(/not allowed/);
  expect(tiltNeedsTap()).toBe(true);
  phone('granted');
  expect(await askForTilt()).toBeNull();
  expect(tiltNeedsTap()).toBe(false);
});
