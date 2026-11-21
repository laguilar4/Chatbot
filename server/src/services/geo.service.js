import fs from 'node:fs';
import path from 'node:path';
import maxmind from 'maxmind';
import { env } from '../config/env.js';

// Ubicación aproximada a partir de la IP, con la base local de DB-IP (CC BY 4.0).
// La IP no se envía a terceros ni se guarda: solo se conservan país, región y ciudad.
let reader = null;

export async function initGeo() {
  const file = path.resolve(env.GEOIP_DB_PATH);
  if (!fs.existsSync(file)) {
    console.warn(`⚠️  Sin base GeoIP en ${file}: los clics se guardarán sin país ni ciudad`);
    return;
  }
  try {
    reader = await maxmind.open(file);
    console.log('🌎 Base GeoIP cargada');
  } catch (err) {
    console.warn(`⚠️  No se pudo abrir la base GeoIP (${err.message}): los clics se guardarán sin ubicación`);
  }
}

const EMPTY = { countryCode: null, country: null, region: null, city: null };
// DB-IP agrega aclaraciones entre paréntesis ("Estados Unidos de América (los)", "Bogotá (Fontibon)");
// se quitan para que las ciudades y países se agrupen bien.
const pickName = (names) => {
  const name = names?.es ?? names?.en;
  return name ? name.replace(/\s*\([^)]*\)\s*$/, '').trim() || name : null;
};
const cut = (value, max) => (value ? value.slice(0, max) : null);

export function lookupLocation(ip) {
  if (!reader || !ip) return EMPTY;
  const clean = ip.startsWith('::ffff:') ? ip.slice(7) : ip;
  if (!maxmind.validate(clean)) return EMPTY;
  try {
    const record = reader.get(clean);
    if (!record) return EMPTY;
    return {
      countryCode: cut(record.country?.iso_code, 2),
      country: cut(pickName(record.country?.names), 80),
      region: cut(pickName(record.subdivisions?.[0]?.names), 120),
      city: cut(pickName(record.city?.names), 120),
    };
  } catch {
    return EMPTY;
  }
}
