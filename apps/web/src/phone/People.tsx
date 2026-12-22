/** Who is in the room, on the phone: who races next, who is on the bench, and the ways out of the room. */
import { MAX_PLAYERS, PLAYER_COLORS, PLAYER_LABELS, type PlayerInfo, type RoomView } from '@raceoff/shared';
import { useState } from 'react';
import type { PhoneLink } from '../lib/net';
import { Icon } from '../ui/Icon';

export const onBench = (p: PlayerInfo) => p.slot >= MAX_PLAYERS;
export const hasBench = (room: RoomView) => room.players.some(onBench);

/** The next race's line-up and the bench. The host can also remove people. */
export function People({ link, me, room }: { link: PhoneLink; me: PlayerInfo; room: RoomView }) {
  const vip = room.vip === me.id;
  const [ask, setAsk] = useState<string | null>(null);
  const list = (title: string, players: PlayerInfo[]) =>
    players.length > 0 && (
      <>
        <h3>{title}</h3>
        <ul>
          {players.map((p) => (
            <li key={p.id} style={{ '--pc': PLAYER_COLORS[p.slot] } as React.CSSProperties}>
              <span className="tag">{PLAYER_LABELS[p.slot]}</span>
              <b>{p.id === me.id ? 'You' : p.name}</b>
              {!p.connected && <small>Phone asleep</small>}
              {vip && p.id !== me.id && (
                <button
                  className={`btn btn--tiny ${ask === p.id ? 'btn--danger' : 'btn--ghost'}`}
                  aria-label={ask === p.id ? `Yes, remove ${p.name}` : `Remove ${p.name}`}
                  onClick={() => (ask === p.id ? link.kick(p.id) : setAsk(p.id))}
                >
                  {ask === p.id ? 'Sure?' : 'Remove'}
                </button>
              )}
            </li>
          ))}
        </ul>
      </>
    );
  return (
    <section className="people">
      {list('Racing next', room.players.filter((p) => !onBench(p)))}
      {list('On the bench, racing the time after', room.players.filter(onBench))}
    </section>
  );
}

export function LeaveButton({ link, label }: { link: PhoneLink; label?: string }) {
  const [ask, setAsk] = useState(false);
  if (ask)
    return (
      <span className="leave">
        <button className="btn btn--tiny btn--ghost" onClick={() => setAsk(false)}>
          Stay
        </button>
        <button className="btn btn--tiny btn--danger" onClick={() => link.leave()}>
          Leave
        </button>
      </span>
    );
  return label ? (
    <button className="btn btn--ghost" onClick={() => setAsk(true)}>
      {label}
    </button>
  ) : (
    <button className="icon-btn" aria-label="Leave room" onClick={() => setAsk(true)}>
      <Icon name="close" />
    </button>
  );
}

export function PauseSheet({ link, me, room }: { link: PhoneLink; me: PlayerInfo; room: RoomView }) {
  const vip = room.vip === me.id;
  return (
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
            {room.players.length > 1 && <People link={link} me={me} room={room} />}
          </>
        ) : (
          <p>Waiting for the host to resume.</p>
        )}
      </div>
    </div>
  );
}
