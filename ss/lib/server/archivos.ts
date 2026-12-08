import { createHash, randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { prisma } from '@/lib/prisma';

/**
 * Almacén de evidencias y fotos. Cada archivo se identifica con una clave aleatoria (sin extensión ni nombre original) y
 * NUNCA está dentro de /public: solo se puede leer por la API, que comprueba permisos.
 *
 * Dos modos (variable ALMACEN_TIPO):
 *  - «disco» (por defecto): carpeta ALMACEN_DIR. Para un servidor propio; conviene un disco con respaldo.
 *  - «db»: dentro de PostgreSQL (tabla «archivos»). Para hosting sin disco persistente (Render gratis); los respaldos de la base lo incluyen.
 */
export const ALMACEN_TIPO: 'disco' | 'db' = process.env.ALMACEN_TIPO === 'db' ? 'db' : 'disco';
export const ALMACEN_DIR = path.resolve(/*turbopackIgnore: true*/ process.env.ALMACEN_DIR || path.join(/*turbopackIgnore: true*/ process.cwd(), 'storage', 'evidencias'));

const CLAVE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Rechaza cualquier cosa que no sea un UUID (evita «../» en disco y claves arbitrarias en la base). */
function validar(clave: string): string {
  if (!CLAVE.test(clave)) throw new Error('Clave de archivo no válida');
  return clave;
}

export async function guardarArchivo(datos: Buffer): Promise<{ clave: string; sha256: string }> {
  const clave = randomUUID();
  if (ALMACEN_TIPO === 'db') {
    await prisma.archivo.create({ data: { clave, datos: new Uint8Array(datos) } });
  } else {
    await fs.mkdir(/*turbopackIgnore: true*/ ALMACEN_DIR, { recursive: true });
    await fs.writeFile(/*turbopackIgnore: true*/ path.join(/*turbopackIgnore: true*/ ALMACEN_DIR, validar(clave)), datos, { flag: 'wx', mode: 0o600 });
  }
  return { clave, sha256: createHash('sha256').update(datos).digest('hex') };
}

export async function leerArchivo(clave: string): Promise<Buffer | null> {
  try {
    validar(clave);
    if (ALMACEN_TIPO === 'db') {
      const a = await prisma.archivo.findUnique({ where: { clave } });
      return a ? Buffer.from(a.datos) : null;
    }
    return await fs.readFile(/*turbopackIgnore: true*/ path.join(/*turbopackIgnore: true*/ ALMACEN_DIR, clave));
  } catch { return null; }
}

/** Borra el archivo si existe; nunca lanza (un archivo huérfano no debe romper la operación). */
export async function borrarArchivo(clave: string | null | undefined): Promise<void> {
  if (!clave) return;
  try {
    validar(clave);
    if (ALMACEN_TIPO === 'db') await prisma.archivo.deleteMany({ where: { clave } });
    else await fs.unlink(/*turbopackIgnore: true*/ path.join(/*turbopackIgnore: true*/ ALMACEN_DIR, clave));
  } catch { /* ya no estaba */ }
}
