-- =====================================================================
-- MIGRACIÓN V2: correcciones de la revisión del documento técnico
--   * Sesiones del chat con valoración de 1 a 5 (chat_sessions)
--   * Registro de consultas ampliado (question_clicks): sesión, origen,
--     texto de la pregunta libre, resultado, confirmación y derivación
--   * Administradores con contraseña bcrypt, sesiones y auditoría
--
-- Se puede ejecutar varias veces: solo agrega lo que falta y no borra datos.
-- Requiere database.txt (tablas), seed_preguntas.sql y analitica_clics.sql.
-- Si se vuelve a ejecutar analitica_clics.sql, ejecutar después esta migración
-- para restaurar la vista v_clics_preguntas completa.
--
--   mysql -u root -p --default-character-set=utf8mb4 < migracion_v2.sql
-- =====================================================================

SET NAMES utf8mb4;
USE chatbot_db;

-- Agrega una columna solo si no existe (MySQL 8.4 no tiene ADD COLUMN IF NOT EXISTS).
DROP PROCEDURE IF EXISTS cb_add_column;
DELIMITER //
CREATE PROCEDURE cb_add_column(IN p_table VARCHAR(64), IN p_column VARCHAR(64), IN p_definition TEXT)
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = p_table AND COLUMN_NAME = p_column
  ) THEN
    SET @cb_sql = CONCAT('ALTER TABLE ', p_table, ' ADD COLUMN ', p_column, ' ', p_definition);
    PREPARE cb_stmt FROM @cb_sql;
    EXECUTE cb_stmt;
    DEALLOCATE PREPARE cb_stmt;
  END IF;
END//
DELIMITER ;

-- ---------------------------------------------------------------------
-- 1. Sesiones del chat (una por visita). Identificador aleatorio (UUID),
--    sin relación con datos personales. La satisfacción se guarda por sesión
--    para que cada persona pese una sola vez en el promedio.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS chat_sessions (
  id            CHAR(36)          NOT NULL COMMENT 'UUID aleatorio',
  pilot_origin  ENUM('banco_prueba', 'tarea_asignada', 'prueba_tecnica') NULL
                COMMENT 'Se fija con ?origen= en la URL durante el piloto; NULL = uso real',
  satisfaction  TINYINT UNSIGNED  NULL COMMENT 'Valoración de 1 a 5 al cerrar el chat',
  started_at    DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'UTC',
  rated_at      DATETIME          NULL COMMENT 'UTC',
  PRIMARY KEY (id),
  KEY idx_sessions_started (started_at),
  CONSTRAINT chk_sessions_satisfaction CHECK (satisfaction IS NULL OR satisfaction BETWEEN 1 AND 5)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 2. Registro de consultas (tabla question_clicks)
-- ---------------------------------------------------------------------
CALL cb_add_column('question_clicks', 'session_id', 'CHAR(36) NULL AFTER id');
CALL cb_add_column('question_clicks', 'origin',
  "ENUM('menu', 'pregunta_libre', 'banco_prueba', 'tarea_asignada', 'prueba_tecnica') NOT NULL DEFAULT 'menu' AFTER session_id");
CALL cb_add_column('question_clicks', 'query_text', 'VARCHAR(300) NULL COMMENT ''Texto de la pregunta libre, sin números largos ni correos'' AFTER origin');
CALL cb_add_column('question_clicks', 'result',
  "ENUM('respondida', 'derivada', 'sin_respuesta') NOT NULL DEFAULT 'respondida' AFTER query_text");
CALL cb_add_column('question_clicks', 'resolved', 'TINYINT(1) NULL COMMENT ''¿Resolvió tu duda? 1 = sí, 0 = no'' AFTER result');
CALL cb_add_column('question_clicks', 'derivation', "ENUM('whatsapp') NULL AFTER resolved");

-- Las consultas sin respuesta y las derivaciones no tienen pregunta asociada.
ALTER TABLE question_clicks
  MODIFY question_text   VARCHAR(255) NULL,
  MODIFY subsection_name VARCHAR(120) NULL,
  MODIFY section_name    VARCHAR(120) NULL;

SET @cb_fk = (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
              WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'question_clicks' AND CONSTRAINT_NAME = 'fk_clicks_session');
SET @cb_sql = IF(@cb_fk = 0,
  'ALTER TABLE question_clicks ADD CONSTRAINT fk_clicks_session FOREIGN KEY (session_id) REFERENCES chat_sessions (id) ON DELETE SET NULL',
  'DO 0');
PREPARE cb_stmt FROM @cb_sql; EXECUTE cb_stmt; DEALLOCATE PREPARE cb_stmt;

SET @cb_idx = (SELECT COUNT(*) FROM information_schema.STATISTICS
               WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'question_clicks' AND INDEX_NAME = 'idx_clicks_result');
SET @cb_sql = IF(@cb_idx = 0, 'ALTER TABLE question_clicks ADD KEY idx_clicks_result (result, origin)', 'DO 0');
PREPARE cb_stmt FROM @cb_sql; EXECUTE cb_stmt; DEALLOCATE PREPARE cb_stmt;

-- ---------------------------------------------------------------------
-- 3. Administradores, sesiones del panel y auditoría
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS admin_users (
  id             INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  username       VARCHAR(60)   NOT NULL,
  password_hash  VARCHAR(100)  NOT NULL COMMENT 'bcrypt',
  is_active      TINYINT(1)    NOT NULL DEFAULT 1,
  created_at     DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_login_at  DATETIME      NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_admin_users_username (username)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Solo se guarda el SHA-256 del token: quien lea la tabla no puede usar las sesiones.
CREATE TABLE IF NOT EXISTS admin_sessions (
  token_hash  CHAR(64)      NOT NULL,
  user_id     INT UNSIGNED  NOT NULL,
  created_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at  DATETIME      NOT NULL,
  PRIMARY KEY (token_hash),
  KEY idx_admin_sessions_expires (expires_at),
  CONSTRAINT fk_admin_sessions_user FOREIGN KEY (user_id) REFERENCES admin_users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS admin_audit (
  id          BIGINT UNSIGNED  NOT NULL AUTO_INCREMENT,
  user_id     INT UNSIGNED     NULL,
  username    VARCHAR(60)      NOT NULL,
  action      ENUM('crear', 'editar', 'eliminar', 'ingreso', 'salida', 'ingreso_fallido') NOT NULL,
  entity      VARCHAR(30)      NULL,
  entity_id   INT UNSIGNED     NULL,
  summary     VARCHAR(255)     NULL,
  created_at  DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'UTC',
  PRIMARY KEY (id),
  KEY idx_admin_audit_created (created_at),
  CONSTRAINT fk_admin_audit_user FOREIGN KEY (user_id) REFERENCES admin_users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP PROCEDURE IF EXISTS cb_add_column;

-- ---------------------------------------------------------------------
-- 4. Vistas para Power BI (columnas en español, hora de Colombia UTC-5)
-- ---------------------------------------------------------------------
CREATE OR REPLACE VIEW v_clics_preguntas AS
SELECT
  c.id,
  c.session_id                                                       AS id_sesion,
  ROW_NUMBER() OVER (PARTITION BY c.session_id ORDER BY c.id)        AS id_consulta,
  CONVERT_TZ(c.clicked_at, '+00:00', '-05:00')                       AS fecha_hora,
  DATE(CONVERT_TZ(c.clicked_at, '+00:00', '-05:00'))                 AS fecha,
  HOUR(CONVERT_TZ(c.clicked_at, '+00:00', '-05:00'))                 AS hora,
  c.origin                                                           AS origen,
  c.query_text                                                       AS consulta_texto,
  c.result                                                           AS resultado,
  c.section_name                                                     AS seccion,
  c.subsection_name                                                  AS subseccion,
  c.option_number                                                    AS numero_pregunta,
  c.question_text                                                    AS pregunta,
  CASE c.resolved WHEN 1 THEN 'si' WHEN 0 THEN 'no' END              AS resuelta,
  c.derivation                                                       AS derivacion,
  c.country_code                                                     AS codigo_pais,
  c.country                                                          AS pais,
  c.region                                                           AS region,
  c.city                                                             AS ciudad
FROM question_clicks c;

CREATE OR REPLACE VIEW v_sesiones_chat AS
SELECT
  s.id                                            AS id_sesion,
  CONVERT_TZ(s.started_at, '+00:00', '-05:00')    AS inicio,
  COALESCE(s.pilot_origin, 'real')                AS origen_sesion,
  s.satisfaction                                  AS satisfaccion,
  (SELECT COUNT(*) FROM question_clicks c WHERE c.session_id = s.id) AS consultas
FROM chat_sessions s;
