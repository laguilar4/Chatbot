"""Genera seed_preguntas.sql desde PreguntasRespuestas.xlsx.

Uso (desde la raiz del proyecto, requiere: pip install openpyxl):
    python scripts/generar_seed_preguntas.py PreguntasRespuestas.xlsx seed_preguntas.sql

Lee la hoja activa desde la fila 5 (encabezados en la fila 4: Seccion, Subseccion,
Pregunta, Respuesta), asigna ids fijos en el orden del Excel y quita el numero
inicial de las subsecciones ("1. Orientacion y oferta" -> "Orientacion y oferta").
El seed resultante REEMPLAZA todas las preguntas, subsecciones y secciones.
"""
import openpyxl, re, sys, collections

src, out = sys.argv[1], sys.argv[2]
ws = openpyxl.load_workbook(src).active
rows = []
for r in ws.iter_rows(min_row=5, values_only=True):
    if not any(c is not None for c in r[:4]):
        continue
    s, ss, q, a = (str(x).strip() for x in r[:4])
    ss = re.sub(r'^\d+\.\s*', '', ss)  # el chat ya numera las opciones
    rows.append((s, ss, q, a))

BS = chr(92)


def esc(t):
    t = t.replace('\r\n', '\n').replace(BS, BS + BS).replace("'", "''").replace('\n', BS + 'n')
    return "'" + t + "'"


secs = collections.OrderedDict()
subs = collections.OrderedDict()
for s, ss, q, a in rows:
    secs.setdefault(s, len(secs) + 1)
    subs.setdefault((s, ss), len(subs) + 1)

L = ["-- =====================================================================",
     "-- CARGA DE SECCIONES, SUBSECCIONES Y PREGUNTAS DEL CHATBOT",
     "-- Fuente: PreguntasRespuestas.xlsx (%d preguntas, %d secciones, %d subsecciones)" % (len(rows), len(secs), len(subs)),
     "-- Ejecutar sobre una base ya creada con database.txt:",
     "--   mysql -u root -p --default-character-set=utf8mb4 < seed_preguntas.sql",
     "-- REEMPLAZA TODO EL CONTENIDO: borra las preguntas, subsecciones y secciones",
     "-- existentes (incluidos los cambios hechos desde /admin) y carga las del Excel.",
     "-- El historial de clics se conserva (sus referencias quedan en NULL).",
     "-- =====================================================================", "",
     "SET NAMES utf8mb4;", "USE chatbot_db;", "", "START TRANSACTION;", "",
     "DELETE FROM questions;", "DELETE FROM subsections;", "DELETE FROM sections;", "",
     "INSERT INTO sections (id, name, sort_order, is_active) VALUES"]
L.append(",\n".join("  (%d, %s, %d, 1)" % (i, esc(n), i) for n, i in secs.items()) + ";")
L += ["", "INSERT INTO subsections (id, section_id, name, sort_order, is_active) VALUES"]
order = collections.Counter()
vals = []
for (s, ss), i in subs.items():
    order[s] += 1
    vals.append("  (%d, %d, %s, %d, 1)" % (i, secs[s], esc(ss), order[s]))
L.append(",\n".join(vals) + ";")
L += ["", "INSERT INTO questions (id, subsection_id, option_number, question, answer, is_active) VALUES"]
L.append(",\n".join("  (%d, %d, %d, %s, %s, 1)" % (n, subs[(s, ss)], n, esc(q), esc(a))
                    for n, (s, ss, q, a) in enumerate(rows, 1)) + ";")
L += ["", "COMMIT;", ""]
open(out, 'w', encoding='utf-8', newline='\n').write("\n".join(L))
print(len(rows), len(secs), len(subs))
