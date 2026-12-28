/**
 * Recordatorio para completar el Planificador: lunes a sábado, de 10:00 a 23:00,
 * cuando pasaron más de 3 horas sin nada cargado.
 */

export const INICIO_MIN = 10 * 60;
export const FIN_MIN = 23 * 60;
export const UMBRAL_MIN = 3 * 60;

/**
 * @param {{inicio_min:number, fin_min:number}[]} bloquesHoy bloques de hoy, en cualquier orden.
 * @param {number} ahoraMin minutos desde las 00:00 (hora argentina).
 * @returns {number} minutos sin registro que cuentan para el aviso.
 */
export function minutosSinRegistro(bloquesHoy, ahoraMin) {
  // Cuenta desde el fin del último bloque ya empezado (o desde las 10:00).
  // Los huecos anteriores y los bloques planificados a futuro no disparan aviso.
  const ultimoFin = (bloquesHoy || [])
    .filter((b) => Number(b.inicio_min) < ahoraMin)
    .reduce((max, b) => Math.max(max, Math.min(Number(b.fin_min) || 0, ahoraMin)), INICIO_MIN);
  return Math.max(0, ahoraMin - ultimoFin);
}

export function debeRecordarRegistro(bloquesHoy, ahoraMin, fechaIso) {
  const esDomingo = new Date(`${fechaIso}T12:00:00Z`).getUTCDay() === 0;
  if (esDomingo || ahoraMin < INICIO_MIN || ahoraMin > FIN_MIN) return false;
  return minutosSinRegistro(bloquesHoy, ahoraMin) > UMBRAL_MIN;
}
