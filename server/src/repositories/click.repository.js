import { pool } from '../config/db.js';

// Registro de consultas del chat (tabla question_clicks) y sesiones (chat_sessions).
// clicked_at se guarda en UTC; las fechas se convierten a la zona de STATS_TZ al consultar.
// Se guarda una copia de los nombres para que el historial no cambie si luego se renombra o borra algo.

/** Filtro por rango (los últimos `days` días, o todo) más condiciones extra. */
function scope(days, extra = [], column = 'c.clicked_at') {
  const conditions = [...extra];
  const params = [];
  if (days) {
    conditions.push(`${column} >= UTC_TIMESTAMP() - INTERVAL ? DAY`);
    params.push(days);
  }
  return { where: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '', params };
}

const toCount = (row) => ({ ...row, clicks: Number(row.clicks) });
const num = (value) => (value === null || value === undefined ? null : Number(value));

const questionColumns = (q) => [
  q?.id ?? null,
  q?.subsectionId ?? null,
  q?.sectionId ?? null,
  q?.optionNumber ?? null,
  q?.question ?? null,
  q?.subsectionName ?? null,
  q?.sectionName ?? null,
];

// Todas las consultas usan sentencias preparadas (pool.execute + ?) para evitar SQL Injection.
export const clickRepository = {
  async createSession(id, pilotOrigin) {
    await pool.execute('INSERT INTO chat_sessions (id, pilot_origin, started_at) VALUES (?, ?, UTC_TIMESTAMP())', [
      id,
      pilotOrigin ?? null,
    ]);
  },

  async findSession(id) {
    const [rows] = await pool.execute('SELECT id, pilot_origin AS pilotOrigin, satisfaction FROM chat_sessions WHERE id = ?', [id]);
    return rows[0] ?? null;
  },

  async rateSession(id, satisfaction) {
    const [res] = await pool.execute('UPDATE chat_sessions SET satisfaction = ?, rated_at = UTC_TIMESTAMP() WHERE id = ?', [
      satisfaction,
      id,
    ]);
    return res.affectedRows > 0;
  },

  /** Inserta una consulta. `question` puede ser null (pregunta libre sin respuesta o derivación). */
  async insert({ sessionId, origin, queryText, result, derivation, question, location }) {
    const [res] = await pool.execute(
      `INSERT INTO question_clicks
         (session_id, origin, query_text, result, derivation,
          question_id, subsection_id, section_id, option_number, question_text, subsection_name, section_name,
          country_code, country, region, city, clicked_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())`,
      [
        sessionId ?? null,
        origin,
        queryText ?? null,
        result,
        derivation ?? null,
        ...questionColumns(question),
        location.countryCode,
        location.country,
        location.region,
        location.city,
      ],
    );
    return res.insertId;
  },

  async findConsulta(id) {
    const [rows] = await pool.execute(
      'SELECT id, session_id AS sessionId, origin, question_id AS questionId FROM question_clicks WHERE id = ?',
      [id],
    );
    return rows[0] ?? null;
  },

  async setResolved(id, resolved) {
    await pool.execute('UPDATE question_clicks SET resolved = ? WHERE id = ?', [resolved ? 1 : 0, id]);
  },

  /** La pregunta libre encontró respuesta: se asocia la pregunta elegida. */
  async setAnswer(id, question) {
    await pool.execute(
      `UPDATE question_clicks
       SET result = 'respondida', question_id = ?, subsection_id = ?, section_id = ?, option_number = ?,
           question_text = ?, subsection_name = ?, section_name = ?
       WHERE id = ?`,
      [...questionColumns(question), id],
    );
  },

  async markDerived(id) {
    await pool.execute("UPDATE question_clicks SET result = 'derivada', derivation = 'whatsapp' WHERE id = ?", [id]);
  },

  async stats(days, tz) {
    const all = scope(days);
    const answered = scope(days, ['c.question_id IS NOT NULL']);

    const [[totals]] = await pool.execute(
      `SELECT COUNT(*) AS consultas,
              SUM(c.question_id IS NOT NULL) AS clicks,
              COUNT(DISTINCT c.question_id) AS questions,
              COUNT(DISTINCT c.country) AS countries,
              COUNT(DISTINCT c.country, c.city) AS cities,
              SUM(c.origin = 'pregunta_libre') AS libres,
              SUM(c.result = 'sin_respuesta') AS sinRespuesta,
              SUM(c.derivation IS NOT NULL) AS derivadas,
              SUM(c.resolved = 1) AS resueltasSi,
              SUM(c.resolved = 0) AS resueltasNo
       FROM question_clicks c ${all.where}`,
      all.params,
    );

    const sessionsScope = scope(days, [], 's.started_at');
    const [[sessions]] = await pool.execute(
      `SELECT COUNT(*) AS sesiones, COUNT(s.satisfaction) AS valoradas, AVG(s.satisfaction) AS satisfaccion
       FROM chat_sessions s ${sessionsScope.where}`,
      sessionsScope.params,
    );

    const [byQuestion] = await pool.execute(
      `SELECT c.question_id AS id,
              COALESCE(ANY_VALUE(q.question), ANY_VALUE(c.question_text)) AS label,
              CONCAT(ANY_VALUE(c.section_name), ' › ', ANY_VALUE(c.subsection_name)) AS context,
              COUNT(*) AS clicks
       FROM question_clicks c
       LEFT JOIN questions q ON q.id = c.question_id
       ${answered.where}
       GROUP BY c.question_id
       ORDER BY clicks DESC, label ASC
       LIMIT 10`,
      answered.params,
    );

    const [bySection] = await pool.execute(
      `SELECT c.section_id AS id,
              COALESCE(ANY_VALUE(s.name), ANY_VALUE(c.section_name)) AS label,
              COUNT(*) AS clicks
       FROM question_clicks c
       LEFT JOIN sections s ON s.id = c.section_id
       ${answered.where}
       GROUP BY c.section_id
       ORDER BY clicks DESC, label ASC`,
      answered.params,
    );

    const [bySubsection] = await pool.execute(
      `SELECT c.subsection_id AS id,
              COALESCE(ANY_VALUE(ss.name), ANY_VALUE(c.subsection_name)) AS label,
              ANY_VALUE(c.section_name) AS context,
              COUNT(*) AS clicks
       FROM question_clicks c
       LEFT JOIN subsections ss ON ss.id = c.subsection_id
       ${answered.where}
       GROUP BY c.subsection_id
       ORDER BY clicks DESC, label ASC
       LIMIT 15`,
      answered.params,
    );

    const [byCountry] = await pool.execute(
      `SELECT c.country AS label, COUNT(*) AS clicks
       FROM question_clicks c ${all.where}
       GROUP BY c.country
       ORDER BY clicks DESC, label ASC
       LIMIT 10`,
      all.params,
    );

    const [byCity] = await pool.execute(
      `SELECT c.city AS label, c.country AS context, COUNT(*) AS clicks
       FROM question_clicks c ${all.where}
       GROUP BY c.country, c.city
       ORDER BY clicks DESC, label ASC
       LIMIT 10`,
      all.params,
    );

    const [byDay] = await pool.execute(
      `SELECT DATE_FORMAT(CONVERT_TZ(c.clicked_at, '+00:00', ?), '%Y-%m-%d') AS day, COUNT(*) AS clicks
       FROM question_clicks c ${all.where}
       GROUP BY day
       ORDER BY day ASC`,
      [tz, ...all.params],
    );

    // Preguntas libres que no encontraron respuesta: muestran qué falta en la base de conocimiento.
    const unansweredScope = scope(days, ["c.result = 'sin_respuesta'", 'c.query_text IS NOT NULL']);
    const [unanswered] = await pool.execute(
      `SELECT c.id, c.query_text AS text,
              DATE_FORMAT(CONVERT_TZ(c.clicked_at, '+00:00', ?), '%Y-%m-%d %H:%i') AS fecha
       FROM question_clicks c ${unansweredScope.where}
       ORDER BY c.id DESC
       LIMIT 20`,
      [tz, ...unansweredScope.params],
    );

    return {
      totals: {
        consultas: Number(totals.consultas),
        clicks: num(totals.clicks) ?? 0,
        questions: Number(totals.questions),
        countries: Number(totals.countries),
        cities: Number(totals.cities),
        libres: num(totals.libres) ?? 0,
        sinRespuesta: num(totals.sinRespuesta) ?? 0,
        derivadas: num(totals.derivadas) ?? 0,
        resueltasSi: num(totals.resueltasSi) ?? 0,
        resueltasNo: num(totals.resueltasNo) ?? 0,
        sesiones: Number(sessions.sesiones),
        valoradas: Number(sessions.valoradas),
        satisfaccion: sessions.satisfaccion === null ? null : Number(Number(sessions.satisfaccion).toFixed(2)),
      },
      byQuestion: byQuestion.map(toCount),
      bySection: bySection.map(toCount),
      bySubsection: bySubsection.map(toCount),
      byCountry: byCountry.map(toCount),
      byCity: byCity.map(toCount),
      byDay: byDay.map(toCount),
      unanswered,
    };
  },

  /** Consultas para el CSV de Power BI, con columnas fijas y la fecha en la zona de STATS_TZ. */
  async exportRows(days, tz) {
    const { where, params } = scope(days);
    const [rows] = await pool.execute(
      `SELECT c.id,
              c.session_id AS id_sesion,
              IF(c.session_id IS NULL, NULL, ROW_NUMBER() OVER (PARTITION BY c.session_id ORDER BY c.id)) AS id_consulta,
              DATE_FORMAT(CONVERT_TZ(c.clicked_at, '+00:00', ?), '%Y-%m-%d %H:%i:%s') AS fecha_hora,
              c.origin AS origen,
              c.query_text AS consulta_texto,
              c.result AS resultado,
              c.section_name AS seccion,
              c.subsection_name AS subseccion,
              c.option_number AS numero_pregunta,
              c.question_text AS pregunta,
              CASE c.resolved WHEN 1 THEN 'si' WHEN 0 THEN 'no' END AS resuelta,
              c.derivation AS derivacion,
              c.country_code AS codigo_pais,
              c.country AS pais,
              c.region,
              c.city AS ciudad
       FROM question_clicks c ${where}
       ORDER BY c.id ASC`,
      [tz, ...params],
    );
    return rows;
  },

  /** Sesiones para el CSV de satisfacción (un valor por sesión). */
  async exportSessions(days, tz) {
    const { where, params } = scope(days, [], 's.started_at');
    const [rows] = await pool.execute(
      `SELECT s.id AS id_sesion,
              DATE_FORMAT(CONVERT_TZ(s.started_at, '+00:00', ?), '%Y-%m-%d %H:%i:%s') AS inicio,
              COALESCE(s.pilot_origin, 'real') AS origen_sesion,
              s.satisfaction AS satisfaccion,
              (SELECT COUNT(*) FROM question_clicks c WHERE c.session_id = s.id) AS consultas
       FROM chat_sessions s ${where}
       ORDER BY s.started_at ASC`,
      [tz, ...params],
    );
    return rows;
  },
};
