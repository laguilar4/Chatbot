import { pool } from '../config/db.js';

// clicked_at se guarda en UTC; las fechas se convierten a la zona de STATS_TZ al consultar.
// Se guarda una copia de los nombres para que el historial no cambie si luego se renombra o borra algo.

/** Filtro por rango: los últimos `days` días, o todo el historial si no se indica. */
const range = (days) =>
  days ? { where: 'WHERE c.clicked_at >= UTC_TIMESTAMP() - INTERVAL ? DAY', params: [days] } : { where: '', params: [] };

const toCount = (row) => ({ ...row, clicks: Number(row.clicks) });

// Todas las consultas usan sentencias preparadas (pool.execute + ?) para evitar SQL Injection.
export const clickRepository = {
  async insert(question, location) {
    await pool.execute(
      `INSERT INTO question_clicks
         (question_id, subsection_id, section_id, option_number, question_text, subsection_name, section_name,
          country_code, country, region, city, clicked_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())`,
      [
        question.id,
        question.subsectionId,
        question.sectionId,
        question.optionNumber,
        question.question,
        question.subsectionName,
        question.sectionName,
        location.countryCode,
        location.country,
        location.region,
        location.city,
      ],
    );
  },

  async stats(days, tz) {
    const { where, params } = range(days);

    const [[totals]] = await pool.execute(
      `SELECT COUNT(*) AS clicks,
              COUNT(DISTINCT c.question_id) AS questions,
              COUNT(DISTINCT c.country) AS countries,
              COUNT(DISTINCT c.country, c.city) AS cities
       FROM question_clicks c ${where}`,
      params,
    );

    const [byQuestion] = await pool.execute(
      `SELECT c.question_id AS id,
              COALESCE(ANY_VALUE(q.question), ANY_VALUE(c.question_text)) AS label,
              CONCAT(ANY_VALUE(c.section_name), ' › ', ANY_VALUE(c.subsection_name)) AS context,
              COUNT(*) AS clicks
       FROM question_clicks c
       LEFT JOIN questions q ON q.id = c.question_id
       ${where}
       GROUP BY c.question_id
       ORDER BY clicks DESC, label ASC
       LIMIT 10`,
      params,
    );

    const [bySection] = await pool.execute(
      `SELECT c.section_id AS id,
              COALESCE(ANY_VALUE(s.name), ANY_VALUE(c.section_name)) AS label,
              COUNT(*) AS clicks
       FROM question_clicks c
       LEFT JOIN sections s ON s.id = c.section_id
       ${where}
       GROUP BY c.section_id
       ORDER BY clicks DESC, label ASC`,
      params,
    );

    const [bySubsection] = await pool.execute(
      `SELECT c.subsection_id AS id,
              COALESCE(ANY_VALUE(ss.name), ANY_VALUE(c.subsection_name)) AS label,
              ANY_VALUE(c.section_name) AS context,
              COUNT(*) AS clicks
       FROM question_clicks c
       LEFT JOIN subsections ss ON ss.id = c.subsection_id
       ${where}
       GROUP BY c.subsection_id
       ORDER BY clicks DESC, label ASC
       LIMIT 15`,
      params,
    );

    const [byCountry] = await pool.execute(
      `SELECT c.country AS label, COUNT(*) AS clicks
       FROM question_clicks c ${where}
       GROUP BY c.country
       ORDER BY clicks DESC, label ASC
       LIMIT 10`,
      params,
    );

    const [byCity] = await pool.execute(
      `SELECT c.city AS label, c.country AS context, COUNT(*) AS clicks
       FROM question_clicks c ${where}
       GROUP BY c.country, c.city
       ORDER BY clicks DESC, label ASC
       LIMIT 10`,
      params,
    );

    const [byDay] = await pool.execute(
      `SELECT DATE_FORMAT(CONVERT_TZ(c.clicked_at, '+00:00', ?), '%Y-%m-%d') AS day, COUNT(*) AS clicks
       FROM question_clicks c ${where}
       GROUP BY day
       ORDER BY day ASC`,
      [tz, ...params],
    );

    return {
      totals: {
        clicks: Number(totals.clicks),
        questions: Number(totals.questions),
        countries: Number(totals.countries),
        cities: Number(totals.cities),
      },
      byQuestion: byQuestion.map(toCount),
      bySection: bySection.map(toCount),
      bySubsection: bySubsection.map(toCount),
      byCountry: byCountry.map(toCount),
      byCity: byCity.map(toCount),
      byDay: byDay.map(toCount),
    };
  },

  /** Filas para exportar a CSV (Power BI / Excel), con la fecha en la zona de STATS_TZ. */
  async exportRows(days, tz) {
    const { where, params } = range(days);
    const [rows] = await pool.execute(
      `SELECT c.id,
              DATE_FORMAT(CONVERT_TZ(c.clicked_at, '+00:00', ?), '%Y-%m-%d %H:%i:%s') AS fecha_hora,
              c.section_name AS seccion,
              c.subsection_name AS subseccion,
              c.option_number AS numero_pregunta,
              c.question_text AS pregunta,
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
};
