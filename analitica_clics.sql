-- =====================================================================
-- ANALÍTICA: registro de clics en las preguntas del chatbot
-- Crea la tabla question_clicks y la vista v_clics_preguntas (para Power BI).
-- Se puede ejecutar varias veces: no borra datos.
--
--   mysql -u root -p --default-character-set=utf8mb4 < analitica_clics.sql
--
-- Requiere las tablas de secciones (database.txt o migracion_secciones.sql).
-- =====================================================================

SET NAMES utf8mb4;
USE chatbot_db;

-- Un registro por cada pregunta que alguien abre en el chat.
-- Guarda una copia de los nombres para que el historial no cambie si luego se
-- renombra o borra la pregunta, la subsección o la sección (los ids quedan en NULL).
-- La IP del visitante no se guarda: solo el país, la región y la ciudad aproximados.
CREATE TABLE IF NOT EXISTS question_clicks (
  id               BIGINT UNSIGNED   NOT NULL AUTO_INCREMENT,
  question_id      INT UNSIGNED      NULL,
  subsection_id    INT UNSIGNED      NULL,
  section_id       INT UNSIGNED      NULL,
  option_number    SMALLINT UNSIGNED NULL,
  question_text    VARCHAR(255)      NOT NULL,
  subsection_name  VARCHAR(120)      NOT NULL,
  section_name     VARCHAR(120)      NOT NULL,
  country_code     CHAR(2)           NULL,
  country          VARCHAR(80)       NULL,
  region           VARCHAR(120)      NULL,
  city             VARCHAR(120)      NULL,
  clicked_at       DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'Fecha y hora en UTC',
  PRIMARY KEY (id),
  KEY idx_clicks_clicked_at (clicked_at),
  KEY idx_clicks_location (country, city),
  CONSTRAINT fk_clicks_question   FOREIGN KEY (question_id)   REFERENCES questions (id)   ON DELETE SET NULL,
  CONSTRAINT fk_clicks_subsection FOREIGN KEY (subsection_id) REFERENCES subsections (id) ON DELETE SET NULL,
  CONSTRAINT fk_clicks_section    FOREIGN KEY (section_id)    REFERENCES sections (id)    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Vista lista para Power BI, con columnas en español y la hora de Colombia (UTC-5).
CREATE OR REPLACE VIEW v_clics_preguntas AS
SELECT
  c.id,
  CONVERT_TZ(c.clicked_at, '+00:00', '-05:00')       AS fecha_hora,
  DATE(CONVERT_TZ(c.clicked_at, '+00:00', '-05:00')) AS fecha,
  HOUR(CONVERT_TZ(c.clicked_at, '+00:00', '-05:00')) AS hora,
  c.section_name                                     AS seccion,
  c.subsection_name                                  AS subseccion,
  c.option_number                                    AS numero_pregunta,
  c.question_text                                    AS pregunta,
  c.country_code                                     AS codigo_pais,
  c.country                                          AS pais,
  c.region                                           AS region,
  c.city                                             AS ciudad
FROM question_clicks c;
