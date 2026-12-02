import { useCallback, useEffect, useState } from 'react';
import { statsApi } from '../../api/statsApi';

const RANGES = [
  { days: 7, label: '7 días' },
  { days: 30, label: '30 días' },
  { days: 90, label: '90 días' },
  { days: null, label: 'Todo' },
];
const NO_LOCATION = 'Sin ubicación';
const TIME_ZONE = 'America/Bogota';

const fmt = (n) => n.toLocaleString('es-CO');
const pct = (part, total) => (total ? Math.round((part / total) * 100) : 0);

/** Fecha de hoy (YYYY-MM-DD) en Colombia, la misma zona con la que el servidor agrupa por día. */
const todayInColombia = () => new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(new Date());

const addDays = (isoDay, n) => {
  const d = new Date(`${isoDay}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

const shortDate = (isoDay) =>
  new Date(`${isoDay}T12:00:00Z`).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** Completa con ceros los días sin clics para que el eje de tiempo sea continuo. */
function fillDays(byDay, days) {
  const today = todayInColombia();
  const first = days ? addDays(today, -(days - 1)) : byDay[0]?.day;
  if (!first) return [];
  const counts = new Map(byDay.map((d) => [d.day, d.clicks]));
  const series = [];
  for (let day = first; day <= today; day = addDays(day, 1)) series.push({ day, clicks: counts.get(day) ?? 0 });
  return series;
}

/** Barras horizontales ordenadas de mayor a menor (una sola serie, sin leyenda). */
function BarList({ items, total, emptyText = 'Sin datos en este periodo.' }) {
  if (items.length === 0) return <p className="muted">{emptyText}</p>;
  const max = Math.max(...items.map((i) => i.clicks), 1);
  return (
    <ol className="bars">
      {items.map((item) => {
        const share = pct(item.clicks, total);
        const label = item.label ?? NO_LOCATION;
        return (
          <li key={item.key} className="bars__row" title={`${label}: ${fmt(item.clicks)} clics (${share}% del total)`}>
            <div className="bars__text">
              <span className="bars__label">{label}</span>
              {item.context && <span className="bars__context">{item.context}</span>}
            </div>
            <div className="bars__plot">
              <span className="bars__bar" style={{ width: `${(item.clicks / max) * 100}%` }} />
              <span className="bars__value">
                {fmt(item.clicks)} <small>{share}%</small>
              </span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** Columnas por día con tooltip al pasar el mouse o enfocar, y tabla equivalente. */
function DailyColumns({ series }) {
  if (series.length === 0 || series.every((d) => d.clicks === 0)) {
    return <p className="muted">Sin datos en este periodo.</p>;
  }
  const max = Math.max(...series.map((d) => d.clicks), 1);
  const peak = series.reduce((best, d) => (d.clicks > best.clicks ? d : best), series[0]);
  const ticks = [series[0], series[Math.floor((series.length - 1) / 2)], series[series.length - 1]];

  return (
    <>
      <p className="cols__summary">
        Día con más clics: <strong>{shortDate(peak.day)}</strong> ({fmt(peak.clicks)})
      </p>
      <div className="cols" role="img" aria-label={`Clics por día. Máximo ${fmt(peak.clicks)} el ${shortDate(peak.day)}.`}>
        <span className="cols__max">{fmt(max)}</span>
        <div className="cols__plot">
          {series.map((d) => (
            <div key={d.day} className="cols__slot" tabIndex={0} aria-label={`${shortDate(d.day)}: ${fmt(d.clicks)} clics`}>
              <span className="cols__col" style={{ height: `${(d.clicks / max) * 100}%` }} />
              <span className="cols__tip" role="tooltip">
                <strong>{shortDate(d.day)}</strong> {fmt(d.clicks)} clics
              </span>
            </div>
          ))}
        </div>
        <div className="cols__axis">
          {ticks.map((t, i) => (
            <span key={`${t.day}-${i}`}>{shortDate(t.day)}</span>
          ))}
        </div>
      </div>
      <details className="stats-table">
        <summary>Ver tabla</summary>
        <table className="table">
          <thead>
            <tr><th>Día</th><th>Clics</th></tr>
          </thead>
          <tbody>
            {[...series].reverse().filter((d) => d.clicks > 0).map((d) => (
              <tr key={d.day}><td>{shortDate(d.day)}</td><td>{fmt(d.clicks)}</td></tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  );
}

/** Pestaña de estadísticas: qué preguntas, secciones y subsecciones se consultan, y desde dónde. */
export default function StatsPanel({ onUnauthorized }) {
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [downloading, setDownloading] = useState(false);

  const load = useCallback(
    async (signal) => {
      setLoading(true);
      setError('');
      try {
        setData(await statsApi.get(days, signal));
      } catch (err) {
        if (err.name === 'AbortError') return;
        if (err.status === 401) onUnauthorized?.();
        setError(err.message);
      } finally {
        setLoading(false);
      }
    },
    [days, onUnauthorized],
  );

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const download = async (kind) => {
    setDownloading(true);
    setError('');
    try {
      const blob = kind === 'sesiones' ? await statsApi.exportSessionsCsv(days) : await statsApi.exportCsv(days);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${kind}-chatbot-${todayInColombia()}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      if (err.status === 401) onUnauthorized?.();
      setError(err.message);
    } finally {
      setDownloading(false);
    }
  };

  const total = data?.totals.clicks ?? 0;
  const t = data?.totals;
  const confirmed = (t?.resueltasSi ?? 0) + (t?.resueltasNo ?? 0);
  const pct = (part, whole) => (whole ? `${Math.round((part / whole) * 100)} %` : '—');
  const withKeys = (list, keyOf) => (list ?? []).map((item, i) => ({ ...item, key: keyOf(item) ?? `sin-${i}` }));

  return (
    <div className="stats">
      <div className="stats__toolbar">
        <div className="segmented" role="group" aria-label="Periodo">
          {RANGES.map((r) => (
            <button
              key={r.label}
              type="button"
              className={`segmented__btn${days === r.days ? ' is-active' : ''}`}
              aria-pressed={days === r.days}
              onClick={() => setDays(r.days)}
            >
              {r.label}
            </button>
          ))}
        </div>
        <div className="stats__actions">
          <button type="button" className="btn btn--sm" onClick={() => load()} disabled={loading}>
            {loading ? 'Cargando...' : 'Actualizar'}
          </button>
          <button type="button" className="btn btn--sm" onClick={() => download('sesiones')} disabled={downloading || !t?.sesiones}>
            CSV de sesiones
          </button>
          <button type="button" className="btn btn--primary btn--sm" onClick={() => download('consultas')} disabled={downloading || !t?.consultas}>
            {downloading ? 'Descargando...' : 'Descargar CSV (Power BI)'}
          </button>
        </div>
      </div>

      {error && <p className="alert alert--error">{error}</p>}

      {data && (
        <>
          <dl className="stats__tiles">
            <div><dt>Consultas</dt><dd>{fmt(t.consultas)}</dd></div>
            <div><dt>Preguntas consultadas</dt><dd>{fmt(t.questions)}</dd></div>
            <div><dt>Países</dt><dd>{fmt(t.countries)}</dd></div>
            <div><dt>Ciudades</dt><dd>{fmt(t.cities)}</dd></div>
          </dl>
          <dl className="stats__tiles">
            <div title="Respuestas marcadas como útiles sobre el total de respuestas confirmadas">
              <dt>Resolvió la duda</dt><dd>{pct(t.resueltasSi, confirmed)}</dd>
              <small className="muted">{fmt(t.resueltasSi)} sí · {fmt(t.resueltasNo)} no</small>
            </div>
            <div>
              <dt>Preguntas libres</dt><dd>{fmt(t.libres)}</dd>
              <small className="muted">{fmt(t.sinRespuesta)} sin respuesta</small>
            </div>
            <div><dt>Derivadas a WhatsApp</dt><dd>{fmt(t.derivadas)}</dd></div>
            <div>
              <dt>Satisfacción (1 a 5)</dt><dd>{t.satisfaccion ?? '—'}</dd>
              <small className="muted">{fmt(t.valoradas)} de {fmt(t.sesiones)} sesiones</small>
            </div>
          </dl>

          {t.consultas === 0 ? (
            <section className="card stats__empty">
              <h2 className="card__title">Todavía no hay consultas en este periodo</h2>
              <p className="muted">Cada vez que alguien abre o escribe una pregunta en el chat se registra aquí.</p>
            </section>
          ) : (
            <div className="stats__grid">
              <section className="card stats__card stats__card--wide">
                <h2 className="card__title">Preguntas más consultadas</h2>
                <BarList items={withKeys(data.byQuestion, (i) => i.id)} total={total} />
              </section>
              <section className="card stats__card">
                <h2 className="card__title">Secciones</h2>
                <BarList items={withKeys(data.bySection, (i) => i.id)} total={total} />
              </section>
              <section className="card stats__card">
                <h2 className="card__title">Subsecciones</h2>
                <BarList items={withKeys(data.bySubsection, (i) => i.id)} total={total} />
              </section>
              <section className="card stats__card">
                <h2 className="card__title">Países</h2>
                <BarList items={withKeys(data.byCountry, (i) => i.label)} total={total} />
              </section>
              <section className="card stats__card">
                <h2 className="card__title">Ciudades</h2>
                <BarList items={withKeys(data.byCity, (i) => (i.label ? `${i.context}-${i.label}` : null))} total={total} />
              </section>
              {data.unanswered?.length > 0 && (
                <section className="card stats__card stats__card--wide">
                  <h2 className="card__title">Preguntas libres sin respuesta</h2>
                  <p className="muted">Lo que la gente escribió y el chatbot no supo responder: guía para ampliar las preguntas.</p>
                  <ul className="stats__unanswered">
                    {data.unanswered.map((u) => (
                      <li key={u.id}><span>{u.text}</span><small className="muted">{u.fecha}</small></li>
                    ))}
                  </ul>
                </section>
              )}
              <section className="card stats__card stats__card--wide">
                <h2 className="card__title">Consultas por día</h2>
                <DailyColumns series={fillDays(data.byDay, days)} />
              </section>
            </div>
          )}

          <p className="stats__note">
            La ubicación es aproximada y se calcula a partir de la IP, que no se guarda. Los visitantes con VPN o
            red móvil pueden aparecer en otra ciudad.{' '}
            <a href="https://db-ip.com" target="_blank" rel="noopener noreferrer">IP Geolocation by DB-IP</a>
          </p>
        </>
      )}
    </div>
  );
}
