/**
 * PROTOTYPE of Last Crumb, the one-screen arena mode, on a page of its own (/arena): no room, no phones, no
 * records. Keyboard and gamepads drive; computers fill the rest. The rules are in packages/game/src/arena.ts and
 * what it is meant to find out in docs/ARENA.md.
 */
import { Arena, ARENA, NO_INPUT, STEP, steerToward, type KartInput } from '@raceoff/game';
import { BODIES, CHARACTERS, PLAYER_COLORS, PLAYER_LABELS } from '@raceoff/shared';
import { useEffect, useRef, useState } from 'react';
import { ArenaView } from './view';
import './arena.css';

const KEYS = [
  { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', drift: 'Space' },
  { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', drift: 'ShiftRight' },
];

interface Shown {
  phase: Arena['phase'];
  count: number;
  left: number;
  alive: number[];
  winner: number | null;
}

export function ArenaPage() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [karts, setKarts] = useState(8);
  const [humans, setHumans] = useState(1);
  const [point, setPoint] = useState(true);
  const [round, setRound] = useState(1);
  const [shown, setShown] = useState<Shown>({ phase: 'countdown', count: 3, left: ARENA.limit, alive: [], winner: null });
  const pointing = useRef(point);
  pointing.current = point;
  const racers = CHARACTERS.slice(0, karts).map((c, i) => ({ character: c.id, body: BODIES[i % BODIES.length].id, cpu: i >= humans }));

  useEffect(() => {
    const down = new Set<string>();
    const onDown = (e: KeyboardEvent) => {
      if (KEYS.some((k) => Object.values(k).includes(e.code))) e.preventDefault();
      down.add(e.code);
      if (e.code === 'Enter' && !e.repeat && !(e.target instanceof HTMLButtonElement)) setRound((r) => r + 1);
      if (e.code === 'KeyT' && !e.repeat) setPoint((p) => !p);
    };
    const onUp = (e: KeyboardEvent) => down.delete(e.code);
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);

    const arena = new Arena({ seed: (Math.random() * 1e9) | 0, racers });
    let view: ArenaView | null = null;
    let raf = 0;
    let closed = false;
    let last = performance.now();
    let acc = 0;
    let sent = '';
    const input = (i: number): KartInput => {
      const k = arena.karts[i];
      const s = KEYS[i];
      const pad = navigator.getGamepads?.()[i];
      let x = pad?.axes[0] ?? 0;
      let y = pad?.axes[1] ?? 0;
      let drift = !!pad?.buttons[0]?.pressed;
      if (s) {
        x += +down.has(s.right) - +down.has(s.left);
        y += +down.has(s.down) - +down.has(s.up);
        drift ||= down.has(s.drift);
      }
      // The camera looks along -z with +x to its right, so the screen's axes are the table's.
      if (pointing.current) return steerToward(k, x, y, drift);
      return { ...NO_INPUT, steer: Math.max(-1, Math.min(1, x)), gas: y < 0.5, brake: y >= 0.5, drift, digital: true };
    };
    void ArenaView.create(canvas.current!, arena).then((v) => {
      if (closed) return v.dispose();
      view = v;
      (window as unknown as { arena: unknown }).arena = { arena, view: v };
      last = performance.now();
      const tick = (now: number) => {
        raf = requestAnimationFrame(tick);
        const dt = Math.min(0.1, (now - last) / 1000);
        last = now;
        for (acc += dt; acc >= STEP; acc -= STEP) {
          for (let i = 0; i < humans; i++) arena.setInput(i, input(i));
          arena.step();
          v.events(arena.events);
        }
        v.render(acc / STEP, dt);
        const next: Shown = {
          phase: arena.phase, count: Math.ceil(arena.countdown), left: Math.max(0, Math.ceil(ARENA.limit - arena.time)), alive: arena.alive,
          winner: arena.phase === 'over' ? (arena.karts.find((k) => arena.placeOf(k.index) === 1)?.index ?? null) : null,
        };
        const key = JSON.stringify(next);
        if (key !== sent) {
          sent = key;
          setShown(next);
        }
      };
      raf = requestAnimationFrame(tick);
    });
    return () => {
      closed = true;
      cancelAnimationFrame(raf);
      view?.dispose();
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
    // A new round, or a new line-up, starts afresh; `racers` follows from these.
  }, [karts, humans, round]);

  const name = (i: number) => CHARACTERS[i].name;
  return (
    <main className="arena">
      <canvas ref={canvas} />
      <ol className="arena__who" aria-label="Still in">
        {racers.map((r, i) => (
          <li key={r.character} className={shown.alive.includes(i) ? '' : 'is-out'} style={{ '--pc': r.cpu ? '#fff5e1' : PLAYER_COLORS[i] } as React.CSSProperties}>
            {r.cpu ? '' : `${PLAYER_LABELS[i]} `}{name(i)}
          </li>
        ))}
      </ol>
      {shown.phase === 'play' && <div className="arena__time">{shown.left}</div>}
      {shown.phase === 'countdown' && <div className="arena__big" role="status">{shown.count}</div>}
      {shown.phase === 'over' && <div className="arena__big" role="status">{shown.winner === null ? 'Nobody' : name(shown.winner)} wins!</div>}
      <form className="arena__bar" onSubmit={(e) => e.preventDefault()}>
        <strong>Last Crumb</strong> <span>Prototype. Stay on the biscuit. Time up: nearest the jam wins.</span>
        <label>Karts <input type="number" min={2} max={8} value={karts} onChange={(e) => setKarts(Math.min(8, Math.max(2, +e.target.value || 2)))} /></label>
        <label>Players <input type="number" min={0} max={4} value={humans} onChange={(e) => setHumans(Math.min(4, Math.max(0, +e.target.value || 0)))} /></label>
        <button type="button" aria-pressed={point} onClick={() => setPoint(!point)}>{point ? 'Push where you want to go' : 'Steer left and right'} (T)</button>
        <button type="button" onClick={() => setRound(round + 1)}>New round (Enter)</button>
      </form>
    </main>
  );
}
