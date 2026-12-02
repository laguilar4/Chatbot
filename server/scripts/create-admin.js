// Crea un administrador del panel o cambia su contraseña (se guarda con bcrypt).
//
//   En local:   node --env-file=.env scripts/create-admin.js <usuario>
//   En Docker:  docker exec -it server node scripts/create-admin.js <usuario>
//
// La contraseña se pide sin mostrarla en pantalla, o se toma de ADMIN_PASSWORD si está definida.
import readline from 'node:readline';
import { pool } from '../src/config/db.js';
import { adminRepository as repo } from '../src/repositories/admin.repository.js';
import { hashPassword } from '../src/services/auth.service.js';

const MIN_LENGTH = 10;

function askHidden(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (text) => {
      if (text.includes(question)) rl.output.write(text);
    };
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write('\n');
      resolve(answer);
    });
  });
}

async function main() {
  const username = process.argv[2]?.trim();
  if (!username || username.length > 60) {
    console.error('Uso: node scripts/create-admin.js <usuario>');
    process.exit(1);
  }

  let password = process.env.ADMIN_PASSWORD;
  if (!password) {
    password = await askHidden(`Contraseña para "${username}" (mínimo ${MIN_LENGTH} caracteres): `);
    const again = await askHidden('Repite la contraseña: ');
    if (password !== again) throw new Error('Las contraseñas no coinciden');
  }
  if (password.length < MIN_LENGTH) throw new Error(`La contraseña debe tener al menos ${MIN_LENGTH} caracteres`);

  const hash = await hashPassword(password);
  const existing = await repo.findUserByUsername(username);
  if (existing) {
    await repo.updatePassword(existing.id, hash);
    console.log(`✅ Contraseña de "${username}" actualizada`);
  } else {
    await repo.createUser(username, hash);
    console.log(`✅ Administrador "${username}" creado`);
  }
}

main()
  .catch((err) => {
    console.error(`❌ ${err.message}`);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
