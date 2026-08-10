/* ============================================================
   Reglas del negocio
   - Cada N llamados de atención acumulados = 1 amonestación
   - Las amonestaciones se entregan dentro del mismo mes
   ============================================================ */

import { LLAMADOS_POR_AMONESTACION, TIPO_MAPA, EPP_MAPA } from './config.js';
import { periodoDe, periodoActual, ahoraISO, agrupar } from './utils.js';

/** Ids de llamados que ya están incluidos en alguna amonestación */
export function llamadosCubiertos(amonestaciones) {
  const s = new Set();
  for (const a of amonestaciones) (a.llamadoIds || []).forEach(id => s.add(id));
  return s;
}

/** Orden estable e igual en todos los dispositivos */
function ordenar(a, b) {
  if (a.fecha !== b.fecha) return a.fecha < b.fecha ? -1 : 1;
  return a.id < b.id ? -1 : 1;
}

/**
 * Calcula qué amonestaciones deberían existir según los llamados registrados.
 * El id es determinista (depende de los llamados que la componen) para que
 * dos dispositivos que calculen a la vez no generen duplicados.
 */
export function amonestacionesFaltantes(llamados, amonestaciones) {
  const cubiertos = llamadosCubiertos(amonestaciones);
  const existentes = new Set(amonestaciones.map(a => a.id));
  const nuevas = [];

  const porTrabajador = agrupar(
    llamados.filter(l => !cubiertos.has(l.id)),
    l => l.trabajadorId || ('sn:' + (l.nombre || ''))
  );

  for (const [trabajadorId, lista] of porTrabajador) {
    const pendientes = [...lista].sort(ordenar);
    while (pendientes.length >= LLAMADOS_POR_AMONESTACION) {
      const grupo = pendientes.splice(0, LLAMADOS_POR_AMONESTACION);
      const ultimo = grupo[grupo.length - 1];
      const id = 'am_' + grupo.map(l => l.id).sort().join('-');
      if (existentes.has(id)) continue;
      nuevas.push({
        id,
        trabajadorId,
        nombre: ultimo.nombre,
        cuadrilla: ultimo.cuadrilla || '',
        llamadoIds: grupo.map(l => l.id),
        fecha: ultimo.fecha,                  // fecha del llamado que la detonó
        periodo: periodoDe(ultimo.fecha),     // mes en que debe entregarse
        creada: ahoraISO(),
        entregada: false,
        fechaEntrega: null,
        entregadaPor: '',
        firmaEntrega: null,
        seNegoAFirmar: false,
        observaciones: ''
      });
    }
  }
  return nuevas;
}

/** Amonestaciones que quedaron apuntando a llamados borrados */
export function amonestacionesHuerfanas(llamados, amonestaciones) {
  const ids = new Set(llamados.map(l => l.id));
  return amonestaciones.filter(a => (a.llamadoIds || []).some(x => !ids.has(x)));
}

/* ---------------- Estado de entrega ---------------- */

export const ESTADO = { ENTREGADA: 'entregada', PENDIENTE: 'pendiente', VENCIDA: 'vencida' };

export function estadoAmonestacion(a) {
  if (a.entregada) return ESTADO.ENTREGADA;
  return a.periodo < periodoActual() ? ESTADO.VENCIDA : ESTADO.PENDIENTE;
}

/** Pendientes que corresponden al mes en curso (deben entregarse antes de que termine) */
export function pendientesDelMes(amonestaciones) {
  return amonestaciones.filter(a => !a.entregada && a.periodo === periodoActual());
}

export function vencidas(amonestaciones) {
  return amonestaciones.filter(a => !a.entregada && a.periodo < periodoActual());
}

/* ---------------- Descripciones ---------------- */

export function resumenFalta(l) {
  const tipo = TIPO_MAPA[l.tipo];
  if (l.tipo === 'epp') {
    const faltantes = (l.eppFaltantes || []).map(id => id === 'otro' && l.eppOtro ? l.eppOtro : EPP_MAPA[id] || id);
    return faltantes.length ? `Sin: ${faltantes.join(', ')}` : (tipo?.nombre || 'No uso de EPP');
  }
  return l.descripcion?.trim() || tipo?.nombre || 'Falta';
}

/** Texto de aceptación que firma el colaborador */
export function textoDeclaracion(nombre, tipoId) {
  const t = TIPO_MAPA[tipoId] || TIPO_MAPA.otro;
  const quien = nombre?.trim() || '_____________________';
  return `Yo, ${quien}, he recibido un llamado de atención por ${t.motivo}. ` +
         `Además, se me suministró información sobre ${t.refuerzo}, ` +
         `por lo que acepto la falta en la que he incurrido.`;
}

export function textoDeclaracionAmonestacion(nombre, cantidad) {
  const quien = nombre?.trim() || '_____________________';
  return `Yo, ${quien}, he recibido una AMONESTACIÓN ESCRITA por haber acumulado ` +
         `${cantidad} llamados de atención en materia de seguridad ocupacional y normas de la empresa. ` +
         `Se me explicaron nuevamente las normas y las consecuencias de reincidir, ` +
         `por lo que acepto la amonestación en la que he incurrido.`;
}

/* ---------------- Estadísticas ---------------- */

export function estadisticas(datos, { periodo = 'todos', cuadrilla = 'todas' } = {}) {
  const filtra = (x) =>
    (periodo === 'todos' || periodoDe(x.fecha) === periodo) &&
    (cuadrilla === 'todas' || (x.cuadrilla || 'Sin cuadrilla') === cuadrilla);

  const llamados = datos.llamados.filter(filtra);
  const amonestaciones = datos.amonestaciones.filter(filtra);

  const porCuadrilla = contar(llamados, l => l.cuadrilla || 'Sin cuadrilla');
  const porTipo = contar(llamados, l => TIPO_MAPA[l.tipo]?.nombre || 'Otra falta');

  const porEpp = new Map();
  for (const l of llamados) {
    if (l.tipo !== 'epp') continue;
    for (const id of (l.eppFaltantes || [])) {
      const nombre = id === 'otro' && l.eppOtro ? l.eppOtro : (EPP_MAPA[id] || id);
      porEpp.set(nombre, (porEpp.get(nombre) || 0) + 1);
    }
  }

  const amonPorTrabajador = contar(amonestaciones, a => a.nombre || 'Sin nombre');
  const llamPorTrabajador = contar(llamados, l => l.nombre || 'Sin nombre');

  return {
    llamados,
    amonestaciones,
    totalLlamados: llamados.length,
    totalAmonestaciones: amonestaciones.length,
    pendientes: amonestaciones.filter(a => !a.entregada).length,
    vencidas: amonestaciones.filter(a => !a.entregada && a.periodo < periodoActual()).length,
    porCuadrilla: ordenarMapa(porCuadrilla),
    porTipo: ordenarMapa(porTipo),
    porEpp: ordenarMapa(porEpp),
    topAmonestados: ordenarMapa(amonPorTrabajador).slice(0, 6),
    topLlamados: ordenarMapa(llamPorTrabajador).slice(0, 6)
  };
}

function contar(lista, fn) {
  const m = new Map();
  for (const x of lista) { const k = fn(x); m.set(k, (m.get(k) || 0) + 1); }
  return m;
}

function ordenarMapa(m) {
  return [...m.entries()].map(([nombre, valor]) => ({ nombre, valor })).sort((a, b) => b.valor - a.valor);
}
