import { lazy, Suspense, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useLocation } from 'wouter';
import { music, songFor } from '../audio/music';
import { audioReady, play, setVolumes, unlockAudio, watchAudio } from '../audio/sound';
import { GameView } from '../game3d/view';
import { loadModels } from '../game3d/models';
import { api, TvLink, useLink } from '../lib/net';
import { options, reducedMotion } from '../lib/options';
import { tvKey } from '../lib/storage';
import { useWakeLock } from '../lib/wakeLock';
import { Loading } from '../App';
import { Icon } from '../ui/Icon';
import { Logo } from '../ui/Logo';
import { Director } from './director';
import { Hud } from './hud';
import { Lobby } from './Lobby';
import { IntroCard, PauseMenu, Podium, Results, Standings } from './Screens';
import '../styles/tv.css';
import '../styles/hud.css';
import '../styles/screens.css';

/** /tv: make a room and move to it. */
/** Loaded the first time F5 is pressed. */
const DevPanel = lazy(async () => ({ default: (await import('./dev/DevPanel')).DevPanel }));

export function NewRoom() {
  const [, go] = useLocation();
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    api.createRoom().then(
      ({ code, key }) => {
        tvKey.set(code, key);
        go(`/tv/${code}`, { replace: true });
      },
      (e: Error) => setError(e.message),
    );
  }, [go]);
  if (error)
    return (
      <div className="screen-center">
        <Logo />
        <p className="notice">{error}</p>
        <button className="btn btn--go" onClick={() => window.location.reload()}>
          Try again
        </button>
      </div>
    );
  return <Loading text="Building the track…" />;
}

export function Tv({ code }: { code: string }) {
  const key = tvKey.get(code);
  const [, go] = useLocation();
  if (!key)
    return (
      <div className="screen-center">
        <Logo />
        <p>Room {code} is being shown on another screen.</p>
        <button className="btn btn--go" onClick={() => go('/tv')}>
          Start a new room here
        </button>
      </div>
    );
  return <TvRoom code={code} roomKey={key} />;
}

function TvRoom({ code, roomKey }: { code: string; roomKey: string }) {
  const link = useMemo(() => new TvLink(code, roomKey), [code, roomKey]);
  const snap = useLink(link);
  const awake = useWakeLock();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hudRef = useRef<HTMLDivElement>(null);
  const [director, setDirector] = useState<Director | null>(null);
  const [sound, setSound] = useState(audioReady());
  const { muted, motion } = useSyncExternalStore(options.subscribe, options.get);
  const [lost, setLost] = useState(false);
  const [, go] = useLocation();
  // The corner buttons get out of the way once nobody is at the mouse.
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    let t = window.setTimeout(() => setIdle(true), 3000);
    const wake = () => {
      setIdle(false);
      window.clearTimeout(t);
      t = window.setTimeout(() => setIdle(true), 3000);
    };
    window.addEventListener('pointermove', wake);
    window.addEventListener('keydown', wake);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('pointermove', wake);
      window.removeEventListener('keydown', wake);
    };
  }, []);

  const [dev, setDev] = useState(false);
  const [models, setModels] = useState(false);
  useEffect(() => {
    void loadModels().then(() => setModels(true));
  }, []);

  useEffect(() => {
    if (!models) return;
    const canvas = canvasRef.current!;
    const view = new GameView(canvas);
    const hud = new Hud(hudRef.current!);
    view.onTags = (tags) => hud.tags(tags);
    const d = new Director(link, view, hud);
    // No picture: hold the race until it is back, unless someone had paused it already or nobody is looking.
    let held = false;
    view.onLost = (gone) => {
      setLost(gone);
      const st = d.getState();
      if (gone) {
        held = !st.paused && (st.phase === 'race' || st.phase === 'intro');
        if (held) d.setPaused(true);
      } else if (held && !document.hidden) d.setPaused(false);
    };
    d.begin();
    setDirector(d);
    // A handle for poking at the game from the console while developing.
    // In production too when asked for, so browser tests can drive the karts (director.autopilot).
    if (import.meta.env.DEV || testMode()) (window as unknown as { raceoff: unknown }).raceoff = { link, director: d, view, hud };
    // Render counters for measuring in a browser, dev or production.
    (window as unknown as { __RACEOFF_DIAG__: unknown }).__RACEOFF_DIAG__ = () => ({ ...view.diag(), phase: d.getState().phase, karts: d.diag() });
    const ro = new ResizeObserver(() => {
      view.resize();
    });
    ro.observe(canvas);
    return () => {
      ro.disconnect();
      d.end();
      hud.root.remove();
      view.dispose();
    };
  }, [link, models]);

  useEffect(() => {
    if (director && snap?.room) director.setRoom(snap.room);
  }, [director, snap?.room]);

  // The browser can take sound away again (another app, a sleeping TV): the prompt comes back when it does.
  useEffect(() => {
    const apply = () => setVolumes(options.get());
    apply();
    watchAudio(() => setSound(audioReady()));
    const stop = options.subscribe(apply);
    return () => {
      watchAudio(() => {});
      stop();
    };
  }, []);

  // Another screen took the room over, or it closed: stop racing, rendering and playing sound behind the notice.
  const over = snap?.status === 'ended' || snap?.status === 'rejected';
  useEffect(() => {
    if (over) director?.end();
  }, [over, director]);

  // Keys for the TV itself: full screen, pause.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const at = e.target as HTMLInputElement | null;
      if (at?.tagName === 'INPUT' && at.type !== 'range') return;
      // Keyboard players never click: any key unlocks the sound too.
      if (!audioReady()) enableSound();
      // Ctrl+R still reloads the page.
      if (e.code === 'F5' && !e.ctrlKey && !e.repeat) {
        e.preventDefault();
        setDev((on) => !on);
      }
      if (e.code === 'KeyF' && !e.repeat) toggleFullscreen();
      if (e.code === 'KeyM' && !e.repeat) toggleMute();
      if ((e.code === 'Escape' || e.code === 'KeyP') && director && !lost) {
        const st = director.getState();
        if (st.startIn !== null) director.command('cancel');
        if (st.phase === 'race' || st.phase === 'intro') director.setPaused(!st.paused);
      }
    };
    window.addEventListener('keydown', onKey);
    // A hidden tab stops drawing, which freezes the race but not the engines' drone: pause it properly.
    const onHide = () => {
      const st = director?.getState();
      if (document.hidden && director && (st?.phase === 'race' || st?.phase === 'intro')) director.setPaused(true);
    };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [director, lost]);

  const enableSound = () => {
    void unlockAudio().then(() => {
      setSound(audioReady());
      const st = director?.getState();
      if (!st) return;
      if (st.phase === 'lobby') music.play('menu');
      else if (st.phase === 'results' || st.phase === 'standings') music.play('results');
      else if (st.phase === 'podium') music.play('podium');
      else music.play(songFor(st.track));
    });
  };

  if (snap?.status === 'rejected')
    return (
      <div className="screen-center">
        <Logo />
        <p>{snap.reason === 'no_room' ? `Room ${code} has closed.` : 'This screen can no longer show that room.'}</p>
        <button className="btn btn--go" onClick={() => go('/tv')}>
          Start a new room
        </button>
      </div>
    );
  if (snap?.status === 'ended')
    return (
      <div className="screen-center">
        <Logo />
        <p>{snap.reason === 'replaced' ? 'This room was opened on another screen.' : 'The room has closed.'}</p>
        <button className="btn btn--go" onClick={() => go('/tv')}>
          Start a new room
        </button>
      </div>
    );

  return (
    <div className={`tv${reducedMotion(motion) ? ' is-calm' : ''}`} onPointerDown={() => !audioReady() && enableSound()}>
      <canvas ref={canvasRef} className="tv__canvas" />
      <div ref={hudRef} className="tv__hud" />
      {director && snap?.room && <TvOverlay director={director} link={link} room={snap.room} awake={awake} />}
      {!models && <p className="notice notice--paper tv__status">Unpacking the toys…</p>}
      {lost && <Restoring />}
      {dev && director && (
        <Suspense>
          <DevPanel director={director} room={snap?.room ?? null} close={() => setDev(false)} />
        </Suspense>
      )}
      {snap?.status === 'reconnecting' && <p className="notice tv__status" role="status">Reconnecting…</p>}
      <div className={`tv__corner${idle && sound ? ' is-idle' : ''}`}>
        {!sound && (
          <button className="btn" onClick={enableSound}>
            <Icon name="sound" /> Click for sound
          </button>
        )}
        {sound && (
          <button className="icon-btn" onClick={toggleMute} title={muted ? 'Sound on (M)' : 'Mute (M)'} aria-label="Mute" aria-pressed={muted}>
            <Icon name={muted ? 'muted' : 'sound'} />
          </button>
        )}
        <button className="icon-btn" onClick={toggleFullscreen} title="Full screen (F)" aria-label="Full screen">
          <Icon name="fullscreen" />
        </button>
      </div>
    </div>
  );
}

/** Shown while the browser has taken the graphics away. It usually gives them back in a moment; if not, offer a reload. */
function Restoring() {
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setStuck(true), 5000);
    return () => window.clearTimeout(t);
  }, []);
  return (
    <div className="modal tv__restoring" role="alert">
      <div className="modal__card">
        <h2>Bringing the picture back</h2>
        <p>{stuck ? 'The picture has not come back. Reload to go back to the lobby. The room and its players stay.' : 'The race waits until it is back.'}</p>
        {stuck && (
          <button className="btn btn--go" autoFocus onClick={() => window.location.reload()}>
            Reload
          </button>
        )}
      </div>
    </div>
  );
}

function toggleMute() {
  options.set({ muted: !options.get().muted });
}

function toggleFullscreen() {
  if (document.fullscreenElement) void document.exitFullscreen();
  else void document.documentElement.requestFullscreen?.().catch(() => undefined);
}

function TvOverlay({ director, link, room, awake }: { director: Director; link: TvLink; room: import('@raceoff/shared').RoomView; awake: boolean }) {
  const st = useSyncExternalStore(director.subscribe, director.getState);
  useEffect(() => {
    if (st.phase === 'results' || st.phase === 'standings') play('select');
  }, [st.phase]);
  switch (st.phase) {
    case 'lobby':
      return <Lobby director={director} link={link} room={room} awake={awake} startIn={st.startIn} />;
    case 'intro':
      return (
        <>
          <IntroCard state={st} room={room} />
          {st.paused && <PauseMenu director={director} />}
        </>
      );
    case 'race':
      return st.paused ? <PauseMenu director={director} /> : null;
    case 'results':
      return <Results state={st} director={director} room={room} />;
    case 'standings':
      return <Standings state={st} director={director} room={room} />;
    case 'podium':
      return <Podium state={st} director={director} room={room} />;
  }
}

function testMode() {
  try {
    return window.localStorage.getItem('raceoff:test') === '1';
  } catch {
    return false;
  }
}
