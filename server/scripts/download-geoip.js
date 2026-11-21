// Descarga la base gratuita "IP to City Lite" de DB-IP (licencia CC BY 4.0) y la descomprime.
// Uso: node scripts/download-geoip.js [ruta-destino]   (por defecto geo/dbip-city-lite.mmdb)
// DB-IP publica una versión por mes; si la del mes actual aún no existe, prueba con las anteriores.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const target = path.resolve(process.argv[2] ?? 'geo/dbip-city-lite.mmdb');
fs.mkdirSync(path.dirname(target), { recursive: true });

const months = [0, 1, 2].map((back) => {
  const d = new Date();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - back);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
});

for (const month of months) {
  const url = `https://download.db-ip.com/free/dbip-city-lite-${month}.mmdb.gz`;
  try {
    const res = await fetch(url);
    if (!res.ok) {
      console.warn(`No disponible ${url} (${res.status})`);
      continue;
    }
    const tmp = `${target}.tmp`;
    await pipeline(Readable.fromWeb(res.body), zlib.createGunzip(), fs.createWriteStream(tmp));
    fs.renameSync(tmp, target);
    const mb = (fs.statSync(target).size / 1024 / 1024).toFixed(0);
    console.log(`✅ Base GeoIP ${month} guardada en ${target} (${mb} MB)`);
    process.exit(0);
  } catch (err) {
    console.warn(`Falló ${url}: ${err.message}`);
  }
}

console.error('❌ No se pudo descargar la base GeoIP');
process.exit(1);
