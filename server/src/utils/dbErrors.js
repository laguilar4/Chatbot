import { HttpError } from './HttpError.js';

/**
 * Ejecuta una operación de base de datos y traduce los errores de restricciones de MySQL
 * a errores HTTP con mensajes para el usuario.
 * - duplicate: mensaje para ER_DUP_ENTRY (409)
 * - missingParent: { field, message } para una llave foránea que no existe (400)
 * - inUse: mensaje cuando el registro tiene dependientes y no se puede borrar (409)
 */
export async function withDbErrors(fn, { duplicate, missingParent, inUse } = {}) {
  try {
    return await fn();
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY' && duplicate) throw HttpError.conflict(duplicate);
    if (err.code === 'ER_NO_REFERENCED_ROW_2' && missingParent) {
      throw HttpError.badRequest(missingParent.message, [missingParent]);
    }
    if (err.code === 'ER_ROW_IS_REFERENCED_2' && inUse) throw HttpError.conflict(inUse);
    throw err;
  }
}
