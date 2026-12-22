/** How long arena rounds last and who wins them, from many computer-only rounds: `npx tsx scripts/arena-stats.ts [rounds]`. */
import { Arena } from '../packages/game/src/arena';
import { BODIES, CHARACTERS } from '../packages/shared/src/roster';

const rounds = Number(process.argv[2] ?? 300);
for (const n of [2, 3, 4, 6, 8]) {
  const times: number[] = [];
  const firsts: number[] = [];
  let draws = 0;
  const wins = new Map<string, [won: number, ran: number]>();
  for (let seed = 1; seed <= rounds; seed++) {
    // Shuffled by the seed so every driver and body meets every other.
    const racers = Array.from({ length: n }, (_, i) => ({ character: CHARACTERS[(seed * 3 + i) % CHARACTERS.length].id, body: BODIES[(seed + i * 2 + Math.floor(seed / 8)) % BODIES.length].id, cpu: true }));
    const a = new Arena({ seed, racers });
    let first = 0;
    while (a.phase !== 'over') {
      a.step();
      if (!first && a.out.length) first = a.time;
    }
    times.push(a.time);
    firsts.push(first);
    if (!a.alive.length) draws++;
    racers.forEach((r, i) => {
      const w = wins.get(r.body) ?? [0, 0];
      w[0] += a.placeOf(i) === 1 ? 1 : 0;
      w[1]++;
      wins.set(r.body, w);
    });
  }
  const at = (l: number[], q: number) => l.sort((x, y) => x - y)[Math.floor(l.length * q)].toFixed(0);
  console.log(`${n} karts: round ${at(times, 0.1)}/${at(times, 0.5)}/${at(times, 0.9)} s (10/50/90%), first out ${at(firsts, 0.5)} s, shared wins ${((draws / rounds) * 100).toFixed(0)}%, body win rate ${[...wins].map(([b, [w, r]]) => `${b} ${((w / r) * 100).toFixed(0)}%`).join(' ')} (even would be ${(100 / n).toFixed(0)}%)`);
}
