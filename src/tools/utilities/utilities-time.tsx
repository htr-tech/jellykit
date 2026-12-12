import { useEffect, useRef, useState, type ComponentType } from 'react';
import { Flag, Pause, Play, RotateCcw } from 'lucide-react';
import {
  Button, Checkbox, CopyButton, Field, NumberInput, SegmentedControl,
  ToolActions, ToolPage, useHotkey, useToolStatus,
} from '../shared/kit';


function fmtTimer(ms: number, centis = false): string {
  const sec = Math.max(0, ms) / 1000;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  const cs = Math.floor((ms % 1000) / 10);
  return `${h ? `${h}:` : ''}${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}${centis ? `.${String(cs).padStart(2, '0')}` : ''}`;
}

function playChime() {
  try {
    const ctx = new AudioContext();
    [0, 0.35, 0.7].forEach((delay) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + delay);
      gain.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + delay + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + delay + 0.25);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + delay);
      osc.stop(ctx.currentTime + delay + 0.3);
    });
    setTimeout(() => void ctx.close(), 1500);
  } catch {}
}

function TimerTool({ initialMode = 'stopwatch' }: { initialMode?: 'stopwatch' | 'timer' | 'pomodoro' }) {
  const [mode, setMode] = useState<'stopwatch' | 'timer' | 'pomodoro'>(initialMode);
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [laps, setLaps] = useState<number[]>([]);
  const [minutes, setMinutes] = useState(5);
  const [seconds, setSeconds] = useState(0);
  const [focusMin, setFocusMin] = useState(25);
  const [shortMin, setShortMin] = useState(5);
  const [longMin, setLongMin] = useState(15);
  const [phase, setPhase] = useState<'focus' | 'short' | 'long'>('focus');
  const [round, setRound] = useState(1);
  const [sound, setSound] = useState(true);
  const [done, setDone] = useState(false);
  const baseElapsed = useRef(0);
  const startedAt = useRef(0);

  const totalMs = mode === 'timer'
    ? (minutes * 60 + seconds) * 1000
    : mode === 'pomodoro'
      ? (phase === 'focus' ? focusMin : phase === 'short' ? shortMin : longMin) * 60000
      : 0;
  const remaining = totalMs - elapsed;

  useEffect(() => {
    if (!running) return;
    startedAt.current = performance.now();
    const id = setInterval(() => setElapsed(baseElapsed.current + performance.now() - startedAt.current), mode === 'stopwatch' ? 31 : 200);
    return () => {
      clearInterval(id);
      baseElapsed.current += performance.now() - startedAt.current;
    };
  }, [running, mode]);

  useEffect(() => {
    if (mode === 'stopwatch' || !running || remaining > 0) return;
    if (sound) playChime();
    if (mode === 'timer') {
      setRunning(false);
      setDone(true);
      return;
    }
    const next = phase === 'focus' ? (round % 4 === 0 ? 'long' : 'short') : 'focus';
    if (phase !== 'focus') setRound((r) => r + 1);
    setPhase(next);
    baseElapsed.current = 0;
    startedAt.current = performance.now();
    setElapsed(0);
  }, [remaining, running, mode, sound, phase, round]);

  const reset = () => {
    setRunning(false);
    baseElapsed.current = 0;
    setElapsed(0);
    setLaps([]);
    setDone(false);
    if (mode === 'pomodoro') { setPhase('focus'); setRound(1); }
  };
  const toggle = () => {
    if (mode !== 'stopwatch' && !running && remaining <= 0) reset();
    setDone(false);
    setRunning((r) => !r);
  };
  useHotkey('space', toggle);

  const display = mode === 'stopwatch'
    ? fmtTimer(elapsed, true)
    : fmtTimer(1000 * Math.ceil(Math.max(0, remaining) / 1000));

  useEffect(() => {
    const prev = document.title;
    if (running && mode !== 'stopwatch') document.title = `${display} · ${mode === 'pomodoro' ? (phase === 'focus' ? 'Focus' : 'Break') : 'Timer'}`;
    return () => { document.title = prev; };
  }, [display, running, mode, phase]);

  useToolStatus(done
    ? { text: 'Time’s up', tone: 'success' }
    : running
      ? mode === 'pomodoro'
        ? { text: `Round ${round} · ${phase === 'focus' ? 'focus' : 'break'}`, tone: 'busy' }
        : { text: 'Running', tone: 'busy' }
      : 'Space to start / pause');

  const lapDeltas = laps.map((l, i) => l - (laps[i - 1] ?? 0));
  const progress = totalMs ? Math.min(1, elapsed / totalMs) : 0;

  return (
    <ToolPage>
      <ToolActions>
        <Button variant="ghost" icon={RotateCcw} onClick={reset}>Reset</Button>
        {mode === 'stopwatch' && (
          <Button icon={Flag} disabled={!running} onClick={() => setLaps((prev) => [...prev, elapsed])}>Lap</Button>
        )}
        <Button variant="primary" icon={running ? Pause : Play} onClick={toggle}>
          {running ? 'Pause' : elapsed ? 'Resume' : 'Start'}
        </Button>
      </ToolActions>

      <SegmentedControl
        label="Mode"
        value={mode}
        onChange={(m) => { reset(); setMode(m); }}
        options={[{ value: 'stopwatch', label: 'Stopwatch' }, { value: 'timer', label: 'Timer' }, { value: 'pomodoro', label: 'Pomodoro' }]}
      />

      <section className={`card flex flex-col items-center gap-4 p-8 ${done ? 'card-accent' : ''}`} data-cat="utilities" aria-live="polite">
        {mode === 'pomodoro' && (
          <p className="label">Round {round} · {phase === 'focus' ? 'Focus' : phase === 'short' ? 'Short break' : 'Long break'}</p>
        )}
        <p className="font-mono text-6xl font-black tracking-tight tabular-nums sm:text-8xl" data-testid="timer-display">
          {done ? '00:00' : display}
        </p>
        {mode !== 'stopwatch' && (
          <div
            className="h-3 w-full max-w-md overflow-hidden rounded-[3px] border border-[var(--edge)] bg-[var(--field)]"
            role="progressbar"
            aria-valuenow={Math.round(100 * progress)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Progress"
          >
            <div className="h-full bg-[var(--cat)]" style={{ width: `${100 * progress}%` }} />
          </div>
        )}
        {done && <p className="text-lg font-black uppercase">Time’s up</p>}
      </section>

      {mode === 'timer' && !running && (
        <section className="card flex flex-wrap items-end gap-3 p-4">
          <Field label="Minutes" className="w-28">
            {(id) => <NumberInput id={id} value={minutes} min={0} max={1440} onChange={(v) => { setMinutes(v); reset(); }} />}
          </Field>
          <Field label="Seconds" className="w-28">
            {(id) => <NumberInput id={id} value={seconds} min={0} max={59} onChange={(v) => { setSeconds(v); reset(); }} />}
          </Field>
          {[1, 3, 5, 10, 15, 30, 60].map((n) => (
            <button key={n} type="button" className="chip" onClick={() => { setMinutes(n); setSeconds(0); reset(); }}>{n} min</button>
          ))}
        </section>
      )}

      {mode === 'pomodoro' && !running && (
        <section className="card grid grid-cols-3 gap-3 p-4">
          <Field label="Focus (min)">{(id) => <NumberInput id={id} value={focusMin} min={1} max={180} onChange={setFocusMin} />}</Field>
          <Field label="Short break">{(id) => <NumberInput id={id} value={shortMin} min={1} max={60} onChange={setShortMin} />}</Field>
          <Field label="Long break">{(id) => <NumberInput id={id} value={longMin} min={1} max={120} onChange={setLongMin} />}</Field>
          <p className="col-span-3 text-xs text-secondary">A long break follows every fourth focus round.</p>
        </section>
      )}

      {mode !== 'stopwatch' && <Checkbox label="Play a sound when time is up" checked={sound} onChange={setSound} />}

      {mode === 'stopwatch' && laps.length > 0 && (
        <section className="card flex flex-col gap-2 p-4">
          <div className="flex items-center justify-between">
            <span className="label">{laps.length} laps</span>
            <CopyButton text={laps.map((l, i) => `Lap ${i + 1}\t${fmtTimer(lapDeltas[i], true)}\t${fmtTimer(l, true)}`).join('\n')} />
          </div>
          <ol className="flex flex-col font-mono text-sm">
            {[...laps].reverse().map((lap, idx) => {
              const i = laps.length - 1 - idx;
              const fastest = lapDeltas.length > 1 && lapDeltas[i] === Math.min(...lapDeltas);
              const slowest = lapDeltas.length > 1 && lapDeltas[i] === Math.max(...lapDeltas);
              return (
                <li key={i} className="flex justify-between border-b border-[var(--line-soft)] py-1 last:border-b-0">
                  <span>Lap {i + 1} {fastest ? '· fastest' : slowest ? '· slowest' : ''}</span>
                  <span>{fmtTimer(lapDeltas[i], true)} <span className="text-muted">/ {fmtTimer(lap, true)}</span></span>
                </li>
              );
            })}
          </ol>
        </section>
      )}
    </ToolPage>
  );
}

export const utilityTimeLiveTools: Record<string, ComponentType> = {
  stopwatch: () => <TimerTool initialMode="stopwatch" />,
  timer: () => <TimerTool initialMode="timer" />,
  'pomodoro-timer': () => <TimerTool initialMode="pomodoro" />,
};
