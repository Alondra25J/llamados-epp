/* ============================================================
   Generación de PDF (jsPDF se carga solo la primera vez y
   queda guardado para funcionar sin conexión)
   ============================================================ */

import { TIPO_MAPA, EPP_MAPA } from './config.js';
import { fmtFechaLarga, fmtFecha, nombrePeriodo } from './utils.js';
import { textoDeclaracion, textoDeclaracionAmonestacion, resumenFalta } from './dominio.js';

const URL_JSPDF = 'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js';
let cargando = null;

async function jsPDF() {
  if (window.jspdf?.jsPDF) return window.jspdf.jsPDF;
  if (!cargando) {
    cargando = new Promise((ok, mal) => {
      const s = document.createElement('script');
      s.src = URL_JSPDF;
      s.onload = () => ok();
      s.onerror = () => mal(new Error('No se pudo cargar el generador de PDF. Conéctese a internet una vez para descargarlo.'));
      document.head.appendChild(s);
    });
  }
  await cargando;
  if (!window.jspdf?.jsPDF) throw new Error('No se pudo cargar el generador de PDF.');
  return window.jspdf.jsPDF;
}

const VERDE = [173, 208, 16];
const M = 18;              // margen
const ANCHO = 216;         // carta en mm
const UTIL = ANCHO - M * 2;

function encabezado(doc, titulo, empresa) {
  doc.setFillColor(...VERDE);
  doc.rect(0, 0, ANCHO, 26, 'F');
  doc.setTextColor(0, 0, 0);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(titulo, M, 13);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(empresa || 'Seguridad Ocupacional', M, 20);
  return 38;
}

function seccion(doc, y, titulo) {
  doc.setFillColor(245, 248, 232);
  doc.rect(M, y - 5.5, UTIL, 8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(0, 0, 0);
  doc.text(titulo.toUpperCase(), M + 3, y);
  return y + 10;
}

function dato(doc, y, etiqueta, valor) {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(etiqueta + ':', M, y);
  doc.setFont('helvetica', 'normal');
  const lineas = doc.splitTextToSize(String(valor || '—'), UTIL - 42);
  doc.text(lineas, M + 42, y);
  return y + Math.max(6, lineas.length * 4.8);
}

function parrafoDeclaracion(doc, y, texto) {
  const lineas = doc.splitTextToSize(texto, UTIL - 10);
  const alto = lineas.length * 5.4 + 10;
  doc.setDrawColor(...VERDE);
  doc.setFillColor(250, 252, 240);
  doc.setLineWidth(0.6);
  doc.rect(M, y - 5, UTIL, alto, 'FD');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.setTextColor(0, 0, 0);
  doc.text(lineas, M + 5, y + 2);
  return y + alto + 6;
}

function bloqueFirma(doc, y, { firma, seNego, nombre, testigo, etiqueta = 'Firma del colaborador' }) {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(etiqueta.toUpperCase(), M, y);
  y += 4;

  const alto = 32;
  doc.setDrawColor(190, 195, 185);
  doc.setLineWidth(0.4);
  doc.rect(M, y, UTIL, alto);

  if (seNego) {
    doc.setTextColor(200, 30, 25);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text('SE NEGÓ A FIRMAR', ANCHO / 2, y + 14, { align: 'center' });
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(0, 0, 0);
    if (testigo) doc.text('Testigo: ' + testigo, ANCHO / 2, y + 22, { align: 'center' });
  } else if (firma) {
    try { doc.addImage(firma, 'PNG', M + 4, y + 2, UTIL - 8, alto - 4, undefined, 'FAST'); }
    catch { /* imagen inválida */ }
  }
  y += alto + 5;

  doc.setFontSize(9);
  doc.setTextColor(70, 70, 70);
  doc.text(nombre || '', M, y);
  doc.setTextColor(0, 0, 0);
  return y + 8;
}

function pie(doc, texto) {
  doc.setFontSize(7.5);
  doc.setTextColor(120, 120, 120);
  doc.text(texto, M, 275);
  doc.setTextColor(0, 0, 0);
}

/* ---------------- Documentos ---------------- */

export async function pdfLlamado(l, ajustes = {}) {
  const JsPDF = await jsPDF();
  const doc = new JsPDF({ unit: 'mm', format: 'letter' });

  let y = encabezado(doc, 'LLAMADO DE ATENCIÓN', ajustes.empresa);

  y = seccion(doc, y, 'Información general');
  y = dato(doc, y, 'Colaborador', l.nombre);
  y = dato(doc, y, 'Cuadrilla', l.cuadrilla || '—');
  y = dato(doc, y, 'Fecha', fmtFechaLarga(l.fecha));
  y = dato(doc, y, 'Lugar / proyecto', l.lugar);
  y = dato(doc, y, 'Reporta', l.supervisor);
  y += 3;

  y = seccion(doc, y, 'Falta cometida');
  y = dato(doc, y, 'Tipo', TIPO_MAPA[l.tipo]?.nombre || 'Otra falta');
  if (l.tipo === 'epp') {
    const faltantes = (l.eppFaltantes || [])
      .map(id => id === 'otro' && l.eppOtro ? l.eppOtro : (EPP_MAPA[id] || id));
    y = dato(doc, y, 'EPP no utilizado', faltantes.join(', ') || '—');
  }
  if (l.descripcion) y = dato(doc, y, 'Descripción', l.descripcion);
  y += 4;

  y = seccion(doc, y, 'Declaración del colaborador');
  y = parrafoDeclaracion(doc, y, textoDeclaracion(l.nombre, l.tipo));

  y = bloqueFirma(doc, y, {
    firma: l.firma, seNego: l.seNegoAFirmar, nombre: l.nombre, testigo: l.testigo
  });

  pie(doc, `Documento generado por la aplicación de Control de Llamados de Atención · ${fmtFecha(new Date().toISOString())}`);
  doc.save(`Llamado ${limpio(l.nombre)} ${l.fecha}.pdf`);
}

export async function pdfAmonestacion(a, llamados, ajustes = {}) {
  const JsPDF = await jsPDF();
  const doc = new JsPDF({ unit: 'mm', format: 'letter' });

  let y = encabezado(doc, 'AMONESTACIÓN ESCRITA', ajustes.empresa);

  y = seccion(doc, y, 'Información general');
  y = dato(doc, y, 'Colaborador', a.nombre);
  y = dato(doc, y, 'Cuadrilla', a.cuadrilla || '—');
  y = dato(doc, y, 'Mes de entrega', nombrePeriodo(a.periodo));
  y = dato(doc, y, 'Fecha de emisión', fmtFechaLarga(a.fecha));
  y += 3;

  y = seccion(doc, y, `Llamados de atención acumulados (${llamados.length})`);
  doc.setFontSize(9.5);
  for (const l of llamados) {
    doc.setFont('helvetica', 'bold');
    doc.text('•  ' + fmtFecha(l.fecha) + ' — ' + (TIPO_MAPA[l.tipo]?.nombre || 'Falta'), M + 2, y);
    y += 5;
    doc.setFont('helvetica', 'normal');
    const det = doc.splitTextToSize(resumenFalta(l), UTIL - 14);
    doc.text(det, M + 8, y);
    y += det.length * 4.6 + 3;
  }
  y += 3;

  y = seccion(doc, y, 'Declaración del colaborador');
  y = parrafoDeclaracion(doc, y, textoDeclaracionAmonestacion(a.nombre, llamados.length));

  if (a.observaciones) y = dato(doc, y, 'Observaciones', a.observaciones);

  y = bloqueFirma(doc, y, {
    firma: a.firmaEntrega, seNego: a.seNegoAFirmar, nombre: a.nombre,
    testigo: a.entregadaPor, etiqueta: 'Firma de recibido del colaborador'
  });

  doc.setFontSize(9);
  doc.text('Entregada por: ' + (a.entregadaPor || '________________________'), M, y);
  doc.text('Fecha de entrega: ' + (a.fechaEntrega ? fmtFecha(a.fechaEntrega) : '____________'), M + 100, y);

  pie(doc, `Documento generado por la aplicación de Control de Llamados de Atención · ${fmtFecha(new Date().toISOString())}`);
  doc.save(`Amonestacion ${limpio(a.nombre)} ${a.periodo}.pdf`);
}

function limpio(txt) {
  return String(txt || 'sin-nombre').normalize('NFD').replace(/[^\w\s-]/g, '').trim() || 'sin-nombre';
}
