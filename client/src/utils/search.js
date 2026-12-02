// Búsqueda por palabras clave para «Escribir mi pregunta».
// Se hace en el navegador sobre las preguntas visibles que ya descargó el chat.

// Palabras muy comunes que no ayudan a encontrar la pregunta.
const STOPWORDS = new Set(
  ('a al algo algun alguna como con cual cuales cuando cuanto cuanta cuantos cuantas de del donde el ella en es esta este '
    + 'esto hay la las le les lo los me mi mis muy no o para pero por puedo puede que quien se ser si sin sobre su sus te '
    + 'tengo tiene un una uno unos unas y ya yo hola buenas buenos dias tardes noches favor gracias quiero quisiera saber '
    + 'necesito informacion pregunta ayuda iub hacer hago debo').split(' '),
);

/** Minúsculas, sin tildes ni signos. */
export const normalize = (text) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9ñ\s]/g, ' ');

/** Raíz sencilla: quita plurales y algunas terminaciones para que «inscribirme» encuentre «inscripción». */
const stem = (word) => {
  let w = word;
  if (w.length > 5) w = w.replace(/(mente|ciones|cion|siones|sion|ando|iendo|arme|irme|erme|ar|er|ir)$/, '');
  if (w.length > 4) w = w.replace(/(es|s)$/, '');
  return w.slice(0, 7);
};

export const keywords = (text) =>
  [...new Set(normalize(text).split(/\s+/).filter((w) => w.length > 2 && !STOPWORDS.has(w)).map(stem))];

/**
 * Devuelve las preguntas más parecidas al texto, de mayor a menor coincidencia.
 * Puntúa más las coincidencias en la pregunta que en la respuesta o en el nombre del tema.
 */
export function searchQuestions(questions, text, limit = 5) {
  const terms = keywords(text);
  if (terms.length === 0) return [];

  const scored = [];
  for (const q of questions) {
    const inQuestion = new Set(keywords(q.question));
    const inTopic = new Set(keywords(`${q.sectionName} ${q.subsectionName}`));
    const inAnswer = new Set(keywords(q.answer));
    let score = 0;
    let matched = 0;
    for (const term of terms) {
      const hit = (set) => set.has(term) || [...set].some((w) => w.length >= 4 && term.length >= 4 && (w.startsWith(term) || term.startsWith(w)));
      if (hit(inQuestion)) { score += 3; matched += 1; }
      else if (hit(inTopic)) { score += 2; matched += 1; }
      else if (hit(inAnswer)) { score += 1; matched += 1; }
    }
    // Exige que coincida al menos la mitad de las palabras clave (mínimo una).
    if (matched > 0 && matched >= Math.ceil(terms.length / 2)) scored.push({ q, score: score + matched / terms.length });
  }
  scored.sort((a, b) => b.score - a.score || a.q.optionNumber - b.q.optionNumber);
  // Descarta los resultados que puntúan mucho menos que el mejor.
  const best = scored[0]?.score ?? 0;
  return scored.filter((s) => s.score >= best * 0.6).slice(0, limit).map((s) => s.q);
}
