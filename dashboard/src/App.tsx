import { useEffect, useState } from 'react';
import { ReadingCard } from './components/ReadingCard';
import { TimeSeriesChart } from './components/TimeSeriesChart';
import { fetchLatest, fetchHistory } from './api/client';
import type { Reading, WindowKey } from './types';

const REFRESH_MS = 10_000;
const WINDOWS: WindowKey[] = ['1h', '24h', '7d'];

export default function App() {
  const [latest, setLatest] = useState<Reading | null>(null);
  const [history, setHistory] = useState<Reading[]>([]);
  const [window, setWindow] = useState<WindowKey>('1h');
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function refresh() {
      try {
        const [l, h] = await Promise.all([fetchLatest(), fetchHistory(window)]);
        if (cancelled) return;
        setLatest(l);
        setHistory(h.points ?? []);
        setLastUpdated(new Date());
        setError(null);
      } catch (e) {
        if (cancelled) return;
        setError((e as Error).message);
      }
    }

    refresh();
    const id = setInterval(refresh, REFRESH_MS);
    return () => { cancelled = true; clearInterval(id); };
  }, [window]);

  return (
    <div className="app">
      <header>
        <h1>BME688 Weather Station</h1>
        <div className="meta">
          {lastUpdated && <span>Updated: {lastUpdated.toLocaleTimeString()}</span>}
          {error && <span className="error">  Error: {error}</span>}
        </div>
      </header>

      <section className="cards">
        <ReadingCard label="Temperature" value={latest?.temperature} unit="°C" />
        <ReadingCard label="Humidity" value={latest?.humidity} unit="%" />
        <ReadingCard label="Pressure" value={latest?.pressure} unit="hPa" />
        <ReadingCard label="Gas Resistance" value={latest?.gas_resistance} unit="kΩ" precision={2} />
      </section>

      <section className="controls">
        {WINDOWS.map(w => (
          <button
            key={w}
            className={w === window ? 'active' : ''}
            onClick={() => setWindow(w)}
          >
            {w}
          </button>
        ))}
        <span className="count">{history.length} points</span>
      </section>

      <section className="charts">
        <TimeSeriesChart title="Temperature" data={history} dataKey="temperature" color="#ff6b6b" unit="°C" />
        <TimeSeriesChart title="Humidity" data={history} dataKey="humidity" color="#4dabf7" unit="%" />
        <TimeSeriesChart title="Pressure" data={history} dataKey="pressure" color="#51cf66" unit="hPa" />
        <TimeSeriesChart title="Gas Resistance" data={history} dataKey="gas_resistance" color="#ffa94d" unit="kΩ" />
      </section>
    </div>
  );
}
