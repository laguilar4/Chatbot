# Chatbot (React + Node + MySQL)

Burbuja de chat con preguntas frecuentes guardadas en MySQL, botón de WhatsApp y panel `/admin`. La estructura, los endpoints y la puesta en marcha local están en [README.md](README.md).

## Despliegue en EC2 con Docker

Dos contenedores en una red de Docker:

- `client/Dockerfile`: compila con Vite y sirve `dist` con Nginx en el puerto 80. `client/nginx.conf` envía `/api/` al backend y devuelve `index.html` para las rutas de React Router.
- `server/Dockerfile`: API Express en el puerto 4000, sin publicarlo al exterior. Las variables se pasan al ejecutar con `--env-file`.

Desde la raíz del proyecto:

```bash
docker network create chatbot
docker build -t chatbot-server ./server
docker build -t chatbot-client ./client

docker run -d --name server --network chatbot --restart unless-stopped --env-file server/.env chatbot-server
docker run -d --name client --network chatbot --restart unless-stopped -p 80:80 chatbot-client
```

### Reglas del despliegue

- El contenedor del backend debe llamarse `server`, porque `client/nginx.conf` lo busca con ese nombre.
- `server/.env` no está en git y las imágenes no lo incluyen. Hay que crearlo en la EC2 con `NODE_ENV=production` y una `ADMIN_API_KEY` larga y nueva.
- `DB_HOST` no puede ser `localhost`, porque dentro del contenedor apunta al propio contenedor. Usar el endpoint de RDS o la IP privada de MySQL.
- Si MySQL corre en la misma EC2, el usuario `'chatbot_user'@'localhost'` de `database.txt` no sirve desde Docker. Hay que crearlo para la red de Docker y hacer que MySQL acepte conexiones fuera de `127.0.0.1`.
- En el Security Group abrir solo el 80 (y el 443 con HTTPS). Nunca publicar el 4000: `trust proxy` confía en `X-Forwarded-For`, y con acceso directo esa cabecera se podría falsificar para evadir el rate limit.
- Sin HTTPS, la clave de admin viaja sin cifrar cada vez que se usa `/admin`.

### Variables del cliente

Vite incrusta las variables `VITE_*` en el bundle al compilar, así que se definen como `--build-arg` y cambiarlas exige reconstruir la imagen. `client/.env` no entra en la imagen, y los valores por defecto están en `client/Dockerfile`.

## Decisiones que hay que conservar

- **Scroll del chat** (`client/src/components/ChatBot/ChatWindow.jsx`): el último mensaje del usuario se lleva a la parte superior, y la lista de preguntas se oculta tras cada respuesta. Así la respuesta se lee desde el inicio. "Ver otras preguntas" vuelve a mostrar la lista, y también se puede escribir el número directamente.
- **Flujo del chat por niveles** (`ChatWindow.jsx`): Preguntas → sección → subsección → pregunta → respuesta. La API pública devuelve una lista plana ordenada con `sectionName` y `subsectionName`, y el chat la agrupa. Los números que se escriben son la posición en la lista del paso actual (1, 2, 3...), no el `option_number`. Si una sección tiene una sola subsección con preguntas, ese paso se salta. Solo se muestran secciones y subsecciones visibles con al menos una pregunta visible.
- **Burbuja de bienvenida** (`client/src/components/ChatBot/ChatBot.jsx`): en la primera visita, a los 1,2 s, aparece sobre el búho una burbuja que explica dónde está el chat, y el búho late mientras se muestra. Se cierra con "Entendido", con la X, con "Abrir el chat" o al abrir el chat, y se guarda `cb-tip-visto` en `localStorage` para no volver a mostrarla. Si el navegador bloquea `localStorage`, puede salir en cada visita. Se agregó porque los usuarios no identificaban el chatbot.
- **`trust proxy`** (`server/src/app.js`): activo solo en producción. Sin él, el rate limit de 120 peticiones por minuto trataría a todos los usuarios como la IP de Nginx, y todos los clics quedarían ubicados en la IP del servidor.
- **Registro de clics** (`POST /api/clicks`, tabla `question_clicks`): el chat envía solo el id de la pregunta, con `keepalive` y sin esperar respuesta. El servidor busca la sección y la subsección y guarda una copia de los nombres, para que el historial no cambie al renombrar o borrar. Cuenta tanto el clic como el número escrito. Las preguntas ocultas no cuentan y el límite es de 30 clics por minuto por IP.
- **Ubicación por IP** (`server/src/services/geo.service.js`): usa la base local gratuita DB-IP City Lite (CC BY 4.0, exige el crédito "IP Geolocation by DB-IP" que muestra el panel). La IP no se guarda ni se envía a terceros, solo el país, la región y la ciudad. El Dockerfile descarga la base al construir la imagen (unos 120 MB y unos 130 MB de RAM). En local se baja con `node scripts/download-geoip.js` a `server/geo/`, que está fuera de git. Sin la base, la API funciona igual y guarda los clics sin ubicación. Las IP locales salen como "Sin ubicación".
- **Estadísticas** (`/api/admin/analytics`, pestaña Estadísticas): las fechas se guardan en UTC y se agrupan por día con `STATS_TZ` (por defecto `-05:00`, Colombia). Las gráficas son barras CSS de una sola serie, sin librería.
- **Resolver de Nginx** (`client/nginx.conf`): `resolver 127.0.0.11` junto con la variable en `proxy_pass` evita que Nginx falle al arrancar si el backend aún no existe, o que conserve una IP vieja tras un reinicio.

## Servidor EC2

> **Las máquinas se pierden sin aviso.** Entre el 2026-11-11 y el 2026-11-28 se reemplazaron seis EC2: cada una dejó de responder por SSH y apareció otra con IP nueva. Por eso: (1) todo lo que deba sobrevivir tiene que estar en GitHub, porque la máquina nueva clona desde ahí; (2) los clics y los cambios hechos desde `/admin` solo viven en la EC2, así que hay que exportarlos mientras la máquina responde (ver "Rescatar los datos de la máquina actual"); (3) antes de desplegar, comprobar con `git status` y `git log origin/main` que no queden cambios locales sin subir.

Chatbot desplegado el 2026-11-28 en `http://18.234.195.226` (EC2 t3.medium), con el commit `8d105c8` (268 preguntas de `PreguntasRespuestas.xlsx`) más la burbuja de bienvenida, copiada con `scp` (`client/src/components/ChatBot/ChatBot.jsx` y `ChatBot.css`) porque aún no estaba en GitHub, y tres contenedores en la red `chatbot` con `restart=unless-stopped`. Reemplaza a las EC2 anteriores (`3.85.126.194`, `52.91.96.185`, `34.233.122.123`, `54.227.69.64`, `52.91.92.95` y `100.31.108.106`). La de `3.85.126.194` no respondía por SSH al cambiar de máquina, así que no se pudieron exportar sus datos; la base se cargó con el seed y los clics empezaron en cero. Esos dos archivos figuran como modificados en el `git status` del servidor: tras subirlos a GitHub, ejecutar `git checkout -- client/src/components/ChatBot` antes del `git pull`.

- `mysql` (imagen `mysql:8.4`, con `--performance-schema=OFF` para ahorrar memoria): sin puertos publicados, datos en el volumen `chatbot_mysql_data`.
- `server`: API, sin puertos publicados, con variables en `~/proyectos/chatbot/server/.env`.
- `client`: Nginx, único contenedor publicado, en el puerto 80.

La contraseña root de MySQL está en `~/secrets/chatbot-mysql.env`. Los secretos solo existen en el servidor, con permisos 600.

Para publicar cambios del código, en `~/proyectos/chatbot`:

```bash
git pull
docker build -t chatbot-server ./server && docker rm -f server
docker run -d --name server --network chatbot --restart unless-stopped --env-file server/.env chatbot-server
docker build -t chatbot-client ./client && docker rm -f client
docker run -d --name client --network chatbot --restart unless-stopped -p 80:80 chatbot-client
```

Al usar `docker exec -i` dentro de un script enviado por `ssh ... bash -s`, el comando consume el resto del script. Ejecutar el script desde un archivo o usar `</dev/null`.

- IP pública `18.234.195.226`, usuario `ec2-user`, misma llave `chatbot.pem`.
- Amazon Linux 2023, x86_64, 4 GB de RAM sin swap y 50 GB de disco.
- Instalado: Docker 25 (activo al arrancar, `ec2-user` lo usa sin `sudo`), Docker Compose (plugin en `/usr/local/lib/docker/cli-plugins`), Buildx, git y rsync.
- Los proyectos van en `/home/ec2-user/proyectos`.
- Solo un proyecto puede usar el puerto 80. Los demás necesitan otro puerto o un proxy inverso por dominio.

Conexión desde la raíz del proyecto, con la llave `chatbot.pem`:

```bash
ssh -i chatbot.pem ec2-user@18.234.195.226
```

Copia del proyecto desde Git Bash, sin llave, `.env` ni carpetas pesadas:

```bash
tar --exclude=node_modules --exclude=dist --exclude=.git --exclude='*.pem' --exclude='.env' -czf - . | ssh -i chatbot.pem ec2-user@18.234.195.226 'mkdir -p ~/proyectos/chatbot && tar -xzf - -C ~/proyectos/chatbot'
```

### Puertos del Security Group

| Puerto | Origen | Uso |
|---|---|---|
| 22 | Solo la IP del administrador | SSH |
| 80 | `0.0.0.0/0` | Chatbot |
| 443 | `0.0.0.0/0` | Solo cuando se configure HTTPS, que requiere un dominio |

No abrir el 4000 ni el 3306. Las reglas de salida se dejan con todo permitido.

Si se abre el 3306, sigue sin ser accesible porque el contenedor no lo publica, pero conviene cerrar esa regla. El 443 no tiene efecto mientras Nginx escuche solo en el 80.

### Cambiar `ADMIN_API_KEY`

Docker solo lee `--env-file` al crear el contenedor, así que `docker restart` no aplica el cambio. Editar `server/.env` y recrear la API:

```bash
docker rm -f server
docker run -d --name server --network chatbot --restart unless-stopped --env-file server/.env chatbot-server
```

La clave no se guarda en este archivo ni en git, porque `CLAUDE.md` está en el repositorio. Está en `server/.env` del servidor y del entorno local, y en una máquina nueva hay que preguntársela al usuario.

### Tamaño de la instancia

Con 4 GB sobra memoria: tras el despliegue, con la base GeoIP cargada, quedaron unos 2,7 GB disponibles. El proyecto también funcionó en una instancia de 1 GB, pero solo con 2 GB de swap y MySQL sin `performance_schema`; sin swap, el build de Vite o MySQL pueden quedarse sin memoria. La opción económica razonable es una t3.small (2 GB).

### Rescatar los datos de la máquina actual

Mientras la EC2 responda, desde la raíz del proyecto local (Git Bash). El primer comando guarda la base completa, y el segundo deja los clics en el formato de `seed_clics.sql` (un `INSERT` por fila, con ids):

```bash
ssh -i chatbot.pem ec2-user@<IP> 'docker exec mysql sh -c "MYSQL_PWD=\$MYSQL_ROOT_PASSWORD exec mysqldump -h127.0.0.1 -uroot --no-tablespaces --default-character-set=utf8mb4 chatbot_db"' </dev/null > respaldo-$(date +%Y%m%d).sql
ssh -i chatbot.pem ec2-user@<IP> 'docker exec mysql sh -c "MYSQL_PWD=\$MYSQL_ROOT_PASSWORD exec mysqldump -h127.0.0.1 -uroot --no-tablespaces --default-character-set=utf8mb4 --no-create-info --skip-triggers --complete-insert --skip-extended-insert --compact chatbot_db question_clicks"' </dev/null > clics.sql
```

Para actualizar `seed_clics.sql`, conservar su encabezado (`START TRANSACTION`, `DELETE FROM question_clicks`) y reemplazar los `INSERT` por los de `clics.sql`. El 2026-11-28 se hizo así con 210 clics.

## Recrear todo en una máquina nueva

Guía para Amazon Linux 2023 con usuario `ec2-user`. Sustituir `<IP>` por la IP pública nueva y actualizar la sección "Servidor EC2" al terminar. Ejecutar los scripts desde un archivo en el servidor, no con `ssh ... bash -s`.

**1. Antes de empezar**

- En el PC, `git status` limpio y `git log origin/main` con el último commit: la máquina nueva solo recibe lo que está en GitHub.
- Security Group: 22 solo desde la IP del administrador y 80 desde `0.0.0.0/0`. Agregar 443 solo si se configura HTTPS.
- Si la máquina vieja sigue activa y tiene preguntas nuevas creadas desde `/admin`, exportarlas para no perderlas:

```bash
docker exec mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysqldump -h127.0.0.1 -uroot --no-tablespaces --default-character-set=utf8mb4 chatbot_db questions' </dev/null > questions.sql
```

**2. Preparar el servidor**

En instancias de 2 GB o menos, crear primero el swap. El `mkswap` de Amazon Linux 2023 no acepta `-q`.

```bash
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap defaults 0 0' | sudo tee -a /etc/fstab
```

```bash
sudo dnf install -y docker git rsync
sudo systemctl enable --now docker
sudo usermod -aG docker ec2-user
mkdir -p ~/proyectos

# Docker Compose. En una instancia ARM usar docker-compose-linux-aarch64.
cd /tmp
B=docker-compose-linux-x86_64
U=https://github.com/docker/compose/releases/latest/download
curl -fsSLO $U/$B && curl -fsSLO $U/$B.sha256 && sha256sum -c $B.sha256
sudo install -D -m 0755 $B /usr/local/lib/docker/cli-plugins/docker-compose
rm -f $B $B.sha256
```

Cerrar la sesión SSH y volver a entrar para usar Docker sin `sudo` (o usar `sudo docker` en la misma sesión, como en los despliegues automatizados). Luego clonar el proyecto:

```bash
git clone https://github.com/laguilar4/Chatbot.git ~/proyectos/chatbot
```

**3. Crear los secretos**

Sustituir `<IP>` y `<CLAVE_ADMIN>`. La clave se le pide al usuario, y si tiene caracteres especiales debe mantenerse entre comillas simples. En los despliegues del 2026-11-11, 2026-11-13, 2026-11-21, 2026-11-25, 2026-11-26 y 2026-11-28 se reutilizó la del `server/.env` local, enviada por `ssh` a un archivo temporal sin mostrarla.

```bash
cd ~/proyectos/chatbot
umask 077
mkdir -p ~/secrets
ROOT_PW=$(openssl rand -hex 24)
DB_PW=$(openssl rand -hex 24)
ADMIN_KEY='<CLAVE_ADMIN>'
printf 'MYSQL_ROOT_PASSWORD=%s\nMYSQL_DATABASE=chatbot_db\n' "$ROOT_PW" > ~/secrets/chatbot-mysql.env
cat > server/.env <<EOF
NODE_ENV=production
PORT=4000
CORS_ORIGIN=http://<IP>
DB_HOST=mysql
DB_PORT=3306
DB_USER=chatbot_user
DB_PASSWORD=$DB_PW
DB_NAME=chatbot_db
DB_CONNECTION_LIMIT=10
ADMIN_API_KEY=$ADMIN_KEY
EOF
umask 022
```

**4. Levantar MySQL y cargar los datos**

Continuar en la misma sesión para conservar `DB_PW`.

```bash
docker network create chatbot
docker volume create chatbot_mysql_data
docker run -d --name mysql --network chatbot --restart unless-stopped \
  --env-file ~/secrets/chatbot-mysql.env -v chatbot_mysql_data:/var/lib/mysql mysql:8.4 --performance-schema=OFF

as_root() { docker exec -i mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -h127.0.0.1 -uroot --default-character-set=utf8mb4 "$@"' sh "$@"; }

# Se conecta por TCP para no confundirse con el servidor temporal de la inicialización.
until as_root -e 'SELECT 1' </dev/null >/dev/null 2>&1; do sleep 2; done

{ echo 'USE chatbot_db;'; sed -n '/^CREATE TABLE IF NOT EXISTS/,/ENGINE=InnoDB/p' database.txt; } | as_root
as_root <<SQL
CREATE USER IF NOT EXISTS 'chatbot_user'@'%' IDENTIFIED BY '$DB_PW';
GRANT SELECT, INSERT, UPDATE, DELETE ON chatbot_db.* TO 'chatbot_user'@'%';
SQL
as_root < seed_preguntas.sql
as_root < analitica_clics.sql
# Opcional: recuperar el historial de clics guardado en el repositorio
as_root < seed_clics.sql
```

`seed_clics.sql` borra los clics existentes, así que solo se carga en una máquina recién creada, nunca en una que ya esté recibiendo visitas.

Si se exportó la base de la máquina vieja, no usar el seed: cargar el respaldo completo con `as_root chatbot_db < respaldo.sql` en lugar de las tablas y el seed. Si ese respaldo es de antes de las secciones, aplicar después `migracion_secciones.sql`, y en cualquier caso `analitica_clics.sql`.

Para actualizar una máquina que ya tiene una versión anterior (sin secciones), el orden es: respaldo con `mysqldump`, `git pull`, `as_root < migracion_secciones.sql`, `as_root < analitica_clics.sql` y reconstruir `server` y `client`. El código nuevo no funciona con la base vieja.

**5. Construir y levantar la aplicación**

```bash
docker build -t chatbot-server ./server
docker build -t chatbot-client ./client
docker run -d --name server --network chatbot --restart unless-stopped --env-file server/.env chatbot-server
docker run -d --name client --network chatbot --restart unless-stopped -p 80:80 chatbot-client
```

**6. Verificar**

- `docker logs server` muestra la conexión a MySQL, "Base GeoIP cargada" y la API escuchando.
- Desde fuera, `http://<IP>/`, `/admin`, `/api/health` y `/api/questions` responden 200.
- `/api/admin/questions` responde 401 sin clave y 200 con `x-api-key`.
- Desde fuera, los puertos 3306 y 4000 no responden.
- La página abre en un navegador real, también en el celular. `curl` no detecta los problemas de redirección a HTTPS.

## Base de datos y seeds

Estructura de tres niveles: `sections` → `subsections` → `questions` (cada pregunta tiene `subsection_id` obligatorio). Las llaves foráneas usan `ON DELETE RESTRICT`: no se borra una sección con subsecciones ni una subsección con preguntas, y la API responde 409 con un mensaje. `option_number` sigue siendo único en toda la tabla y ordena las preguntas dentro de su subsección.

- **Instalación nueva:** las tablas de `database.txt` (las tres `CREATE TABLE`) y luego `seed_preguntas.sql`.
- **Base existente sin secciones:** `migracion_secciones.sql`, una sola vez y con respaldo previo. Crea las tablas, ubica las preguntas 1 a 15 por número y deja cualquier otra en "Atención al Estudiante > Otras preguntas". Después se puede ejecutar el seed.
- `database.txt` no se puede ejecutar completo: la sección final son queries de referencia con `?` y da error de sintaxis en MySQL. El comando del README lo ejecuta entero, así que falla al llegar a esa parte.
- `seed_preguntas.sql` se genera desde `PreguntasRespuestas.xlsx` (hoja "Preguntas y respuestas", encabezados en la fila 4: Seccion, Subseccion, Pregunta, Respuesta): 21 secciones, 40 subsecciones y 268 preguntas, con ids fijos en el orden del Excel (`option_number` = id). Se regenera con `python scripts/generar_seed_preguntas.py PreguntasRespuestas.xlsx seed_preguntas.sql` (requiere `pip install openpyxl`); no editarlo a mano. Al generarlo se quita el número inicial de las subsecciones ("1. Orientación y oferta" queda "Orientación y oferta") porque el chat ya numera las opciones. **Reemplaza todo el contenido**: borra preguntas, subsecciones y secciones (también lo creado desde `/admin`) y conserva los clics con referencias en NULL. Se puede ejecutar varias veces con el mismo resultado.
- Las preguntas, secciones y subsecciones creadas o editadas desde `/admin` no llegan solas al seed. Hay que copiarlas a mano o quedarán fuera en una instalación nueva.
- **Clics:** `analitica_clics.sql` crea `question_clicks` y la vista `v_clics_preguntas` (columnas en español y hora de Colombia, pensada para Power BI). Se puede ejecutar varias veces.
- `seed_clics.sql`: copia de los 242 clics de la EC2 `18.234.195.226` exportados el 2026-11-28 a las 23:28 UTC (fechas en UTC, con los ids de `seed_preguntas.sql`). **Reemplaza todo el historial de clics**, así que no se debe ejecutar en producción si allí hay clics más nuevos. Va después de `seed_preguntas.sql` y `analitica_clics.sql`. La base local se cargó con él el 2026-11-28.
- **Power BI:** el 3306 no está publicado en la EC2. La vía simple es el botón "Descargar CSV (Power BI)" de la pestaña Estadísticas (`/api/admin/analytics/export`). Para conexión directa con la vista, usar un túnel SSH (`ssh -L 3307:<IP del contenedor mysql>:3306`) y un usuario de MySQL de solo lectura, nunca abrir el 3306.
- En local, MySQL corre con Laragon (`C:\laragon\bin\mysql\mysql-8.4.3-winx64\bin`, usuario `root` sin contraseña). La base local `chatbot_db` tiene desde el 2026-11-28 las 268 preguntas de `seed_preguntas.sql` y los 242 clics de `seed_clics.sql`; los respaldos previos están en `C:\Users\lagui\backups\`. Si Laragon no está abierto, MySQL se inicia con `mysqld.exe --defaults-file=my.ini` desde `C:\laragon\bin\mysql\mysql-8.4.3-winx64`.

## Pendientes

- Hacer commit y push de los cambios del 2026-11-28: burbuja de bienvenida (`ChatBot.jsx`, `ChatBot.css`), `seed_clics.sql`, `scripts/generar_seed_preguntas.py` y este `CLAUDE.md`. Hasta entonces, una máquina nueva clonada desde GitHub no los tendrá.
- Programar backups de MySQL (`mysqldump` hacia S3): hoy los datos solo están en el volumen de la EC2. Ya se reemplazaron cinco máquinas sin poder exportar su base, así que cualquier cambio hecho desde `/admin` se pierde con la máquina.
- Configurar HTTPS. Sirve un dominio propio o, para empezar, uno gratuito como `<ip-con-guiones>.sslip.io` con Let's Encrypt. Requiere modificar `client/nginx.conf`, publicar el 443 y renovar el certificado automáticamente.
- Resolver el acceso desde celular: en el PC carga, pero las visitas móviles no llegaban a Nginx. La causa probable es que el navegador móvil fuerza `https://` y el 443 no atiende. HTTPS lo resolvería.
- Revisar el Security Group de la EC2 nueva: solo 22 (desde la IP del administrador) y 80.
- Probar el scroll del chat en un navegador.
- Confirmar el número de WhatsApp: `client/.env`, `client/.env.example` y `client/Dockerfile` usan 573127384841, pero `README.md` y el valor por defecto de `client/src/config.js` tienen 573014837377.
