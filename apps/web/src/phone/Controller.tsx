/**
 * The phone as a kart controller, laid out for thumbs in either orientation.
 *
 * Left thumb steers: a floating stick that appears wherever the thumb lands
 * (or tilt, or two big arrows). Right thumb has a cluster on its natural arc:
 * DRIFT, the one held most, sits under the resting thumb; ITEM is up and in
 * from it; BRAKE is smaller and further away. The kart accelerates on its own
 * unless that is turned off. Input lives in refs and goes out on a fixed
 * beat, so touches never wait on React.
 */
import { BTN, itemById, PLAYER_LABELS, type GameStatus, type GiantKind, type Hud, type PlayerInfo } from '@raceoff/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { PhoneLink } from '../lib/net';
import { prefs } from '../lib/storage';
import { GIANT_ICONS, ITEM_ICONS, ROULETTE_REEL, ordinal, suffix } from '../ui/art';
import { Icon } from '../ui/Icon';
import { GiantPanel } from './Giant';
import { buzz, canVibrate, hapticsOn, setHaptics } from './haptics';

type SteerMode = 'touch' | 'tilt' | 'buttons';

interface OrientationEventCtor {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

/** iPhones ask permission for motion on every page load, and only from a tap. */
const motionNeedsTap = () =>
  typeof (window as unknown as { DeviceMotionEvent?: OrientationEventCtor }).DeviceMotionEvent?.requestPermission === 'function';

/** What a racer's phone says when a giant picks them. */
const INCOMING: Record<GiantKind, string> = {
  butter: 'Giant! Butter ahead',
  bomb: 'Gobstopper! Dodge the ring',
  flick: 'Flicked forward!',
};

const SEND_MS = 33;
const HEARTBEAT_MS = 120;
/** Shortest gap between early sends (a thumb moving, a button pressed): about one TV frame. */
const EARLY_MS = 15;
/** No steering inside this share of the travel, so a resting thumb drives straight. */
const DEAD_ZONE = 0.06;
/** An ITEM press waits this long for a flick down (throw backwards) before it counts as a plain tap. */
const FLICK_MS = 80;
/** How far down a thumb must flick on ITEM to throw backwards, in pixels. */
const FLICK_PX = 20;
/** Tilt for full lock, in radians (about 30 degrees). */
const TILT_LOCK = 0.52;
/** Share of each new tilt reading taken in: hands shake and the sensor is noisy, so a little smoothing, at a frame or two of lag. */
const TILT_SMOOTH = 0.35;

/** Keep a finger's events coming to this element. Some browsers throw for a finger that has already lifted. */
function capture(e: React.PointerEvent) {
  try {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  } catch {
    /* the finger is gone; its pointerup has already been or will not be needed */
  }
}

/** Steering response: gentle around the centre for small corrections, full lock at the end of the travel. */
function shape(v: number) {
  const a = Math.abs(v);
  if (a <= DEAD_ZONE) return 0;
  const t = Math.min(1, (a - DEAD_ZONE) / (1 - DEAD_ZONE));
  return Math.sign(v) * (0.55 * t + 0.45 * t * t);
}

export function Controller({ link, me, game, vip }: { link: PhoneLink; me: PlayerInfo; game: GameStatus; vip: boolean }) {
  // Tilt saved on a secure page cannot work on a plain-http one: start on the slide stick there.
  const [mode, setMode] = useState<SteerMode>(() => {
    const saved = prefs.get<SteerMode>('steer', 'touch');
    return saved === 'tilt' && !window.isSecureContext ? 'touch' : saved;
  });
  const [tiltAsleep, setTiltAsleep] = useState(() => mode === 'tilt' && motionNeedsTap());
  const [autoGas, setAutoGas] = useState<boolean>(() => prefs.get('autoGas', true));
  const [autoDrift, setAutoDrift] = useState<boolean>(() => prefs.get('autoDrift', false));
  const [smart, setSmart] = useState<boolean>(() => prefs.get('smart', false));
  const [sens, setSens] = useState<number>(() => prefs.get('sens', 1));
  const [invertTilt, setInvertTilt] = useState<boolean>(() => prefs.get('invertTilt', false));
  const [menu, setMenu] = useState(false);
  const [hud, setHud] = useState<Hud | null>(link.latestHud);
  const [pressed, setPressed] = useState({ drift: false, item: false, brake: false, gas: false });
  const [steering, setSteering] = useState(false);
  const [arrowSide, setArrowSide] = useState(0);
  const [tiltError, setTiltError] = useState<string | null>(null);
  const [centred, setCentred] = useState(false);

  const steer = useRef(0);
  const buttons = useRef(0);
  const items = useRef(0);
  const zoneRef = useRef<HTMLElement>(null);
  const stickRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);
  /** The floating stick: which finger, and where its centre is now. */
  const stick = useRef<{ id: number; x: number; y: number } | null>(null);
  /** Thumb travel for full lock, in pixels. */
  const range = useRef(64);
  const tiltNeutral = useRef<number | null>(null);
  const tiltSmooth = useRef(0);
  /** Send the input now rather than at the next beat. */
  const sendNow = useRef<() => void>(() => {});
  const arrows = useRef(new Map<number, -1 | 1>());
  /** An ITEM press still deciding between a tap and a flick down. */
  const flick = useRef<{ id: number; y: number; timer: number } | null>(null);

  useEffect(() => {
    link.onHud = (h) => setHud(h);
    return () => {
      link.onHud = () => {};
    };
  }, [link]);

  // A new race starts with a clean dashboard, not the last race's place and item.
  useEffect(() => {
    if (game.phase === 'intro') setHud(null);
  }, [game.phase, game.raceIndex]);

  // Keep the screen awake while driving.
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } };
    const get = () => nav.wakeLock?.request('screen').then((l) => (lock = l), () => undefined);
    void get();
    const onVis = () => document.visibilityState === 'visible' && void get();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      void lock?.release().catch(() => undefined);
    };
  }, []);

  // Full lock is a short thumb slide: a share of the steering side, within what a thumb does comfortably. Long
  // enough that a thumb's tremble is a small share of it, so the kart does not twitch.
  useEffect(() => {
    const zone = zoneRef.current;
    if (!zone) return;
    const fit = () => {
      range.current = Math.max(56, Math.min(108, zone.clientWidth * 0.22)) / sens;
      stickRef.current?.style.setProperty('--range', `${range.current}px`);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(zone);
    return () => ro.disconnect();
  }, [sens, mode]);

  /** Show the steering on the stick's knob. */
  const showSteer = useCallback((raw: number) => {
    const knob = knobRef.current;
    if (knob) knob.style.transform = `translateX(${Math.max(-1, Math.min(1, raw)) * range.current}px)`;
  }, []);

  // The steady stream of inputs to the TV, and an early send the moment a thumb moves or a button changes, so
  // the kart does not wait for the next beat (up to 33 ms) to hear about it.
  useEffect(() => {
    let last = '';
    let lastAt = 0;
    // A tap that starts and ends between two sends would never reach the TV: presses are held until one is sent.
    let seen = 0;
    let latched = 0;
    const send = (beat: boolean) => {
      // In the background (another app, the screen off) the browser still runs this about once a second: send
      // hands-off once, then nothing, so the TV sees a phone that has gone and a computer takes the kart.
      if (document.hidden) {
        steer.current = 0;
        buttons.current = 0;
      }
      latched |= buttons.current & ~seen;
      seen = buttons.current;
      const now = performance.now();
      // Early sends are kept to one a frame, so a fast-reporting touchscreen cannot flood the room.
      if (!beat && now - lastAt < EARLY_MS) return;
      const s = Math.round(Math.max(-1, Math.min(1, steer.current)) * 100);
      let b = buttons.current | latched;
      latched = 0;
      // Holding DRIFT keeps the power on too, so a drift never needs a second thumb for the gas.
      if ((autoGas && !document.hidden) || b & BTN.drift) b |= BTN.gas;
      if (b & BTN.brake) b &= ~BTN.gas;
      if (mode === 'buttons') b |= BTN.digital;
      if (autoDrift) b |= BTN.autoDrift;
      if (smart) b |= BTN.smart;
      const key = `${s}|${b}|${items.current}`;
      if (key !== last || (beat && !document.hidden && now - lastAt > HEARTBEAT_MS)) {
        link.input(s, b, items.current);
        last = key;
        lastAt = now;
      }
    };
    sendNow.current = () => send(false);
    const t = window.setInterval(() => send(true), SEND_MS);
    return () => {
      window.clearInterval(t);
      sendNow.current = () => {};
    };
  }, [link, autoGas, mode, autoDrift, smart]);

  // Tilt steering: hold the phone like a wheel. Gravity, turned into screen coordinates, gives the wheel's
  // angle whichever way up the phone is; the angle when tilt was switched on (or recentred) is straight ahead.
  useEffect(() => {
    if (mode !== 'tilt') return;
    tiltNeutral.current = null;
    const onMotion = (e: DeviceMotionEvent) => {
      const g = e.accelerationIncludingGravity;
      if (!g || g.x === null || g.y === null) return;
      const deg = (screen.orientation?.angle ?? (window as unknown as { orientation?: number }).orientation ?? 0) as number;
      const t = (deg * Math.PI) / 180;
      const sx = g.x * Math.cos(t) + g.y * Math.sin(t);
      const sy = -g.x * Math.sin(t) + g.y * Math.cos(t);
      const angle = Math.atan2(sx, -sy);
      if (tiltNeutral.current === null) {
        tiltNeutral.current = angle;
        tiltSmooth.current = 0;
      }
      let d = angle - tiltNeutral.current;
      if (d > Math.PI) d -= Math.PI * 2;
      if (d < -Math.PI) d += Math.PI * 2;
      const raw = Math.max(-1, Math.min(1, (d / TILT_LOCK) * sens * (invertTilt ? -1 : 1)));
      tiltSmooth.current += (raw - tiltSmooth.current) * TILT_SMOOTH;
      steer.current = shape(tiltSmooth.current);
      showSteer(tiltSmooth.current);
      sendNow.current();
    };
    window.addEventListener('devicemotion', onMotion);
    return () => {
      window.removeEventListener('devicemotion', onMotion);
      steer.current = 0;
      showSteer(0);
    };
  }, [mode, sens, invertTilt, showSteer]);

  const setBit = (bit: number, on: boolean) => {
    buttons.current = on ? buttons.current | bit : buttons.current & ~bit;
  };

  const press = useCallback((what: 'drift' | 'brake' | 'gas', on: boolean) => {
    setBit(what === 'drift' ? BTN.drift : what === 'brake' ? BTN.brake : BTN.gas, on);
    if (what === 'brake') setBit(BTN.back, on);
    sendNow.current();
    setPressed((p) => (p[what] === on ? p : { ...p, [what]: on }));
    if (on) buzz('tick');
  }, []);

  /** Use the item; `back` throws it behind, as holding BRAKE does, without braking. */
  const useItem = (back = false) => {
    if (back) {
      setBit(BTN.back, true);
      // Held a moment, so the press and its direction reach the TV together. BRAKE keeps it held as before.
      window.setTimeout(() => {
        if (!(buttons.current & BTN.brake)) setBit(BTN.back, false);
      }, 200);
    }
    items.current++;
    sendNow.current();
    setPressed((p) => ({ ...p, item: true }));
    window.setTimeout(() => setPressed((p) => ({ ...p, item: false })), 120);
    buzz('tick');
  };

  /** A hold-to-act button: on while its finger is down, wherever that finger wanders. */
  const hold = (what: 'drift' | 'brake' | 'gas') => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      capture(e);
      press(what, true);
    },
    onPointerUp: () => press(what, false),
    onPointerCancel: () => press(what, false),
    onLostPointerCapture: () => press(what, false),
  });

  // ---- the steering side

  const zonePoint = (e: React.PointerEvent) => {
    const r = zoneRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const placeStick = (x: number, y: number) => {
    const el = stickRef.current;
    if (!el) return;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
  };
  const endStick = () => {
    stick.current = null;
    steer.current = 0;
    sendNow.current();
    setSteering(false);
    showSteer(0);
    const el = stickRef.current;
    if (el) el.style.left = el.style.top = '';
  };

  const onZoneDown = (e: React.PointerEvent) => {
    tryFullscreen();
    if (mode === 'tilt') {
      // A tap on the steering side makes the phone's current angle straight ahead.
      tiltNeutral.current = null;
      setCentred(true);
      window.setTimeout(() => setCentred(false), 900);
      buzz('tick');
      return;
    }
    if (mode !== 'touch' || stick.current) return;
    capture(e);
    const p = zonePoint(e);
    stick.current = { id: e.pointerId, ...p };
    placeStick(p.x, p.y);
    setSteering(true);
  };
  const onZoneMove = (e: React.PointerEvent) => {
    const s = stick.current;
    if (mode !== 'touch' || !s || s.id !== e.pointerId) return;
    const p = zonePoint(e);
    const R = range.current;
    let dx = p.x - s.x;
    // Past full lock the stick follows the thumb, so turning back answers at once instead of after the slack.
    if (Math.abs(dx) > R) {
      s.x = p.x - Math.sign(dx) * R;
      dx = Math.sign(dx) * R;
      placeStick(s.x, s.y);
    }
    steer.current = shape(dx / R);
    showSteer(dx / R);
    sendNow.current();
  };
  const onZoneUp = (e: React.PointerEvent) => {
    if (stick.current?.id === e.pointerId) endStick();
  };

  // Arrows: one surface split down the middle, so a thumb can slide from one side to the other without lifting.
  const arrowAt = (e: React.PointerEvent): -1 | 1 => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return e.clientX < r.left + r.width / 2 ? -1 : 1;
  };
  const syncArrows = () => {
    let sum = 0;
    for (const v of arrows.current.values()) sum += v;
    const side = Math.sign(sum);
    steer.current = side;
    sendNow.current();
    setArrowSide((prev) => {
      if (prev !== side && side !== 0) buzz('tick');
      return side;
    });
  };
  const arrowHandlers = {
    onPointerDown: (e: React.PointerEvent) => {
      e.stopPropagation();
      tryFullscreen();
      capture(e);
      arrows.current.set(e.pointerId, arrowAt(e));
      syncArrows();
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (!arrows.current.has(e.pointerId)) return;
      const side = arrowAt(e);
      if (arrows.current.get(e.pointerId) === side) return;
      arrows.current.set(e.pointerId, side);
      syncArrows();
    },
    onPointerUp: (e: React.PointerEvent) => {
      arrows.current.delete(e.pointerId);
      syncArrows();
    },
    onPointerCancel: (e: React.PointerEvent) => {
      arrows.current.delete(e.pointerId);
      syncArrows();
    },
  };

  /** Switch steering. False if tilt could not be turned on (the reason is shown in the controls sheet). */
  const chooseMode = async (m: SteerMode): Promise<boolean> => {
    setTiltError(null);
    if (m === 'tilt') {
      const Ctor = (window as unknown as { DeviceMotionEvent?: OrientationEventCtor }).DeviceMotionEvent;
      const fail = (why: string) => (setTiltError(why), false);
      if (!Ctor) return fail('This phone has no tilt sensor.');
      // Browsers only report motion to secure pages: on plain http tilt would silently do nothing.
      if (!window.isSecureContext) return fail('Tilt needs a secure (https) address. Use Slide or Arrows here.');
      if (typeof Ctor.requestPermission === 'function') {
        try {
          const res = await Ctor.requestPermission();
          if (res !== 'granted') return fail('Tilt was not allowed. Check your browser settings.');
        } catch {
          return fail('Tilt needs a secure (https) address on this phone.');
        }
      }
    }
    endStick();
    arrows.current.clear();
    setArrowSide(0);
    setMode(m);
    setTiltAsleep(false);
    prefs.set('steer', m);
    return true;
  };

  const charge = hud?.charge ?? 0;
  // The roulette is the same spinning reel as on the TV: a CSS animation, so it costs no renders.
  const itemIcon = hud?.rolling ? ROULETTE_REEL : hud?.item ? ITEM_ICONS[hud.item] : '';
  const holding = !!hud?.item && !hud.rolling;
  const stunned = hud?.stunned;
  const finished = hud?.finished;
  const countdown = hud?.stage === 'countdown' || game.phase === 'intro';

  const settleFlick = (back: boolean) => {
    const f = flick.current;
    if (!f) return;
    window.clearTimeout(f.timer);
    flick.current = null;
    useItem(back);
  };
  /** ITEM: a tap uses it ahead; a flick down throws it backwards, so the right thumb never needs BRAKE too. */
  const itemHandlers = {
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      // Nothing to aim yet (empty, or the roulette still spinning): answer at once.
      if (!holding || flick.current) return void useItem();
      capture(e);
      flick.current = { id: e.pointerId, y: e.clientY, timer: window.setTimeout(() => settleFlick(false), FLICK_MS) };
    },
    onPointerMove: (e: React.PointerEvent) => {
      const f = flick.current;
      if (f && f.id === e.pointerId && e.clientY - f.y > FLICK_PX) settleFlick(true);
    },
    onPointerUp: (e: React.PointerEvent) => flick.current?.id === e.pointerId && settleFlick(false),
    onPointerCancel: (e: React.PointerEvent) => flick.current?.id === e.pointerId && settleFlick(false),
  };

  const status =
    hud && !countdown ? (
      <>
        <span className="pad__place">
          <b>{hud.place}</b>
          <sup>{suffix(hud.place)}</sup>
          <small>/{hud.racers}</small>
        </span>
        <span className="pad__lap">
          Lap <b>{hud.lap}</b>/{hud.laps}
        </span>
      </>
    ) : (
      <span className="pad__lap">{game.phase === 'intro' ? 'Get ready…' : 'Tap DRIFT on GO for a rocket start!'}</span>
    );

  return (
    <main
      className={`pad pad--${mode}${stunned ? ' is-stunned' : ''}${finished ? ' is-finished' : ''}${autoGas ? '' : ' has-gas'}`}
      onContextMenu={(e) => e.preventDefault()}
    >
      <header className="pad__bar">
        <span className="tag">{PLAYER_LABELS[me.slot]}</span>
        <div className="pad__status">{status}</div>
        <span className="pad__spacer" />
        {vip && (
          <button className="icon-btn" aria-label="Pause" onClick={() => link.command('pause')}>
            <Icon name="pause" />
          </button>
        )}
        <button className="icon-btn" aria-label="Controls" onClick={() => setMenu(true)}>
          <Icon name="gear" />
        </button>
      </header>

      {/* Portrait only: the race at a glance, above the thumbs. */}
      <section className="pad__dash" aria-hidden>
        <div className="pad__status pad__status--big">{status}</div>
        <div className="pad__held">{holding ? itemById(hud!.item!)?.name : ' '}</div>
        <div className={`pad__meter charge-${charge}`}>
          <i />
          <i />
          <i />
        </div>
      </section>

      {hud?.wrongWay && (
        <div className="pad__banner pad__banner--warn">
          <Icon name="uturn" /> Wrong way!
        </div>
      )}
      {hud?.auto && !finished && (
        <div className="pad__banner pad__banner--warn" role="status">
          A computer is driving. This race sets no records.
        </div>
      )}
      {hud?.incoming && !finished && (
        <div className={`pad__banner pad__banner--giant pad__banner--${hud.incoming === 'flick' ? 'good' : 'warn'}`}>
          <i className="pad__banner-art" dangerouslySetInnerHTML={{ __html: GIANT_ICONS[hud.incoming] }} />
          {INCOMING[hud.incoming]}
        </div>
      )}
      {finished &&
        (hud?.giant ? (
          // Done racing: now the giant.
          <div className="pad__giant">
            <GiantPanel link={link} giant={hud.giant} place={hud.place} vip={vip} />
          </div>
        ) : (
          <div className="pad__finish">
            <b>{ordinal(hud!.place)}</b>
            <span>Finished! Watch the TV.</span>
          </div>
        ))}

      <section
        className={`pad__steer${steering ? ' is-steering' : ''}`}
        ref={zoneRef}
        onPointerDown={onZoneDown}
        onPointerMove={onZoneMove}
        onPointerUp={onZoneUp}
        onPointerCancel={onZoneUp}
        onLostPointerCapture={onZoneUp}
      >
        {mode === 'buttons' ? (
          <div className="arrows" {...arrowHandlers}>
            <span className={arrowSide < 0 ? 'is-down' : ''} aria-label="Steer left">
              <Icon name="left" />
            </span>
            <span className={arrowSide > 0 ? 'is-down' : ''} aria-label="Steer right">
              <Icon name="right" />
            </span>
          </div>
        ) : (
          <>
            <div className="stick" ref={stickRef}>
              <div className="stick__track">
                <i />
              </div>
              <div className="stick__knob" ref={knobRef} />
            </div>
            {tiltAsleep ? (
              <button
                className="btn btn--go pad__wake"
                // Kept from the steering side, which would take the tap as recentring.
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => void chooseMode('tilt').then((ok) => ok || void chooseMode('touch'))}
              >
                Tap to turn on tilt
              </button>
            ) : (
              <p className="pad__hint">
                {mode === 'tilt' ? (centred ? 'Centred' : 'Tilt to steer · tap here to centre') : 'Thumb down anywhere here, slide to steer'}
              </p>
            )}
          </>
        )}
      </section>

      <section className="pad__act">
        <button
          className={`pad-btn pad-btn--item${pressed.item ? ' is-down' : ''}${hud?.rolling ? ' is-rolling' : ''}${holding ? ' is-full' : ''}`}
          {...itemHandlers}
          aria-label={holding ? `Use ${itemById(hud!.item!)?.name} (flick down to throw back)` : 'Use item'}
        >
          <i dangerouslySetInnerHTML={{ __html: itemIcon }} />
          {hud && hud.count > 1 && !hud.rolling && <em>×{hud.count}</em>}
          {!itemIcon && <span>ITEM</span>}
        </button>
        <button className={`pad-btn pad-btn--drift charge-${charge}${pressed.drift ? ' is-down' : ''}`} {...hold('drift')} aria-label="Drift (hold)">
          <span>DRIFT</span>
          {countdown ? (
            <small>tap on GO</small>
          ) : charge ? (
            // The spark level as a count, not only the ring's colour (iPhones cannot buzz it either).
            <small className="pad-btn__pips" aria-hidden>
              {[1, 2, 3].map((n) => (
                <i key={n} className={n <= charge ? 'on' : ''} />
              ))}
            </small>
          ) : (
            <small>hold</small>
          )}
        </button>
        <button className={`pad-btn pad-btn--brake${pressed.brake ? ' is-down' : ''}`} {...hold('brake')} aria-label="Brake and reverse">
          <span>BRAKE</span>
          {holding && <small>Flick ITEM ↓ to throw back</small>}
        </button>
        {!autoGas && (
          <button className={`pad-btn pad-btn--gas${pressed.gas ? ' is-down' : ''}`} {...hold('gas')} aria-label="Accelerate">
            GAS
          </button>
        )}
      </section>

      {game.paused && (
        <div className="sheet">
          <div className="sheet__card">
            <h2>Paused</h2>
            {vip ? (
              <>
                <button className="btn btn--go btn--big" onClick={() => link.command('resume')}>
                  Resume
                </button>
                <button className="btn" onClick={() => link.command('again')}>
                  Restart race
                </button>
                <button className="btn btn--ghost" onClick={() => link.command('lobby')}>
                  Quit to lobby
                </button>
              </>
            ) : (
              <p>Waiting for the host to resume.</p>
            )}
          </div>
        </div>
      )}

      {menu && (
        <div className="sheet" onClick={() => setMenu(false)}>
          <div className="sheet__card" onClick={(e) => e.stopPropagation()}>
            <h2>Controls</h2>
            <div className="field" role="group" aria-label="Steering">
              <span>Steering</span>
              <div className="seg">
                {(['touch', 'tilt', 'buttons'] as SteerMode[]).map((m) => (
                  <button key={m} className={mode === m ? 'is-on' : ''} aria-pressed={mode === m} onClick={() => void chooseMode(m)}>
                    {m === 'touch' ? 'Slide' : m === 'tilt' ? 'Tilt' : 'Arrows'}
                  </button>
                ))}
              </div>
            </div>
            {tiltError && <p className="notice">{tiltError}</p>}
            {mode === 'tilt' && (
              <label className="toggle">
                <input
                  type="checkbox"
                  checked={invertTilt}
                  onChange={(e) => {
                    setInvertTilt(e.target.checked);
                    prefs.set('invertTilt', e.target.checked);
                  }}
                />
                <span>Turns the wrong way? Flip it</span>
              </label>
            )}
            {mode !== 'buttons' && (
              <label className="field">
                <span>Sensitivity: {sens < 0.95 ? 'calm' : sens > 1.05 ? 'quick' : 'normal'}</span>
                <input
                  type="range"
                  min={0.6}
                  max={1.6}
                  step={0.1}
                  value={sens}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setSens(v);
                    prefs.set('sens', v);
                  }}
                />
              </label>
            )}
            <label className="toggle">
              <input
                type="checkbox"
                checked={autoGas}
                onChange={(e) => {
                  setAutoGas(e.target.checked);
                  prefs.set('autoGas', e.target.checked);
                }}
              />
              <span>Accelerate automatically</span>
            </label>
            <label className="toggle">
              <input
                type="checkbox"
                checked={autoDrift}
                onChange={(e) => {
                  setAutoDrift(e.target.checked);
                  prefs.set('autoDrift', e.target.checked);
                }}
              />
              <span>
                Drift by itself
                <small>Hold a hard turn to slide; straighten up for the boost. Up to orange sparks.</small>
              </span>
            </label>
            <label className="toggle">
              <input
                type="checkbox"
                checked={smart}
                onChange={(e) => {
                  setSmart(e.target.checked);
                  prefs.set('smart', e.target.checked);
                }}
              />
              <span>
                Smart steering
                <small>Steers you back near the edges. Drifts stop at orange.</small>
              </span>
            </label>
            {canVibrate() && <VibrationToggle />}
            <p className="dim sheet__tip">
              Flick ITEM downwards to throw your item behind you. Drifting: hold DRIFT and steer into the bend to tighten it, out of it to widen it. Any lean into the bend charges
              fully. Let go for a boost: blue, orange, then purple sparks{canVibrate() ? ', one buzz per colour' : ''}.
            </p>
            <button className="btn btn--go" onClick={() => setMenu(false)}>
              Done
            </button>
          </div>
        </div>
      )}
    </main>
  );
}

function VibrationToggle() {
  const [on, setOn] = useState(hapticsOn());
  return (
    <label className="toggle">
      <input
        type="checkbox"
        checked={on}
        onChange={(e) => {
          setOn(e.target.checked);
          setHaptics(e.target.checked);
        }}
      />
      <span>Vibrate</span>
    </label>
  );
}

let askedFullscreen = false;
/** Full screen on the first touch, where the browser allows it. Either way up works, so the orientation is left free. */
function tryFullscreen() {
  if (askedFullscreen) return;
  askedFullscreen = true;
  const el = document.documentElement;
  if (document.fullscreenElement || !el.requestFullscreen) return;
  el.requestFullscreen({ navigationUI: 'hide' }).catch(() => undefined);
}
