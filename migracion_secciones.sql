-- =====================================================================
-- MIGRACIÓN: secciones y subsecciones para una base existente
-- Úsala UNA sola vez en una base creada con la versión anterior de
-- database.txt (tabla questions sin subsection_id). Para una instalación
-- nueva usa database.txt + seed_preguntas.sql.
--
--   mysql -u root -p --default-character-set=utf8mb4 < migracion_secciones.sql
--
-- Haz antes un respaldo (mysqldump). Las preguntas 1 a 15 se ubican en su
-- subsección según su número; cualquier otra pregunta queda en
-- "Atención al Estudiante > Otras preguntas" para reubicarla desde /admin.
-- =====================================================================

SET NAMES utf8mb4;
USE chatbot_db;

-- 1. Tablas nuevas
CREATE TABLE IF NOT EXISTS sections (
  id          INT UNSIGNED      NOT NULL AUTO_INCREMENT,
  name        VARCHAR(120)      NOT NULL,
  sort_order  SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  is_active   TINYINT(1)        NOT NULL DEFAULT 1,
  created_at  TIMESTAMP         NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP         NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_sections_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS subsections (
  id          INT UNSIGNED      NOT NULL AUTO_INCREMENT,
  section_id  INT UNSIGNED      NOT NULL,
  name        VARCHAR(120)      NOT NULL,
  sort_order  SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  is_active   TINYINT(1)        NOT NULL DEFAULT 1,
  created_at  TIMESTAMP         NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP         NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_subsections_section_name (section_id, name),
  CONSTRAINT fk_subsections_section FOREIGN KEY (section_id) REFERENCES sections (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Estructura inicial (los mismos ids que usa seed_preguntas.sql)
INSERT INTO sections (id, name, sort_order, is_active) VALUES
  (1, 'Registro Académico',                  1, 1),
  (2, 'Evaluación y Rendimiento Académico',  2, 1),
  (3, 'Atención al Estudiante',              3, 1)
ON DUPLICATE KEY UPDATE name = VALUES(name);

INSERT INTO subsections (id, section_id, name, sort_order, is_active) VALUES
  (1, 1, 'Inscripción y admisión',             1, 1),
  (2, 1, 'Transferencias y reingresos',        2, 1),
  (3, 1, 'Matrícula y pagos',                  3, 1),
  (4, 2, 'Calificaciones',                     1, 1),
  (5, 2, 'Asistencia y pérdida de módulos',    2, 1),
  (6, 3, 'Horarios de atención',               1, 1),
  (7, 3, 'Otras preguntas',                    2, 1)
ON DUPLICATE KEY UPDATE name = VALUES(name);

-- 3. Relacionar cada pregunta con su subsección
ALTER TABLE questions ADD COLUMN subsection_id INT UNSIGNED NULL AFTER id;

UPDATE questions SET subsection_id = CASE
  WHEN option_number BETWEEN 1 AND 4   THEN 1
  WHEN option_number BETWEEN 5 AND 7   THEN 2
  WHEN option_number BETWEEN 8 AND 10  THEN 3
  WHEN option_number BETWEEN 11 AND 12 THEN 4
  WHEN option_number BETWEEN 13 AND 14 THEN 5
  WHEN option_number = 15              THEN 6
  ELSE 7
END;

-- 4. Hacer obligatoria la relación
ALTER TABLE questions
  MODIFY subsection_id INT UNSIGNED NOT NULL,
  ADD KEY idx_questions_subsection (subsection_id, option_number),
  ADD CONSTRAINT fk_questions_subsection FOREIGN KEY (subsection_id) REFERENCES subsections (id) ON DELETE RESTRICT;
