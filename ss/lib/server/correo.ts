import { ErrorHttp } from '@/lib/server/http';
import { MINUTOS_CODIGO } from '@/lib/server/verificacion';

/**
 * Envío del código de verificación por SMTP (paquete "nodemailer").
 * .env:  SMTP_HOST, SMTP_PORT (587 o 465), SMTP_USER, SMTP_PASS, SMTP_FROM ("SGI ITM <correo@dominio>")
 * Alternativa por HTTPS: BREVO_API_KEY (ver enviarPorBrevo). Sin SMTP_HOST ni BREVO_API_KEY, en desarrollo el código se imprime en la terminal donde corre `npm run dev`; en producción falla con 503.
 */
interface Transporte { sendMail(o: { from: string; to: string; subject: string; text: string; html: string }): Promise<unknown> }

let transporte: Transporte | null = null;
async function obtenerTransporte(): Promise<Transporte> {
  if (transporte) return transporte;
  const nodemailer = await import('nodemailer');
  const puerto = Number(process.env.SMTP_PORT ?? 587);
  transporte = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: puerto,
    secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : puerto === 465,
    // Sin estos tiempos, un puerto SMTP bloqueado por el hosting deja la petición colgada minutos.
    connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  }) as Transporte;
  return transporte;
}

/** ¿Se pueden enviar correos reales? En desarrollo siempre (el código se imprime en la terminal). */
export const correoConfigurado = () => Boolean(process.env.BREVO_API_KEY || process.env.SMTP_HOST) || process.env.NODE_ENV !== 'production';

interface Mensaje { to: string; subject: string; text: string; html: string }
const remitente = () => process.env.SMTP_FROM || process.env.SMTP_USER || 'no-reply@localhost';

/**
 * Envío por la API web de Brevo (HTTPS, puerto 443). Sirve donde el hosting bloquea los puertos SMTP (Render, Oracle, Railway…).
 * .env: BREVO_API_KEY (clave API de Brevo, empieza con «xkeysib-») y SMTP_FROM con un remitente verificado en Brevo.
 */
/** «Nombre <correo@dominio>» → { name, email } sin expresiones regulares costosas. */
function separarRemitente(texto: string): { name?: string; email: string } {
  const i = texto.lastIndexOf('<'), j = texto.lastIndexOf('>');
  if (i < 0 || j < i) return { email: texto.trim() };
  const nombre = texto.slice(0, i).trim().replace(/^"|"$/g, '').trim();
  return { name: nombre || undefined, email: texto.slice(i + 1, j).trim() };
}

async function enviarPorBrevo(m: Mensaje): Promise<void> {
  const sender = separarRemitente(remitente());
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': process.env.BREVO_API_KEY!, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ sender, to: [{ email: m.to }], subject: m.subject, textContent: m.text, htmlContent: m.html }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw Object.assign(new Error(`Brevo respondió ${res.status}: ${(await res.text()).slice(0, 300)}`), { code: res.status === 401 ? 'EAUTH' : res.status === 400 ? 'EENVELOPE' : 'EBREVO' });
}

/** Un solo punto de salida: API de Brevo si hay BREVO_API_KEY; si no, SMTP. */
async function despachar(m: Mensaje): Promise<void> {
  if (process.env.BREVO_API_KEY) return enviarPorBrevo(m);
  await (await obtenerTransporte()).sendMail({ from: remitente(), ...m });
}

/** Traduce el error técnico de SMTP a una pista para quien administra el servidor (solo va al registro del servidor). */
function pistaSmtp(e: unknown): string {
  const cod = (e as { code?: string })?.code ?? '';
  if (cod === 'EAUTH') return 'Credenciales rechazadas (SMTP: usuario/clave; Brevo API: BREVO_API_KEY incorrecta; en Gmail usa una «contraseña de aplicación»).';
  if (cod === 'ETIMEDOUT' || cod === 'ESOCKET' || cod === 'ECONNECTION') return 'No hay conexión con el servidor SMTP: revisa SMTP_HOST/SMTP_PORT o si el hosting bloquea ese puerto (prueba 465 o 2525).';
  if (cod === 'EENVELOPE') return 'El remitente o destinatario fue rechazado: revisa SMTP_FROM (debe ser un remitente verificado en Brevo).';
  return 'Revisa la configuración SMTP con «npm run verificar».';
}

export type Proposito = 'registro' | 'recuperacion';

export async function enviarCodigo(correo: string, codigo: string, proposito: Proposito = 'registro'): Promise<void> {
  const rec = proposito === 'recuperacion';
  if (!process.env.SMTP_HOST && !process.env.BREVO_API_KEY) {
    if (process.env.NODE_ENV === 'production') throw new ErrorHttp(503, 'El envío de correos no está configurado. Avisa al administrador del sistema.');
    console.log(`\n[correo · modo desarrollo] Código de ${rec ? 'recuperación' : 'registro'} para ${correo}: ${codigo}\n`);
    return;
  }
  const texto = `Tu código ${rec ? 'para recuperar tu contraseña' : 'de verificación'} en el Sistema de Acciones Correctivas del ITMorelia es: ${codigo}\n\nVence en ${MINUTOS_CODIGO} minutos. Si no lo solicitaste, ignora este mensaje${rec ? ' (tu contraseña actual no cambia)' : ''}.`;
  const html = `<div style="font-family:Arial,sans-serif;max-width:420px;margin:auto;color:#1e293b">
    <h2 style="color:#0F3470;margin:0 0 8px">${rec ? 'Recupera tu contraseña' : 'Verifica tu correo'}</h2>
    <p>Usa este código para ${rec ? 'crear una nueva contraseña' : 'terminar tu registro'} en el Sistema de Acciones Correctivas del Instituto Tecnológico de Morelia:</p>
    <p style="font-size:34px;letter-spacing:8px;font-weight:bold;background:#F3F6FA;padding:14px;text-align:center;border-radius:12px;color:#0F3470">${codigo}</p>
    <p style="font-size:13px;color:#64748b">Vence en ${MINUTOS_CODIGO} minutos. Si no lo solicitaste, ignora este mensaje.</p></div>`;
  try {
    await despachar({ to: correo, subject: rec ? `Código para recuperar tu contraseña: ${codigo}` : `Tu código de verificación: ${codigo}`, text: texto, html });
  } catch (e) {
    console.error('[correo] no se pudo enviar el código:', e instanceof Error ? e.message : e, '→', pistaSmtp(e));
    throw new ErrorHttp(503, 'No pudimos enviar el correo. Inténtalo de nuevo en unos minutos.');
  }
}

/** Correo genérico (avisos). Sin SMTP_HOST: en desarrollo se imprime en la terminal; en producción devuelve false. */
export async function enviarCorreo(para: string, asunto: string, texto: string, html?: string): Promise<boolean> {
  if (!process.env.SMTP_HOST && !process.env.BREVO_API_KEY) {
    if (process.env.NODE_ENV === 'production') return false;
    console.log(`\n[correo · modo desarrollo] Para ${para} — ${asunto}\n${texto}\n`);
    return true;
  }
  try {
    await despachar({ to: para, subject: asunto, text: texto, html: html ?? `<pre style="font-family:Arial,sans-serif;white-space:pre-wrap">${texto.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!)}</pre>` });
    return true;
  } catch (e) {
    console.error('[correo] no se pudo enviar a', para, e instanceof Error ? e.message : e, '→', pistaSmtp(e));
    return false;
  }
}
