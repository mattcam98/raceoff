/** On the pick screen, before the first race: help for someone new, how to drive, and how to steer. */
import { useState } from 'react';
import { prefs } from '../lib/storage';
import { buzz } from './haptics';
import { askForTilt, drivingHelp, savedSteer, STEER_NAMES, type SteerMode } from './steering';

const STEER_HOW: Record<SteerMode, string> = {
  touch: 'Put your left thumb down and slide it left or right.',
  tilt: 'Turn the phone like a steering wheel.',
  buttons: 'Hold the left or right arrow.',
};

export function DrivingHelp() {
  const [asked, setAsked] = useState(drivingHelp.asked);
  const [on, setOn] = useState(drivingHelp.on);
  const [mode, setMode] = useState(savedSteer);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const help = (yes: boolean) => {
    buzz('tick');
    drivingHelp.set(yes);
    setAsked(true);
    setOn(yes);
  };
  const steer = async (m: SteerMode) => {
    const why = m === 'tilt' ? await askForTilt() : null;
    setError(why);
    if (why) return;
    prefs.set('steer', m);
    setMode(m);
  };

  return (
    <>
      {asked ? (
        <button className="help-row" onClick={() => setOpen(true)}>
          <b>How to drive</b>
          <span>
            Driving help {on ? 'on' : 'off'} · {STEER_NAMES[mode]}
          </span>
        </button>
      ) : (
        <section className="help-ask">
          <h3>New to this?</h3>
          <p>We can keep you on the road and drift for you.</p>
          <div>
            <button className="btn btn--ready" onClick={() => (help(true), setOpen(true))}>
              Yes, help me
            </button>
            <button className="btn btn--ghost" onClick={() => help(false)}>
              I've played
            </button>
          </div>
        </section>
      )}
      {open && (
        <div className="sheet" onClick={() => setOpen(false)}>
          <div className="sheet__card" role="dialog" aria-modal="true" aria-label="How to drive" onClick={(e) => e.stopPropagation()}>
            <h2>How to drive</h2>
            <dl className="how">
              <dt>Steer</dt>
              <dd>
                {STEER_HOW[mode]} {prefs.get('autoGas', true) && 'The kart speeds up by itself.'}
              </dd>
              <dt>Drift</dt>
              <dd>{on ? 'Hold a hard turn and the kart slides by itself. Straighten up for a boost.' : 'Hold DRIFT while you turn. Let go when sparks fly for a boost.'}</dd>
              <dt>Items</dt>
              <dd>Drive through a box, then tap ITEM.</dd>
            </dl>
            <div className="field" role="group" aria-label="Driving help">
              <span>Driving help</span>
              <div className="seg">
                {[true, false].map((v) => (
                  <button key={String(v)} className={on === v ? 'is-on' : ''} aria-pressed={on === v} onClick={() => help(v)}>
                    {v ? 'On' : 'Off'}
                  </button>
                ))}
              </div>
            </div>
            <div className="field" role="group" aria-label="Steering">
              <span>Steering</span>
              <div className="seg">
                {(Object.keys(STEER_NAMES) as SteerMode[]).map((m) => (
                  <button key={m} className={mode === m ? 'is-on' : ''} aria-pressed={mode === m} onClick={() => void steer(m)}>
                    {STEER_NAMES[m]}
                  </button>
                ))}
              </div>
            </div>
            {error && <p className="notice">{error}</p>}
            <button className="btn btn--go" onClick={() => setOpen(false)}>
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
