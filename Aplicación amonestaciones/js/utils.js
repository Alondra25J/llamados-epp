/* Utilidades generales */

const MESES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio',
               'Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];

/* ---------- Identificadores ---------- */
export function uid(prefijo = '') {
  const azar = Math.random().toString(36).slice(2, 8);
  return `${prefijo}${Date.now().toString(36)}${azar}`;
}

/* ---------- Fechas (todo se maneja como 'YYYY-MM-DD' en hora local) ---------- */
export function hoyISO() {
  const d = new Date();
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}

export function ahoraISO() {
  return new Date().toISOString();
}

function dos(n) { return String(n).padStart(2, '0'); }

/** '2026-08-10' -> '10/08/2026' */
export function fmtFecha(iso) {
  if (!iso) return '—';
  const soloFecha = String(iso).slice(0, 10);
  const [a, m, d] = soloFecha.split('-');
  if (!a || !m || !d) return soloFecha;
  return `${d}/${m}/${a}`;
}

/** '2026-08-10' -> '10 de agosto de 2026' */
export function fmtFechaLarga(iso) {
  if (!iso) return '—';
  const [a, m, d] = String(iso).slice(0, 10).split('-');
  const mes = MESES[Number(m) - 1] || '';
  return `${Number(d)} de ${mes.toLowerCase()} de ${a}`;
}

/** '2026-08-10' -> '2026-08' */
export function periodoDe(iso) { return String(iso || '').slice(0, 7); }

export function periodoActual() { return hoyISO().slice(0, 7); }

/** '2026-08' -> 'Agosto 2026' */
export function nombrePeriodo(p) {
  if (!p) return '—';
  const [a, m] = p.split('-');
  return `${MESES[Number(m) - 1] || m} ${a}`;
}

/** Devuelve los últimos n periodos incluyendo el actual: ['2026-03', ... , '2026-08'] */
export function ultimosPeriodos(n) {
  const salida = [];
  const d = new Date();
  d.setDate(1);
  for (let i = n - 1; i >= 0; i--) {
    const t = new Date(d.getFullYear(), d.getMonth() - i, 1);
    salida.push(`${t.getFullYear()}-${dos(t.getMonth() + 1)}`);
  }
  return salida;
}

/** Días que faltan para que termine el mes en curso (hoy = 0 si es el último día) */
export function diasRestantesDelMes() {
  const d = new Date();
  const ultimo = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  return ultimo - d.getDate();
}

/* ---------- Texto ---------- */
/** Normaliza para comparar nombres: sin tildes, minúsculas, espacios simples */
const DIACRITICOS = new RegExp('[' + String.fromCharCode(0x0300) + '-' + String.fromCharCode(0x036f) + ']', 'g');

export function normalizar(txt) {
  return String(txt || '')
    .normalize('NFD').replace(DIACRITICOS, '')
    .toLowerCase().trim().replace(/\s+/g, ' ');
}

/** Convierte a "Título De Cada Palabra" respetando conectores */
export function capitalizarNombre(txt) {
  const menores = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'e']);
  return String(txt || '').trim().replace(/\s+/g, ' ').toLowerCase()
    .split(' ')
    .map((p, i) => (i > 0 && menores.has(p)) ? p : p.charAt(0).toUpperCase() + p.slice(1))
    .join(' ');
}

export function esc(txt) {
  return String(txt ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export function plural(n, singular, plural_) {
  return `${n} ${n === 1 ? singular : plural_}`;
}

/* ---------- Varios ---------- */
export function agrupar(lista, fn) {
  const m = new Map();
  for (const x of lista) {
    const k = fn(x);
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(x);
  }
  return m;
}

export function descargarArchivo(nombre, contenido, tipo = 'application/json') {
  const blob = contenido instanceof Blob ? contenido : new Blob([contenido], { type: tipo });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
