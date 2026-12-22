import {
  BODIES, CHARACTERS, CUPS, MAX_PLAYERS, MAX_ROOM_PLAYERS, PLAYER_COLORS, PLAYER_LABELS, TRACKS, bodyById, characterById, cupTracks, signalBars,
  type PlayerInfo, type RecordsView, type RoomSettings, type RoomView,
} from '@raceoff/shared';
import QRCode from 'qrcode';
import { useEffect, useRef, useState } from 'react';
import { play } from '../audio/sound';
import { api, type TvLink } from '../lib/net';
import { Icon } from '../ui/Icon';
import { Logo } from '../ui/Logo';
import { Face } from '../ui/Racer';
import { RecordsBoard } from '../views/Records';
import type { Director } from './director';
import { SCHEME_HELP } from './keyboard';
import { trackOutline, trackStart } from './trackArt';

const onLoopback = () => ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);

/**
 * Where phones should go: the address set in Settings, this machine on the network, or wherever the TV is.
 * `reachable` is false when that is only this machine's loopback, which no phone can open.
 */
function useJoinBase() {
  const [join, setJoin] = useState({ base: window.location.origin, reachable: !onLoopback() });
  useEffect(() => {
    api.info().then(
      (info) => {
        if (info.publicUrl) return setJoin({ base: info.publicUrl.replace(/\/+$/, ''), reachable: true });
        if (onLoopback() && info.lan[0]) {
          setJoin({ base: `${window.location.protocol}//${info.lan[0]}${window.location.port ? `:${window.location.port}` : ''}`, reachable: true });
        }
      },
      () => undefined,
    );
  }, []);
  return join;
}

type Sheet = 'settings' | 'records' | null;

export function Lobby({ director, link, room, awake, startIn }: { director: Director; link: TvLink; room: RoomView; awake: boolean; startIn: number | null }) {
  const { base, reachable } = useJoinBase();
  const url = `${base}/join/${room.code}`;
  const [qr, setQr] = useState<string | null>(null);
  const [sheet, setSheet] = useState<Sheet>(null);
  useEffect(() => {
    QRCode.toDataURL(url, { margin: 1, width: 640, color: { dark: '#231f2b', light: '#ffffff' } }).then(setQr, () => setQr(null));
  }, [url]);

  const s = room.settings;
  const set = (patch: Partial<RoomSettings>) => {
    play('select');
    link.settings(patch);
  };
  const seats: (PlayerInfo | null)[] = Array.from({ length: MAX_PLAYERS }, (_, i) => room.players.find((p) => p.slot === i) ?? null);
  const locals = room.players.filter((p) => p.local);
  const racers = room.players.filter((p) => p.slot < MAX_PLAYERS);
  const ready = racers.filter((p) => p.ready).length;
  const host = room.players.find((p) => p.id === room.vip);

  return (
    <div className="lobby">
      <section className="lobby__join" aria-label="Join">
        <div className="join-qr">{qr && <img src={qr} alt={`QR code to join at ${url}`} />}</div>
        <div className="join-how">
          <Logo size="s" />
          <h2>Join on your phone</h2>
          <p>Scan the square, or open</p>
          <p className="join-url">{base.replace(/^https?:\/\//, '')}</p>
          <p>and type the code</p>
          <b className="join-code" aria-label={`Room code ${room.code.split('').join(' ')}`}>
            {room.code}
          </b>
        </div>
      </section>

      <div className="lobby__notes">
        <button
          className="btn"
          disabled={room.players.length >= MAX_ROOM_PLAYERS || locals.length >= 2}
          onClick={() => {
            play('join');
            void link.addLocal();
          }}
        >
          <Icon name="keyboard" /> Add a keyboard player
        </button>
        {locals.map((p, i) => (
          <p key={p.id} className="notice notice--paper">
            <b>{p.name}:</b> {SCHEME_HELP[i]}
          </p>
        ))}
        {!reachable && (
          <p className="notice">
            Phones cannot open <b>localhost</b>. Open this screen at the server's network address, or set the phone address in{' '}
            <a href="/settings">Settings</a>.
          </p>
        )}
        {!awake && <p className="notice">Turn off sleep on this screen. It cannot be kept awake from here.</p>}
      </div>

      <div className="lobby__people">
        <NextUp room={room} link={link} />
        <div className="seats">
          {seats.map((p, i) => (
            <Seat key={i} slot={i} player={p} vip={p?.id === room.vip} link={link} director={director} />
          ))}
        </div>
      </div>

      <section className="poster" aria-label="The race">
        <Seg label="Mode" value={s.mode} options={[['gp', 'Grand Prix'], ['race', 'One race']]} onChange={(mode) => set({ mode })} />
        <Event s={s} set={set} />
        <Row label="Speed">
          <Seg label="Speed" value={s.cc} options={[[50, '50cc'], [100, '100cc'], [150, '150cc']]} onChange={(cc) => set({ cc })} />
        </Row>
        <Row label="Laps">
          <Stepper label="laps" value={s.laps} min={1} max={5} onChange={(laps) => set({ laps })} />
        </Row>
        <div className="poster__more">
          <button className="btn" aria-expanded={sheet === 'settings'} onClick={() => setSheet(sheet === 'settings' ? null : 'settings')}>
            <Icon name="gear" /> More
          </button>
          <button className="btn" aria-expanded={sheet === 'records'} onClick={() => setSheet(sheet === 'records' ? null : 'records')}>
            <Icon name="trophy" /> Records
          </button>
        </div>
        <p className="lobby__hint" role="status">
          {room.players.length === 0
            ? 'Waiting for the first player'
            : ready === racers.length
              ? 'Everyone is ready!'
              : `${ready} of ${racers.length} ready.${host ? ` ${host.name} can start by phone.` : ''}`}
        </p>
        <button className="btn btn--go btn--big lobby__start" disabled={room.players.length === 0} onClick={() => director.command('start')}>
          {s.mode === 'gp' ? 'Start the cup' : 'Start the race'}
        </button>
      </section>

      {sheet && (
        <LobbySheet title={sheet === 'settings' ? 'More settings' : 'Hall of Fame'} close={() => setSheet(null)}>
          {sheet === 'records' ? <LobbyRecords /> : <MoreSettings s={s} set={set} people={racers.length} />}
        </LobbySheet>
      )}

      {startIn !== null && (
        <div className="modal">
          <div className="modal__card starting" role="dialog" aria-modal="true" aria-label="Starting soon">
            <p>Starting in</p>
            <b key={startIn}>{startIn}</b>
            <p>
              Not ready yet:{' '}
              {director
                .waitingFor()
                .map((p) => p.name)
                .join(', ')}
            </p>
            <button className="btn btn--big" autoFocus onClick={() => director.command('cancel')}>
              Wait for them
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** The middle of the poster: what is being raced, with arrows to change it. */
function Event({ s, set }: { s: RoomSettings; set: (patch: Partial<RoomSettings>) => void }) {
  const step = <T,>(all: readonly T[], now: T, by: number) => all[(all.indexOf(now) + by + all.length) % all.length];
  const tracks = [...TRACKS.map((t) => t.id), 'random' as const];
  const gp = s.mode === 'gp';
  const cups = CUPS.map((c) => c.id);
  const cup = CUPS.find((c) => c.id === s.cup) ?? CUPS[0];
  const track = TRACKS.find((t) => t.id === s.track);
  const turn = (by: number) => (gp ? set({ cup: step(cups, s.cup, by) }) : set({ track: step(tracks, s.track, by) }));
  const shown = gp ? cupTracks(s.cup) : track ? [track] : [];
  return (
    <div className="event">
      <div className="event__art">
        {shown.map((t) => (
          <span key={t.id} style={{ '--tc': t.color } as React.CSSProperties}>
            <TrackMap id={t.id} />
          </span>
        ))}
        {!shown.length && <span className="event__any">?</span>}
      </div>
      <div className="event__title">
        <button className="icon-btn" aria-label={gp ? 'Previous cup' : 'Previous track'} onClick={() => turn(-1)}>
          <Icon name="left" />
        </button>
        <h2 aria-live="polite">{gp ? cup.name : (track?.name ?? 'Surprise me')}</h2>
        <button className="icon-btn" aria-label={gp ? 'Next cup' : 'Next track'} onClick={() => turn(1)}>
          <Icon name="right" />
        </button>
      </div>
      <p>{gp ? shown.map((t) => t.name).join(', ') : (track?.place ?? 'Any track, picked at the start')}</p>
    </div>
  );
}

/** A card over the free part of the lobby. Escape or its button closes it, and focus goes back where it was. */
function LobbySheet({ title, close, children }: { title: string; close: () => void; children: React.ReactNode }) {
  const card = useRef<HTMLElement>(null);
  const shut = useRef(close);
  shut.current = close;
  useEffect(() => {
    const from = document.activeElement as HTMLElement | null;
    card.current?.focus();
    const onKey = (e: KeyboardEvent) => e.code === 'Escape' && shut.current();
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      from?.focus();
    };
  }, [title]);
  return (
    <section className="lobby__sheet" ref={card} tabIndex={-1} aria-label={title}>
      <header>
        <h2>{title}</h2>
        <button className="btn" onClick={close}>
          Done
        </button>
      </header>
      {children}
    </section>
  );
}

function MoreSettings({ s, set, people }: { s: RoomSettings; set: (patch: Partial<RoomSettings>) => void; people: number }) {
  return (
    <div className="more">
      <Row label="Racers" what={s.racers > people ? `${s.racers - people} driven by computers` : 'No computers'}>
        <Stepper label="racers" value={s.racers} min={Math.max(1, people)} max={8} onChange={(n) => set({ racers: n })} />
      </Row>
      <Row label="Computers" what="How well they drive">
        <Seg label="Computers" value={s.difficulty} options={[['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']]} onChange={(difficulty) => set({ difficulty })} />
      </Row>
      <Row label="Items" what="Frantic gives more of the strong ones">
        <Seg label="Items" value={s.items} options={[['normal', 'Normal'], ['frantic', 'Frantic'], ['off', 'Off']]} onChange={(items) => set({ items })} />
      </Row>
      <Row label="Screen" what="A view each, or one for everyone">
        <Seg label="Screen" value={s.camera} options={[['split', 'Split'], ['shared', 'Shared']]} onChange={(camera) => set({ camera })} />
      </Row>
      <Row label="Giant's Hand" what="Players who have finished reach into the race">
        <Seg label="Giant's Hand" value={s.giants ? 'on' : 'off'} options={[['on', 'On'], ['off', 'Off']]} onChange={(v) => set({ giants: v === 'on' })} />
      </Row>
    </div>
  );
}

function LobbyRecords() {
  const [records, setRecords] = useState<RecordsView | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    api.records().then(setRecords, () => setFailed(true));
  }, []);
  if (failed) return <p>The records could not be loaded.</p>;
  return records ? <RecordsBoard data={records} compact /> : <p>Loading…</p>;
}

/**
 * Who races next and who waits, for a room with more than four players. In the lobby the seats show the four, so
 * only the bench is named, each with a button to remove them.
 */
export function NextUp({ room, link }: { room: RoomView; link?: TvLink }) {
  const bench = room.players.filter((p) => p.slot >= MAX_PLAYERS).sort((a, b) => a.slot - b.slot);
  if (!bench.length) return null;
  const row = (title: string, players: PlayerInfo[]) => (
    <p>
      <b>{title}</b>
      {players.map((p) => (
        <span key={p.id} className={p.connected ? '' : 'is-away'}>
          {p.name}
          {link && (
            <button aria-label={`Remove ${p.name}`} onClick={() => link.kick(p.id)}>
              <Icon name="close" />
            </button>
          )}
        </span>
      ))}
    </p>
  );
  return (
    <div className="next-up">
      {!link && row('Racing next', room.players.filter((p) => p.slot < MAX_PLAYERS))}
      {row(link ? 'Next race' : 'On the bench', bench)}
    </div>
  );
}

/** How well a phone reaches this TV, as bars. Asked once a second, so the lobby itself does not re-render for it. */
function Signal({ director, pid }: { director: Director; pid: string }) {
  const [rtt, setRtt] = useState<number | null>(null);
  useEffect(() => {
    const t = window.setInterval(() => setRtt(director.network()[pid]?.rttMs ?? null), 1000);
    return () => window.clearInterval(t);
  }, [director, pid]);
  if (rtt === null) return null;
  const bars = signalBars(rtt);
  const label = `${['', 'Weak', 'Fair', 'Good'][bars]} connection: ${rtt} ms there and back`;
  return (
    <span className={`signal signal--${bars}`} role="img" aria-label={label} title={label}>
      <i />
      <i />
      <i />
    </span>
  );
}

function Seat({ slot, player, vip, link, director }: { slot: number; player: PlayerInfo | null; vip: boolean; link: TvLink; director: Director }) {
  const colour = { '--pc': PLAYER_COLORS[slot] } as React.CSSProperties;
  if (!player)
    return (
      <div className="seat seat--empty" style={colour}>
        <header>
          <b>{PLAYER_LABELS[slot]}</b>
        </header>
        <p>Free seat</p>
      </div>
    );
  const ch = characterById(player.character);
  const body = bodyById(player.body);
  const cycle = (dir: number, what: 'character' | 'body') => {
    play('select');
    if (what === 'character') {
      const i = CHARACTERS.findIndex((c) => c.id === player.character);
      link.pick(player.id, CHARACTERS[(i + dir + CHARACTERS.length) % CHARACTERS.length].id, player.body);
    } else {
      const i = BODIES.findIndex((b) => b.id === player.body);
      link.pick(player.id, player.character, BODIES[(i + dir + BODIES.length) % BODIES.length].id);
    }
  };
  return (
    <div className={`seat${player.ready ? ' is-ready' : ''}${player.connected ? '' : ' is-away'}`} style={colour}>
      <header>
        <b>{PLAYER_LABELS[slot]}</b>
        <h3>{player.name}</h3>
        <button className="seat__kick" title={`Remove ${player.name}`} aria-label={`Remove ${player.name}`} onClick={() => link.kick(player.id)}>
          <Icon name="close" />
        </button>
      </header>
      <div className="seat__who">
        <Face character={ch.id} />
        {player.local ? (
          <div className="seat__pick">
            <button onClick={() => cycle(-1, 'character')} aria-label="Previous driver">
              <Icon name="left" />
            </button>
            <span>{ch.name}</span>
            <button onClick={() => cycle(1, 'character')} aria-label="Next driver">
              <Icon name="right" />
            </button>
            <button onClick={() => cycle(1, 'body')} aria-label={`Kart: ${body.name}. Change it`}>
              {body.name} <Icon name="right" />
            </button>
          </div>
        ) : (
          <p>
            {ch.name}
            <br />
            {body.name}
            <br />
            {vip && 'Host'}
          </p>
        )}
      </div>
      {player.local ? (
        <button className="seat__state" aria-pressed={player.ready} onClick={() => link.ready(player.id, !player.ready)}>
          {player.ready && <Icon name="check" />}
          {player.ready ? 'Ready' : 'Press when ready'}
        </button>
      ) : (
        <p className="seat__state">
          {player.ready && player.connected && <Icon name="check" />}
          {!player.connected ? 'Phone asleep' : player.ready ? 'Ready' : 'Choosing'}
          {player.connected && <Signal director={director} pid={player.id} />}
        </p>
      )}
    </div>
  );
}

function Row({ label, what, children }: { label: string; what?: string; children: React.ReactNode }) {
  return (
    <div className="row">
      <span className="row__label">
        <b>{label}</b>
        {what && <small>{what}</small>}
      </span>
      {children}
    </div>
  );
}

function Seg<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      {options.map(([v, name]) => (
        <button key={String(v)} role="radio" aria-checked={v === value} className={v === value ? 'is-on' : ''} onClick={() => v !== value && onChange(v)}>
          {name}
        </button>
      ))}
    </div>
  );
}

function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <div className="stepper">
      <button disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))} aria-label={`Fewer ${label}`}>
        −
      </button>
      <b>{value}</b>
      <button disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))} aria-label={`More ${label}`}>
        +
      </button>
    </div>
  );
}

/** A track's outline, printed: an ink edge, a paper road, and a dot at the start. */
function TrackMap({ id }: { id: string }) {
  const start = trackStart(id);
  const d = trackOutline(id);
  return (
    <svg className="track-map" viewBox="0 0 100 64" aria-hidden>
      <path className="track-map__rim" d={d} />
      <path className="track-map__road" d={d} />
      {start && <circle className="track-map__start" cx={start[0]} cy={start[1]} r="4.2" />}
    </svg>
  );
}
