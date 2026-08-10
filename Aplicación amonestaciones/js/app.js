/* ============================================================
   Control de Llamados de Atención — arranque y control general
   ============================================================ */

import { APP, TIPO_MAPA, LLAMADOS_POR_AMONESTACION } from './config.js';
import { almacen, leerAjustes, guardarAjustes } from './store.js';
import {
  amonestacionesFaltantes, amonestacionesHuerfanas, pendientesDelMes, vencidas
} from './dominio.js';
import {
  uid, hoyISO, ahoraISO, normalizar, capitalizarNombre,
  diasRestantesDelMes, descargarArchivo, plural, nombrePeriodo, periodoActual
} from './utils.js';
import * as V from './vistas.js';
import { pdfLlamado, pdfAmonestacion } from './pdf.js';

/* ---------------- Estado de la interfaz ---------------- */

const RUTAS = [
  { id: 'panel',          titulo: 'Panel',       icono: 'M3 12h4l3 8 4-16 3 8h4' },
  { id: 'nuevo',          titulo: 'Nuevo',       icono: 'M12 5v14M5 12h14' },
  { id: 'llamados',       titulo: 'Llamados',    icono: 'M4 6h16M4 12h16M4 18h10' },
  { id: 'amonestaciones', titulo: 'Amonest.',    icono: 'M12 9v4m0 4h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z' },
  { id: 'trabajadores',   titulo: 'Personal',    icono: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm14 10v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8' },
  { id: 'ajustes',        titulo: 'Ajustes',     icono: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-3a7.4 7.4 0 0 0-.1-1l2-1.6-2-3.4-2.4 1a7.6 7.6 0 0 0-1.7-1L14.8 2h-4l-.4 2.6a7.6 7.6 0 0 0-1.7 1l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2l-2 1.6 2 3.4 2.4-1c.5.4 1.1.7 1.7 1l.4 2.4h4l.4-2.6c.6-.2 1.2-.6 1.7-1l2.4 1 2-3.4-2-1.6c0-.3.1-.6.1-1Z' }
];

const ui = {
  ruta: 'panel',
  estadoNube: { estado: 'local', mensaje: 'Solo en este equipo', modo: 'local' },
  ajustes: leerAjustes(),
  filtros: {
    panel:          { periodo: 'todos', cuadrilla: 'todas' },
    llamados:       { periodo: 'todos', cuadrilla: 'todas', tipo: 'todos', busqueda: '' },
    amonestaciones: { periodo: 'todos', estado: 'todas' },
    trabajadores:   { busqueda: '' }
  },
  firma: null,
  promptInstalar: null,
  conciliando: false,
  avisoMostrado: false
};

const $  = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const datos = () => almacen.datos;

/* ---------------- Arranque ---------------- */

document.addEventListener('estado-nube', (e) => {
  ui.estadoNube = e.detail;
  pintarEstadoNube();
});

window.addEventListener('hashchange', () => { irARuta(rutaDelHash(), true); });

almacen.alCambiar(() => {
  conciliar();
  // No re-dibujar mientras se está llenando el formulario
  if (ui.ruta !== 'nuevo' || !$('#formLlamado')) dibujar();
  pintarNavegacion();
  revisarAvisos();
});

arrancar();

async function arrancar() {
  pintarNavegacion();
  pintarEstadoNube();
  ui.ruta = rutaDelHash();
  registrarServiceWorker();
  prepararInstalacion();
  conectarEventosGlobales();

  await almacen.iniciar();
  await conciliar();
  dibujar();
  pintarNavegacion();
  revisarAvisos();
}

function rutaDelHash() {
  const r = (location.hash || '').replace('#/', '').trim();
  return RUTAS.some(x => x.id === r) ? r : 'panel';
}

function irARuta(id, desdeHash = false) {
  ui.ruta = id;
  if (!desdeHash) location.hash = '#/' + id;
  dibujar();
  pintarNavegacion();
  window.scrollTo({ top: 0 });
}

/* ---------------- Navegación ---------------- */

function pintarNavegacion() {
  const pendientes = datos().amonestaciones.filter(a => !a.entregada).length;

  $('#navInferior').innerHTML = RUTAS.map(r => `
    <button data-ruta="${r.id}" class="${ui.ruta === r.id ? 'activo' : ''}">
      <svg viewBox="0 0 24 24"><path d="${r.icono}"/></svg>
      ${r.titulo}
      ${r.id === 'amonestaciones' && pendientes ? `<span class="punto-alerta">${pendientes}</span>` : ''}
    </button>`).join('');

  $('#tabsSuperior').innerHTML = RUTAS.map(r => `
    <button data-ruta="${r.id}" class="${ui.ruta === r.id ? 'activo' : ''}">
      ${r.titulo}${r.id === 'amonestaciones' && pendientes ? ` (${pendientes})` : ''}
    </button>`).join('');
}

function pintarEstadoNube() {
  const el = $('#estadoNube');
  if (!el) return;
  const { estado, mensaje } = ui.estadoNube;
  el.textContent = mensaje;
  el.className = 'estado-nube' + (estado === 'conectado' ? ' conectado' : (estado === 'sin-linea' || estado === 'error' ? ' sin-linea' : ''));
}

/* ---------------- Dibujado ---------------- */

function dibujar() {
  const d = datos();
  const c = $('#contenido');
  switch (ui.ruta) {
    case 'nuevo':          c.innerHTML = V.vistaNuevo(d, ui.ajustes); conectarFormulario(); break;
    case 'llamados':       c.innerHTML = V.vistaLlamados(d, ui.ajustes, ui.filtros.llamados); break;
    case 'amonestaciones': c.innerHTML = V.vistaAmonestaciones(d, ui.ajustes, ui.filtros.amonestaciones); break;
    case 'trabajadores':   c.innerHTML = V.vistaTrabajadores(d, ui.ajustes, ui.filtros.trabajadores); break;
    case 'ajustes':        c.innerHTML = V.vistaAjustes(d, ui.ajustes, ui.estadoNube); break;
    default:               c.innerHTML = V.vistaPanel(d, ui.ajustes, ui.filtros.panel);
  }
}

/* ---------------- Eventos globales ---------------- */

function conectarEventosGlobales() {
  document.body.addEventListener('click', alHacerClic);
  document.body.addEventListener('change', alCambiar);
  document.body.addEventListener('input', alEscribir);
}

async function alHacerClic(ev) {
  const btnRuta = ev.target.closest('[data-ruta]');
  if (btnRuta) { irARuta(btnRuta.dataset.ruta); return; }

  const btn = ev.target.closest('[data-accion]');
  if (!btn) {
    if (ev.target === $('#capaModal')) cerrarModal();
    return;
  }
  const { accion, id } = btn.dataset;

  switch (accion) {
    /* --- llamados --- */
    case 'ver-llamado':     abrirModal(V.modalDetalleLlamado(buscar('llamados', id))); break;
    case 'pdf-llamado':     await conPdf(() => pdfLlamado(buscar('llamados', id), ui.ajustes)); break;
    case 'borrar-llamado':
      abrirModal(V.modalConfirmar('Eliminar llamado',
        'Se eliminará el llamado de atención. Si formaba parte de una amonestación, esa amonestación también se eliminará y se recalculará.',
        'confirmar-borrar-llamado', id));
      break;
    case 'confirmar-borrar-llamado': {
      const relacionadas = datos().amonestaciones.filter(a => (a.llamadoIds || []).includes(id));
      for (const a of relacionadas) await almacen.borrar('amonestaciones', a.id);
      await almacen.borrar('llamados', id);
      cerrarModal(); avisar('Llamado eliminado'); dibujar();
      break;
    }

    /* --- amonestaciones --- */
    case 'entregar':        abrirModal(V.modalEntrega(buscar('amonestaciones', id))); conectarFirma(); break;
    case 'confirmar-entrega': await confirmarEntrega(id); break;
    case 'desmarcar-entrega': {
      const a = buscar('amonestaciones', id);
      await almacen.guardar('amonestaciones', { ...a, entregada: false, fechaEntrega: null });
      avisar('Se marcó como NO entregada'); dibujar();
      break;
    }
    case 'pdf-amonestacion': {
      const a = buscar('amonestaciones', id);
      const ll = (a.llamadoIds || []).map(x => buscar('llamados', x)).filter(Boolean);
      await conPdf(() => pdfAmonestacion(a, ll, ui.ajustes));
      break;
    }
    case 'borrar-amonestacion':
      abrirModal(V.modalConfirmar('Eliminar amonestación',
        'La amonestación se volverá a generar automáticamente mientras los llamados sigan registrados. Para quitarla de forma definitiva elimine primero alguno de sus llamados.',
        'confirmar-borrar-amonestacion', id));
      break;
    case 'confirmar-borrar-amonestacion':
      await almacen.borrar('amonestaciones', id);
      cerrarModal(); avisar('Amonestación eliminada'); dibujar();
      break;

    /* --- trabajadores --- */
    case 'historial':         abrirModal(V.modalHistorial(buscar('trabajadores', id), datos())); break;
    case 'editar-trabajador': abrirModal(V.modalEditarTrabajador(buscar('trabajadores', id))); break;
    case 'guardar-trabajador': await guardarTrabajador(id); break;

    /* --- ajustes --- */
    case 'guardar-firebase':  await guardarFirebase(); break;
    case 'copiar-firebase':   copiarFirebase(); break;
    case 'quitar-firebase':   quitarFirebase(); break;
    case 'guardar-avisos':    guardarAvisos(); break;
    case 'guardar-empresa':   guardarEmpresa(); break;
    case 'exportar':          exportar(); break;
    case 'importar':          $('#archivoImportar')?.click(); break;
    case 'instalar':          instalar(); break;

    case 'ir-amonestaciones': cerrarModal(); irARuta('amonestaciones'); break;
    case 'cerrar-modal':      cerrarModal(); break;
  }
}

function alCambiar(ev) {
  const f = ev.target.closest('[data-filtro]');
  if (f) {
    const conf = ui.filtros[ui.ruta];
    if (conf) { conf[f.dataset.filtro] = f.value; dibujar(); }
    return;
  }
  if (ev.target.id === 'archivoImportar') importarArchivo(ev.target.files?.[0]);
}

let temporizadorBusqueda = null;
function alEscribir(ev) {
  const f = ev.target.closest('[data-filtro]');
  if (f && f.type === 'search') {
    clearTimeout(temporizadorBusqueda);
    const valor = f.value;
    temporizadorBusqueda = setTimeout(() => {
      const conf = ui.filtros[ui.ruta];
      if (!conf) return;
      conf[f.dataset.filtro] = valor;
      dibujar();
      const nuevo = $(`[data-filtro="${f.dataset.filtro}"]`);
      if (nuevo) { nuevo.focus(); nuevo.setSelectionRange(valor.length, valor.length); }
    }, 280);
  }
}

/* ---------------- Formulario de llamado ---------------- */

function conectarFormulario() {
  const form = $('#formLlamado');
  if (!form) return;

  const refrescarDeclaracion = () => {
    const nombre = $('#nombre').value;
    const tipo = form.querySelector('input[name=tipo]:checked')?.value || 'epp';
    $('#declaracion').innerHTML = V.declaracionHTML(nombre, tipo);
  };

  $('#nombre').addEventListener('input', () => {
    refrescarDeclaracion();
    // autocompletar la cuadrilla si el trabajador ya existe
    const t = datos().trabajadores.find(x => normalizar(x.nombre) === normalizar($('#nombre').value));
    if (t && !$('#cuadrilla').value) $('#cuadrilla').value = t.cuadrilla || '';
  });

  form.addEventListener('change', (ev) => {
    if (ev.target.name === 'tipo') {
      $('#bloqueEpp').classList.toggle('oculto', ev.target.value !== 'epp');
      $$('#chipsTipo .punto').forEach(p => { p.style.background = ''; });
      const punto = ev.target.parentElement.querySelector('.punto');
      if (punto) punto.style.background = TIPO_MAPA[ev.target.value]?.color || '';
      refrescarDeclaracion();
    }
    if (ev.target.name === 'epp' && ev.target.value === 'otro') {
      $('#bloqueEppOtro').classList.toggle('oculto', !ev.target.checked);
    }
    if (ev.target.id === 'seNego') {
      $('#bloqueTestigo').classList.toggle('oculto', !ev.target.checked);
      $('#cajaFirma').classList.toggle('inhabilitada', ev.target.checked);
    }
  });

  $('#btnLimpiarForm').addEventListener('click', () => { irARuta('nuevo'); });
  form.addEventListener('submit', guardarLlamado);

  conectarFirma();
}

async function guardarLlamado(ev) {
  ev.preventDefault();
  const form = ev.currentTarget;

  const nombre = capitalizarNombre($('#nombre').value);
  const cuadrilla = $('#cuadrilla').value.trim();
  const tipo = form.querySelector('input[name=tipo]:checked')?.value;
  const eppFaltantes = $$('input[name=epp]:checked', form).map(x => x.value);
  const seNegoAFirmar = $('#seNego').checked;

  if (!nombre) return avisar('Escriba el nombre del colaborador', 'error');
  if (!cuadrilla) return avisar('Indique la cuadrilla', 'error');
  if (tipo === 'epp' && !eppFaltantes.length) return avisar('Marque al menos un EPP que no estaba usando', 'error');

  const firmaVacia = !ui.firma || ui.firma.estaVacia();
  if (!seNegoAFirmar && firmaVacia) return avisar('Pida la firma o marque «Se negó a firmar»', 'error');

  const trabajador = await asegurarTrabajador(nombre, cuadrilla);

  const llamado = {
    id: uid('ll_'),
    trabajadorId: trabajador.id,
    nombre,
    cuadrilla,
    fecha: $('#fecha').value || hoyISO(),
    tipo,
    eppFaltantes: tipo === 'epp' ? eppFaltantes : [],
    eppOtro: $('#eppOtro')?.value.trim() || '',
    descripcion: $('#descripcion').value.trim(),
    lugar: $('#lugar').value.trim(),
    supervisor: $('#supervisor').value.trim(),
    seNegoAFirmar,
    testigo: seNegoAFirmar ? $('#testigo').value.trim() : '',
    firma: seNegoAFirmar ? null : ui.firma.datos(),
    creado: ahoraISO()
  };

  const boton = form.querySelector('button[type=submit]');
  boton.disabled = true;
  try {
    const antes = new Set(datos().amonestaciones.map(a => a.id));
    await almacen.guardar('llamados', llamado);
    await conciliar();
    avisar('Llamado guardado', 'exito');

    const suya = datos().amonestaciones.find(a => !antes.has(a.id) && a.trabajadorId === trabajador.id);
    irARuta('llamados');
    if (suya) {
      abrirModal(V.modalAmonestacionGenerada(nombre, suya, LLAMADOS_POR_AMONESTACION));
    }
  } catch (e) {
    console.error(e);
    avisar('No se pudo guardar: ' + (e.message || e), 'error');
  } finally {
    boton.disabled = false;
  }
}

async function asegurarTrabajador(nombre, cuadrilla) {
  const existente = datos().trabajadores.find(t => normalizar(t.nombre) === normalizar(nombre));
  if (existente) {
    if (cuadrilla && existente.cuadrilla !== cuadrilla) {
      const actualizado = { ...existente, cuadrilla };
      await almacen.guardar('trabajadores', actualizado);
      return actualizado;
    }
    return existente;
  }
  const nuevo = { id: uid('tr_'), nombre, cuadrilla, creado: ahoraISO() };
  await almacen.guardar('trabajadores', nuevo);
  return nuevo;
}

/* ---------------- Firma ---------------- */

function conectarFirma() {
  const lienzo = $('#lienzoFirma');
  if (!lienzo) { ui.firma = null; return; }

  const ctx = lienzo.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const ajustarTamano = () => {
    const r = lienzo.getBoundingClientRect();
    lienzo.width = Math.max(1, Math.round(r.width * dpr));
    lienzo.height = Math.max(1, Math.round(r.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#111';
  };
  ajustarTamano();

  let dibujando = false, vacia = true;
  const punto = (ev) => {
    const r = lienzo.getBoundingClientRect();
    return { x: ev.clientX - r.left, y: ev.clientY - r.top };
  };

  lienzo.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    dibujando = true; vacia = false;
    lienzo.setPointerCapture(ev.pointerId);
    const p = punto(ev);
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + 0.1, p.y); ctx.stroke();
  });
  lienzo.addEventListener('pointermove', (ev) => {
    if (!dibujando) return;
    ev.preventDefault();
    const p = punto(ev);
    ctx.lineTo(p.x, p.y); ctx.stroke();
  });
  const soltar = () => { dibujando = false; };
  lienzo.addEventListener('pointerup', soltar);
  lienzo.addEventListener('pointercancel', soltar);
  lienzo.addEventListener('pointerleave', soltar);

  $('#btnLimpiarFirma')?.addEventListener('click', () => {
    ctx.clearRect(0, 0, lienzo.width, lienzo.height);
    vacia = true;
  });

  ui.firma = {
    estaVacia: () => vacia,
    datos: () => {
      if (vacia) return null;
      // fondo blanco para que la firma se vea bien en el PDF
      const tmp = document.createElement('canvas');
      tmp.width = lienzo.width; tmp.height = lienzo.height;
      const c2 = tmp.getContext('2d');
      c2.fillStyle = '#fff'; c2.fillRect(0, 0, tmp.width, tmp.height);
      c2.drawImage(lienzo, 0, 0);
      return tmp.toDataURL('image/png');
    },
    limpiar: () => { ctx.clearRect(0, 0, lienzo.width, lienzo.height); vacia = true; }
  };
}

/* ---------------- Entrega de amonestaciones ---------------- */

async function confirmarEntrega(id) {
  const a = buscar('amonestaciones', id);
  if (!a) return;
  const nego = $('#entNego').checked;
  if (!nego && (!ui.firma || ui.firma.estaVacia())) {
    return avisar('Pida la firma de recibido o marque «Se negó a firmar»', 'error');
  }
  await almacen.guardar('amonestaciones', {
    ...a,
    entregada: true,
    fechaEntrega: $('#entFecha').value || hoyISO(),
    entregadaPor: $('#entPor').value.trim(),
    observaciones: $('#entObs').value.trim(),
    seNegoAFirmar: nego,
    firmaEntrega: nego ? null : ui.firma.datos()
  });
  cerrarModal();
  avisar('Amonestación marcada como entregada', 'exito');
  dibujar();
  pintarNavegacion();
}

/* ---------------- Conciliación (regla de las 2 faltas) ---------------- */

async function conciliar() {
  if (ui.conciliando) return [];
  ui.conciliando = true;
  try {
    const d = datos();

    const huerfanas = amonestacionesHuerfanas(d.llamados, d.amonestaciones);
    for (const a of huerfanas) await almacen.borrar('amonestaciones', a.id);

    const nuevas = amonestacionesFaltantes(
      d.llamados,
      d.amonestaciones.filter(a => !huerfanas.includes(a))
    );
    if (nuevas.length) {
      await almacen.guardarVarios('amonestaciones', nuevas);
      // reflejar de una vez en modo nube (onSnapshot puede tardar)
      for (const n of nuevas) {
        if (!d.amonestaciones.some(a => a.id === n.id)) d.amonestaciones.push(n);
      }
    }
    return nuevas;
  } catch (e) {
    console.error('Error al generar amonestaciones:', e);
    return [];
  } finally {
    ui.conciliando = false;
  }
}

/* ---------------- Avisos de fin de mes ---------------- */

function revisarAvisos() {
  if (ui.avisoMostrado) return;
  const d = datos();
  const delMes = pendientesDelMes(d.amonestaciones);
  const atrasadas = vencidas(d.amonestaciones);
  const dias = diasRestantesDelMes();
  const umbral = ui.ajustes.diasAvisoFinDeMes ?? 5;

  if (!delMes.length && !atrasadas.length) return;
  if (!atrasadas.length && dias > umbral) return;

  ui.avisoMostrado = true;

  if (ui.ajustes.notificaciones && 'Notification' in window && Notification.permission === 'granted') {
    const titulo = atrasadas.length
      ? `${plural(atrasadas.length, 'amonestación vencida', 'amonestaciones vencidas')}`
      : `Quedan ${plural(dias, 'día', 'días')} del mes`;
    const cuerpo = atrasadas.length
      ? 'Hay amonestaciones de meses anteriores sin entregar.'
      : `Tiene ${plural(delMes.length, 'amonestación pendiente', 'amonestaciones pendientes')} de entregar en ${nombrePeriodo(periodoActual())}.`;
    try {
      navigator.serviceWorker?.ready
        .then(reg => reg.showNotification(titulo, { body: cuerpo, icon: 'iconos/icono-192.png', tag: 'fin-de-mes' }))
        .catch(() => new Notification(titulo, { body: cuerpo }));
    } catch { /* sin permiso */ }
  }
}

/* ---------------- Ajustes ---------------- */

async function guardarFirebase() {
  const texto = $('#cfgFirebase').value.trim();
  if (!texto) return avisar('Pegue la configuración de Firebase', 'error');
  let cfg;
  try {
    cfg = JSON.parse(texto.replace(/^\s*(const|let|var)\s+\w+\s*=\s*/, '').replace(/;\s*$/, '')
      .replace(/([{,]\s*)([A-Za-z_$][\w$]*)\s*:/g, '$1"$2":')
      .replace(/'/g, '"').replace(/,(\s*[}\]])/g, '$1'));
  } catch {
    return avisar('La configuración no tiene un formato válido', 'error');
  }
  if (!cfg.projectId || !cfg.apiKey) return avisar('Falta apiKey o projectId', 'error');

  ui.ajustes = { ...ui.ajustes, firebase: cfg };
  guardarAjustes(ui.ajustes);
  avisar('Configuración guardada. Reiniciando…', 'exito');
  setTimeout(() => location.reload(), 900);
}

function copiarFirebase() {
  const texto = $('#cfgFirebase').value.trim();
  if (!texto) return avisar('No hay configuración que copiar', 'error');
  navigator.clipboard?.writeText(texto)
    .then(() => avisar('Configuración copiada', 'exito'))
    .catch(() => avisar('No se pudo copiar', 'error'));
}

function quitarFirebase() {
  ui.ajustes = { ...ui.ajustes, firebase: null };
  guardarAjustes(ui.ajustes);
  avisar('Sincronización desconectada. Reiniciando…');
  setTimeout(() => location.reload(), 900);
}

async function guardarAvisos() {
  const dias = Math.min(20, Math.max(1, Number($('#cfgDias').value) || 5));
  const quiere = $('#cfgNotif').checked;

  if (quiere && 'Notification' in window && Notification.permission !== 'granted') {
    const permiso = await Notification.requestPermission();
    if (permiso !== 'granted') {
      avisar('No se autorizaron las notificaciones del sistema', 'error');
    }
  }
  ui.ajustes = { ...ui.ajustes, diasAvisoFinDeMes: dias, notificaciones: quiere };
  guardarAjustes(ui.ajustes);
  ui.avisoMostrado = false;
  avisar('Avisos guardados', 'exito');
  dibujar();
  revisarAvisos();
}

function guardarEmpresa() {
  ui.ajustes = {
    ...ui.ajustes,
    empresa: $('#cfgEmpresa').value.trim(),
    supervisorPredeterminado: $('#cfgSupervisor').value.trim()
  };
  guardarAjustes(ui.ajustes);
  avisar('Datos guardados', 'exito');
}

async function guardarTrabajador(id) {
  const t = buscar('trabajadores', id);
  const nombre = capitalizarNombre($('#edNombre').value);
  const cuadrilla = $('#edCuadrilla').value.trim();
  if (!nombre) return avisar('El nombre no puede quedar vacío', 'error');

  await almacen.guardar('trabajadores', { ...t, nombre, cuadrilla });
  for (const l of datos().llamados.filter(x => x.trabajadorId === id)) {
    await almacen.guardar('llamados', { ...l, nombre, cuadrilla });
  }
  for (const a of datos().amonestaciones.filter(x => x.trabajadorId === id)) {
    await almacen.guardar('amonestaciones', { ...a, nombre, cuadrilla });
  }
  cerrarModal();
  avisar('Trabajador actualizado', 'exito');
  dibujar();
}

function exportar() {
  const paquete = almacen.exportar();
  descargarArchivo(`respaldo-llamados-${hoyISO()}.json`, JSON.stringify(paquete, null, 2));
  avisar('Respaldo descargado', 'exito');
}

async function importarArchivo(archivo) {
  if (!archivo) return;
  try {
    const paquete = JSON.parse(await archivo.text());
    await almacen.importar(paquete);
    await conciliar();
    avisar('Respaldo importado', 'exito');
    dibujar();
    pintarNavegacion();
  } catch (e) {
    avisar('No se pudo importar: ' + (e.message || e), 'error');
  }
}

/* ---------------- Instalación / Service Worker ---------------- */

function registrarServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (location.protocol === 'file:') return;   // hace falta http(s)
  navigator.serviceWorker.register('sw.js').catch(e => console.warn('SW:', e));
}

function prepararInstalacion() {
  window.addEventListener('beforeinstallprompt', (ev) => {
    ev.preventDefault();
    ui.promptInstalar = ev;
    $('#btnInstalar')?.classList.remove('oculto');
  });
  window.addEventListener('appinstalled', () => {
    ui.promptInstalar = null;
    $('#btnInstalar')?.classList.add('oculto');
    avisar('Aplicación instalada', 'exito');
  });
  $('#btnInstalar')?.addEventListener('click', instalar);
}

async function instalar() {
  if (!ui.promptInstalar) {
    return avisar('Use el menú del navegador: «Instalar aplicación» o «Agregar a pantalla de inicio»');
  }
  ui.promptInstalar.prompt();
  await ui.promptInstalar.userChoice;
  ui.promptInstalar = null;
  $('#btnInstalar')?.classList.add('oculto');
}

/* ---------------- Utilidades de interfaz ---------------- */

function buscar(col, id) { return datos()[col].find(x => x.id === id); }

function abrirModal(html) {
  const capa = $('#capaModal');
  capa.innerHTML = html;
  capa.classList.remove('oculto');
  document.body.style.overflow = 'hidden';
}

function cerrarModal() {
  const capa = $('#capaModal');
  capa.classList.add('oculto');
  capa.innerHTML = '';
  document.body.style.overflow = '';
  ui.firma = null;   // el lienzo del modal ya no existe
}

function avisar(texto, tipo = '') {
  const cont = $('#avisos');
  const el = document.createElement('div');
  el.className = 'aviso ' + tipo;
  el.textContent = texto;
  cont.appendChild(el);
  setTimeout(() => el.remove(), 3600);
}

async function conPdf(fn) {
  try { avisar('Generando PDF…'); await fn(); }
  catch (e) { avisar(e.message || 'No se pudo generar el PDF', 'error'); }
}

/* Utilidades expuestas para depuración */
window.APP_LLAMADOS = { almacen, ui, APP };
