import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';

export const MINUTOS_CODIGO = 15;
export const MAX_INTENTOS_CODIGO = 5;

/** Código numérico de 6 dígitos generado con aleatoriedad criptográfica. */
export const generarCodigo = () => String(randomInt(0, 1_000_000)).padStart(6, '0');

/** HMAC con el secreto de la app y el correo: el código de una persona no sirve para otro correo. */
export const hashCodigo = (correo: string, codigo: string) => {
  const secreto = process.env.NEXTAUTH_SECRET;
  // En producción jamás se usa una clave conocida: sin NEXTAUTH_SECRET los códigos serían predecibles.
  if (!secreto && process.env.NODE_ENV === 'production') throw new Error('Falta NEXTAUTH_SECRET en producción');
  return createHmac('sha256', secreto || 'solo-desarrollo').update(`${correo}:${codigo.trim()}`).digest('hex');
};

export function codigoCoincide(correo: string, codigo: string, hashGuardado: string): boolean {
  const a = Buffer.from(hashCodigo(correo, codigo));
  const b = Buffer.from(hashGuardado);
  return a.length === b.length && timingSafeEqual(a, b);
}
