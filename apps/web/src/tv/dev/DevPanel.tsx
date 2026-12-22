/**
 * The developer panel: F5 on the TV. Frame costs, connections, picture settings, and live changes to how the karts
 * and computers drive. A race it has slowed, sped up or retuned sets no records.
 */
import { ITEMS, type ItemId, type RoomView } from '@raceoff/shared';
import { useEffect, useReducer, useRef, useState, useSyncExternalStore } from 'react';
import { TIERS, type QualityMode } from '../../game3d/quality';
import type { Look } from '../../game3d/view';
import { options, reducedMotion } from '../../lib/options';
import type { Director } from '../director';
import './dev.css';
import { Tuning, type Knob } from './tuning';

const TABS = ['Speed', 'Phones', 'Picture', 'Driving', 'Computers', 'Race'] as const;
type Tab = (typeof TABS)[number];
const SURFACES = ['nothing', 'road', 'rough', 'slick', 'sticky', 'boost', 'water', 'sand'];

/** One for the page, so closing the panel keeps the changes on. */
const tuning = new Tuning();

export function DevPanel({ director, room, close }: { director: Director; room: RoomView | null; close: () => void }) {
  const [tab, setTab] = useState<Tab>('Speed');
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const state = useSyncExternalStore(director.subscribe, director.getState);

  // Live numbers four times a second: often enough to watch, seldom enough not to be what is measured.
  useEffect(() => {
    const t = window.setInterval(redraw, 250);
    return () => window.clearInterval(t);
  }, []);
  useEffect(() => {
    director.dev.tune = (race) => (tuning.attach(race), tuning.changed);
    tuning.attach(director.currentRace);
  }, [director]);

  const tune = (change: () => void) => {
    change();
    director.dev.touch();
    redraw();
  };
  const race = director.currentRace;
  const knobs = (group: Knob['group'], prefix = '') =>
    tuning.knobs
      .filter((k) => k.group === group && k.id.startsWith(prefix))
      .map((k) => <Slider key={k.id} label={k.label} hint={k.hint} base={k.base} min={k.min} max={k.max} step={k.step} value={tuning.get(k.id)} onChange={(v) => tune(() => tuning.set(k.id, v))} />);

  return (
    <section className="dev" aria-label="Developer panel" onKeyDown={(e) => e.code !== 'F5' && e.stopPropagation()}>
      <header>
        <strong>Developer panel</strong>
        {(tuning.changed || director.dev.speed !== 1 || (state.phase === 'race' && director.dev.isTouched())) && <span className="dev__flag">No records</span>}
        <button onClick={close} aria-label="Close">F5 ✕</button>
      </header>
      <nav role="tablist">
        {TABS.map((t) => (
          <button key={t} role="tab" aria-selected={t === tab} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </nav>
      <div className="dev__body" role="tabpanel">
        {tab === 'Speed' && <Performance director={director} />}
        {tab === 'Phones' && <Phones director={director} room={room} />}
        {tab === 'Picture' && <Picture director={director} />}
        {tab === 'Driving' && (
          <>
            <h3>Every kart</h3>
            {knobs('Kart')}
            <h3>Steering and drift</h3>
            {knobs('Steering and drift')}
            <Share redraw={redraw} touch={director.dev.touch} />
          </>
        )}
        {tab === 'Computers' && (
          <>
            <p>Changing the “{room?.settings.difficulty ?? 'normal'}” computers, the ones in this room.</p>
            {knobs('Computers', `${room?.settings.difficulty ?? 'normal'}.`)}
            <Share redraw={redraw} touch={director.dev.touch} />
          </>
        )}
        {tab === 'Race' && (
          <>
            <Choice label="Time" value={director.dev.speed} all={[0.1, 0.25, 0.5, 1, 2, 4]} name={(v) => `${v}×`} onChange={(v) => (director.dev.setSpeed(v), redraw())} />
            <div className="dev__row">
              <button disabled={state.phase !== 'race'} onClick={() => director.setPaused(!state.paused)}>{state.paused ? 'Run' : 'Pause'}</button>
              <button disabled={state.phase !== 'race' || !state.paused} onClick={() => director.dev.step()}>One step</button>
              <button disabled={state.phase !== 'race'} onClick={() => (director.dev.touch(), race?.endNow())}>End race</button>
            </div>
            <label className="dev__check">
              <input type="checkbox" checked={director.autopilot} onChange={(e) => ((director.autopilot = e.target.checked), director.dev.touch(), redraw())} /> Computers drive the players’ karts
            </label>
            <div className="dev__row">
              {ITEMS.map((i) => (
                <button key={i.id} disabled={state.phase !== 'race'} onClick={() => give(director, i.id)} title={`Give player 1: ${i.name}`}>{i.name}</button>
              ))}
            </div>
            <table>
              <thead><tr><th>Kart</th><th>Speed</th><th>On</th><th>Steer</th><th>Drift</th><th>Lap</th></tr></thead>
              <tbody>
                {race?.karts.map((k) => (
                  <tr key={k.index} className={k.cpu ? '' : 'is-human'}>
                    <td>{k.place}. {k.name}</td>
                    <td>{k.speed.toFixed(1)} / {k.params.maxSpeed.toFixed(1)}</td>
                    <td>{k.grounded ? SURFACES[k.surface] : 'air'}</td>
                    <td>{k.input.steer.toFixed(2)}</td>
                    <td>{k.driftDir ? k.driftCharge.toFixed(1) : ''}</td>
                    <td>{k.lapTimes.length + 1}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>
    </section>
  );
}

function give(director: Director, item: ItemId) {
  const k = director.currentRace?.karts.find((x) => !x.cpu);
  if (!k) return;
  director.dev.touch();
  k.item = item;
  k.itemCount = item.endsWith('3') ? 3 : 1;
  k.rollT = 0;
}

function Performance({ director }: { director: Director }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  // Its own clock: every frame the browser shows, for the last four seconds or so.
  useEffect(() => {
    const times: number[] = [];
    let last = 0;
    let raf = requestAnimationFrame(function tick(now) {
      raf = requestAnimationFrame(tick);
      if (last) times.push(now - last);
      last = now;
      if (times.length > 240) times.shift();
      const g = canvas.current?.getContext('2d');
      if (!g || times.length % 4) return;
      const { width: w, height: h } = g.canvas;
      g.clearRect(0, 0, w, h);
      for (const [i, t] of times.entries()) {
        g.fillStyle = t > 34 ? '#f2452d' : t > 17.5 ? '#c98a00' : '#2f8a3a';
        const y = Math.min(h, (t / 50) * h);
        g.fillRect((i / 240) * w, h - y, Math.max(1, w / 240 - 0.5), y);
      }
      g.fillStyle = '#231f2b88';
      g.fillRect(0, h - (16.7 / 50) * h, w, 1);
      g.fillRect(0, h - (33.3 / 50) * h, w, 1);
    });
    return () => cancelAnimationFrame(raf);
  }, []);
  const d = director.view.diag();
  const n = (v: number) => v.toLocaleString('en');
  const memory = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
  return (
    <>
      <canvas ref={canvas} width={720} height={150} className="dev__graph" role="img" aria-label="Time between frames, last 240 frames" />
      <p>Lines at 60 and 30 pictures a second.</p>
      <Facts
        rows={[
          ['Frame, middle / slowest 5%', `${d.frameMs.p50.toFixed(1)} / ${d.frameMs.p95.toFixed(1)} ms`],
          ['Pictures a second', d.frameMs.p50 ? (1000 / d.frameMs.p50).toFixed(0) : '-'],
          ['Race sums', `${director.dev.simMs.toFixed(2)} ms`],
          ['Draw calls', `${n(d.calls)} (aim: under 700)`],
          ['Triangles', `${n(d.triangles)} (aim: under 1,500,000)`],
          ['Shapes / textures / programs', `${d.geometries} / ${d.textures} / ${d.programs}`],
          ['Shader builds, last at frame', `${d.compiles.total}, ${d.compiles.lastFrame} of ${d.compiles.frame}`],
          ['Drawn at', `${d.buffer}, smoothing ${d.msaa}×`],
          ['Quality', `${d.quality.mode}, now ${d.quality.tier} (step ${d.quality.level})`],
          ['Shadow map', `${d.shadow.size}, ${d.shadow.texelCm} cm a dot`],
          ...(memory ? [['Script memory', `${(memory.usedJSHeapSize / 1e6).toFixed(0)} MB`] as [string, string]] : []),
        ]}
      />
    </>
  );
}

function Phones({ director, room }: { director: Director; room: RoomView | null }) {
  const net = director.network();
  const phones = room?.players.filter((p) => !p.local) ?? [];
  if (!phones.length) return <p>No phones in the room.</p>;
  return (
    <>
      <table>
        <thead><tr><th>Phone</th><th>There and back</th><th>Inputs a second</th><th>Last input</th></tr></thead>
        <tbody>
          {phones.map((p) => {
            const n = net[p.id];
            return (
              <tr key={p.id}>
                <td>{p.name}{p.connected ? '' : ' (gone)'}</td>
                <td>{n?.rttMs != null ? `${Math.round(n.rttMs)} ms` : '-'}</td>
                <td>{n?.hz ?? '-'}</td>
                <td>{n?.ageMs != null ? `${n.ageMs} ms ago` : '-'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p>There and back is phone, server, TV, server, phone. About half of it is felt when steering.</p>
    </>
  );
}

const LOOK: [keyof Look, string, number][] = [
  ['sun', 'Sun', 3], ['hemi', 'Sky light', 3], ['env', 'Reflections', 3], ['saturation', 'Colour', 2], ['contrast', 'Contrast', 2],
  ['vignette', 'Dark corners', 1], ['bloom', 'Glow', 2], ['dof', 'Distance blur', 12],
];

function Picture({ director }: { director: Director }) {
  const { view } = director;
  const [look, setLook] = useState<Partial<Look>>(view.look);
  const o = useSyncExternalStore(options.subscribe, options.get);
  const own = view.themeLook;
  const change = (l: Partial<Look>) => {
    view.setLook(l);
    setLook(l);
  };
  return (
    <>
      <Choice<QualityMode> label="Quality" value={o.quality} all={['auto', ...TIERS]} onChange={(quality) => options.set({ quality })} />
      <Choice label="Camera motion" value={reducedMotion(o.motion) ? 'reduced' : 'full'} all={['full', 'reduced'] as const} onChange={(motion) => options.set({ motion })} />
      <h3>Light and colour of this track</h3>
      {LOOK.map(([key, label, max]) => (
        <Slider key={key} label={label} base={own[key]} min={0} max={max} step={0.01} value={look[key] ?? own[key]} onChange={(v) => change({ ...look, [key]: v })} />
      ))}
      <div className="dev__row">
        <button onClick={() => change({})}>Reset picture</button>
        <button onClick={() => void navigator.clipboard?.writeText(JSON.stringify({ ...own, ...look }, null, 1))}>Copy values</button>
      </div>
    </>
  );
}

function Share({ redraw, touch }: { redraw: () => void; touch: () => void }) {
  const [text, setText] = useState('');
  const [bad, setBad] = useState(false);
  return (
    <>
      <div className="dev__row">
        <button onClick={() => (tuning.reset(), redraw())}>Reset all driving values</button>
        <button onClick={() => setText(tuning.export())}>Show changes</button>
        <button disabled={!text} onClick={() => (setBad(!tuning.import(text)), touch(), redraw())}>Use these</button>
      </div>
      <textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} aria-label="Changed values" placeholder="Changed values appear here. Paste some to use them." />
      {bad && <p role="alert">That could not be read.</p>}
    </>
  );
}

function Slider({ label, hint, base, value, onChange, ...range }: { label: string; hint?: string; base: number; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  return (
    <label className={`dev__slider${value !== base ? ' is-changed' : ''}`} title={hint}>
      <span>{label}</span>
      <input type="range" {...range} value={value} onChange={(e) => onChange(+e.target.value)} onDoubleClick={() => onChange(base)} />
      <output>{value.toFixed(2)}</output>
    </label>
  );
}

function Choice<T extends string | number>({ label, value, all, name = String, onChange }: { label: string; value: T; all: readonly T[]; name?: (v: T) => string; onChange: (v: T) => void }) {
  return (
    <div className="dev__row" role="group" aria-label={label}>
      <span>{label}</span>
      {all.map((v) => (
        <button key={v} aria-pressed={v === value} onClick={() => onChange(v)}>{name(v)}</button>
      ))}
    </div>
  );
}

function Facts({ rows }: { rows: [string, string][] }) {
  return <dl>{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
}
