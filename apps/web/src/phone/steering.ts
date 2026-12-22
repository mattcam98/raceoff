/** How a player steers and what helps them, chosen in the lobby or while racing and remembered on their phone. */
import { prefs } from '../lib/storage';

export type SteerMode = 'touch' | 'tilt' | 'buttons';
export const STEER_NAMES: Record<SteerMode, string> = { touch: 'Slide', tilt: 'Tilt', buttons: 'Arrows' };

interface OrientationEventCtor {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}
const motion = () => (window as unknown as { DeviceMotionEvent?: OrientationEventCtor }).DeviceMotionEvent;

/** Tilt saved on a secure page cannot work on a plain-http one: start on the slide stick there. */
export function savedSteer(): SteerMode {
  const saved = prefs.get<SteerMode>('steer', 'touch');
  return saved === 'tilt' && !window.isSecureContext ? 'touch' : saved;
}

let granted = false;
/** iPhones ask permission for motion on every page load, and only from a tap. */
export const tiltNeedsTap = () => !granted && typeof motion()?.requestPermission === 'function';

/** Turn tilt on, from a tap. Null if it works, otherwise why not. */
export async function askForTilt(): Promise<string | null> {
  const Ctor = motion();
  if (!Ctor) return 'This phone has no tilt sensor.';
  // Browsers only report motion to secure pages: on plain http tilt would silently do nothing.
  if (!window.isSecureContext) return 'Tilt needs a secure (https) address. Use Slide or Arrows here.';
  if (typeof Ctor.requestPermission === 'function') {
    try {
      if ((await Ctor.requestPermission()) !== 'granted') return 'Tilt was not allowed. Check your browser settings.';
    } catch {
      return 'Tilt needs a secure (https) address on this phone.';
    }
  }
  granted = true;
  return null;
}

/** Both assists at once, for someone new. Each still has its own switch in the race controls. */
export const drivingHelp = {
  asked: () => prefs.get('helpAsked', false),
  on: () => prefs.get('smart', false) && prefs.get('autoDrift', false),
  set(on: boolean) {
    prefs.set('helpAsked', true);
    prefs.set('smart', on);
    prefs.set('autoDrift', on);
  },
};
