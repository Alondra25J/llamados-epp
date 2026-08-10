/* ============================================================
   Vistas: cada función devuelve el HTML de una pantalla
   ============================================================ */

import { EPP, TIPOS, TIPO_MAPA, LLAMADOS_POR_AMONESTACION } from './config.js';
import {
  esc, fmtFecha, hoyISO, nombrePeriodo, periodoActual, ultimosPeriodos,
  diasRestantesDelMes, plural, periodoDe
} from './utils.js';
import {
  estadisticas, estadoAmonestacion, ESTADO, resumenFalta, textoDeclaracion,
  pendientesDelMes, vencidas
} from './dominio.js';

/* ---------------- Piezas reutilizables ---------------- */

function barras(items, { max = null, rojo = false, vacio = 'Sin datos' } = {}) {
  if (!items.length) return `<p class="pista">${vacio}</p>`;
  const tope = max ?? Math.max(...items.map(i => i.valor), 1);
  return `<div class="grafico">` + items.map(i => `
    <div class="barra-fila">
      <span class="nombre" title="${esc(i.nombre)}">${esc(i.nombre)}</span>
      <span class="barra-pista"><span class="barra-valor ${rojo ? 'rojo' : ''}" style="width:${Math.round(i.valor / tope * 100)}%"></span></span>
      <span class="cifra">${i.valor}</span>
    </div>`).join('') + `</div>`;
}

function tarjeta(titulo, contenido, extra = '') {
  return `<section class="tarjeta">
    <div class="tarjeta-cabecera"><h2>${titulo}</h2>${extra}</div>
    ${contenido}
  </section>`;
}

function opciones(lista, seleccionado) {
  return lista.map(v => `<option value="${esc(v.valor)}" ${v.valor === seleccionado ? 'selected' : ''}>${esc(v.texto)}</option>`).join('');
}

export function bannerVencimiento(datos, ajustes) {
  const dias = diasRestantesDelMes();
  const delMes = pendientesDelMes(datos.amonestaciones);
  const atrasadas = vencidas(datos.amonestaciones);
  const partes = [];

  if (atrasadas.length) {
    partes.push(`<div class="banner critico">
      <span class="icono">⛔</span>
      <div>
        <strong>${plural(atrasadas.length, 'amonestación vencida', 'amonestaciones vencidas')}</strong>
        <p>Corresponden a meses anteriores y todavía no se han entregado. Debieron entregarse dentro de su mes.</p>
      </div>
    </div>`);
  }

  if (delMes.length && dias <= (ajustes.diasAvisoFinDeMes ?? 5)) {
    partes.push(`<div class="banner ${dias <= 2 ? 'critico' : ''}">
      <span class="icono">⏳</span>
      <div>
        <strong>Quedan ${plural(dias, 'día', 'días')} para que termine ${nombrePeriodo(periodoActual())}</strong>
        <p>Tiene ${plural(delMes.length, 'amonestación pendiente', 'amonestaciones pendientes')} de entregar este mes.</p>
      </div>
    </div>`);
  }
  return partes.join('');
}

/* ---------------- 1. Panel / Dashboard ---------------- */

export function vistaPanel(datos, ajustes, filtros) {
  const periodos = ['todos', ...new Set([...datos.llamados.map(l => periodoDe(l.fecha)), periodoActual()])]
    .filter(Boolean).sort().reverse();
  const cuadrillas = ['todas', ...new Set(datos.llamados.map(l => l.cuadrilla || 'Sin cuadrilla'))].filter(Boolean);

  const e = estadisticas(datos, filtros);
  const dias = diasRestantesDelMes();
  const delMes = pendientesDelMes(datos.amonestaciones).length;

  const meses = ultimosPeriodos(6);
  const serie = meses.map(p => ({
    p,
    llam: datos.llamados.filter(l => periodoDe(l.fecha) === p).length,
    amon: datos.amonestaciones.filter(a => a.periodo === p).length
  }));
  const topeSerie = Math.max(...serie.map(s => s.llam), 1);

  return `
  <h1>Panel de control</h1>
  ${bannerVencimiento(datos, ajustes)}

  <div class="filtros">
    <div class="campo">
      <label for="fPeriodo">Mes</label>
      <select id="fPeriodo" data-filtro="periodo">
        ${opciones(periodos.map(p => ({ valor: p, texto: p === 'todos' ? 'Todos los meses' : nombrePeriodo(p) })), filtros.periodo)}
      </select>
    </div>
    <div class="campo">
      <label for="fCuadrilla">Cuadrilla</label>
      <select id="fCuadrilla" data-filtro="cuadrilla">
        ${opciones(cuadrillas.map(c => ({ valor: c, texto: c === 'todas' ? 'Todas las cuadrillas' : c })), filtros.cuadrilla)}
      </select>
    </div>
  </div>

  <div class="indicadores">
    <div class="indicador"><div class="cifra">${e.totalLlamados}</div><div class="rotulo">Llamados de atención</div></div>
    <div class="indicador"><div class="cifra">${e.totalAmonestaciones}</div><div class="rotulo">Amonestaciones</div></div>
    <div class="indicador ${e.pendientes ? 'alerta' : ''}"><div class="cifra">${e.pendientes}</div><div class="rotulo">Pendientes de entregar</div></div>
    <div class="indicador ${delMes && dias <= 7 ? 'alerta' : ''}"><div class="cifra">${dias}</div><div class="rotulo">Días para cerrar el mes</div></div>
  </div>

  <div class="rejilla-2">
    ${tarjeta('Llamados por cuadrilla', barras(e.porCuadrilla, { vacio: 'Aún no hay llamados registrados.' }))}
    ${tarjeta('Tipo de llamado de atención', barras(e.porTipo, { vacio: 'Aún no hay llamados registrados.' }))}
  </div>

  <div class="rejilla-2">
    ${tarjeta('Trabajadores más amonestados', barras(e.topAmonestados, { rojo: true, vacio: 'Nadie tiene amonestaciones en este filtro.' }))}
    ${tarjeta('Trabajadores con más llamados', barras(e.topLlamados, { vacio: 'Aún no hay llamados registrados.' }))}
  </div>

  ${tarjeta('EPP que más se omite', barras(e.porEpp, { vacio: 'Aún no hay llamados por EPP.' }))}

  ${tarjeta('Tendencia de los últimos 6 meses', `
    <div class="tendencia">
      ${serie.map(s => `
        <div class="col" title="${nombrePeriodo(s.p)}: ${s.llam} llamados, ${s.amon} amonestaciones">
          <span class="tope">${s.llam}</span>
          <span class="torre" style="height:${Math.round(s.llam / topeSerie * 100)}%"></span>
          <span class="torre rojo" style="height:${Math.round(s.amon / topeSerie * 100)}%"></span>
          <span class="pie">${nombrePeriodo(s.p).slice(0, 3)}</span>
        </div>`).join('')}
    </div>
    <div class="leyenda">
      <span><i style="background:#add010"></i> Llamados de atención</span>
      <span><i style="background:#d92d20"></i> Amonestaciones</span>
    </div>`)}
  `;
}

/* ---------------- 2. Nuevo llamado ---------------- */

export function vistaNuevo(datos, ajustes, borrador = {}) {
  const b = { fecha: hoyISO(), tipo: 'epp', eppFaltantes: [], ...borrador };
  const nombres = [...new Set(datos.trabajadores.map(t => t.nombre))].sort();
  const cuadrillas = [...new Set([
    ...datos.cuadrillas.map(c => c.nombre),
    ...datos.trabajadores.map(t => t.cuadrilla)
  ].filter(Boolean))].sort();

  return `
  <h1>Nuevo llamado de atención</h1>

  <form id="formLlamado" autocomplete="off">

    <section class="tarjeta">
      <div class="tarjeta-cabecera"><h2><span class="paso">1</span>Información general y falta</h2></div>

      <div class="fila">
        <div class="campo">
          <label for="nombre">Nombre del colaborador *</label>
          <input type="text" id="nombre" name="nombre" list="listaNombres" required
                 placeholder="Ej. Juan Pérez Mora" value="${esc(b.nombre || '')}">
          <datalist id="listaNombres">${nombres.map(n => `<option value="${esc(n)}">`).join('')}</datalist>
        </div>
        <div class="campo">
          <label for="cuadrilla">Cuadrilla *</label>
          <input type="text" id="cuadrilla" name="cuadrilla" list="listaCuadrillas" required
                 placeholder="Ej. Cuadrilla 3" value="${esc(b.cuadrilla || '')}">
          <datalist id="listaCuadrillas">${cuadrillas.map(c => `<option value="${esc(c)}">`).join('')}</datalist>
        </div>
      </div>

      <div class="fila">
        <div class="campo">
          <label for="fecha">Fecha *</label>
          <input type="date" id="fecha" name="fecha" required value="${esc(b.fecha)}" max="${hoyISO()}">
        </div>
        <div class="campo">
          <label for="lugar">Lugar / proyecto</label>
          <input type="text" id="lugar" name="lugar" placeholder="Ej. Planta 2, área de soldadura" value="${esc(b.lugar || '')}">
        </div>
      </div>

      <div class="campo">
        <label for="supervisor">Reportado por</label>
        <input type="text" id="supervisor" name="supervisor" placeholder="Nombre de quien reporta"
               value="${esc(b.supervisor ?? ajustes.supervisorPredeterminado ?? '')}">
      </div>

      <div class="campo">
        <span class="etiqueta">Motivo del llamado *</span>
        <div class="chips" id="chipsTipo">
          ${TIPOS.map(t => `
            <label class="chip">
              <input type="radio" name="tipo" value="${t.id}" ${b.tipo === t.id ? 'checked' : ''}>
              <span class="punto" style="background:${b.tipo === t.id ? t.color : ''}"></span>${esc(t.nombre)}
            </label>`).join('')}
        </div>
      </div>

      <div class="campo ${b.tipo === 'epp' ? '' : 'oculto'}" id="bloqueEpp">
        <span class="etiqueta">¿Cuál EPP no estaba usando? *</span>
        <div class="rejilla-epp">
          ${EPP.map(x => `
            <label class="casilla">
              <input type="checkbox" name="epp" value="${x.id}" ${(b.eppFaltantes || []).includes(x.id) ? 'checked' : ''}>
              ${esc(x.nombre)}
            </label>`).join('')}
        </div>
        <div class="campo ${(b.eppFaltantes || []).includes('otro') ? '' : 'oculto'}" id="bloqueEppOtro" style="margin-top:10px">
          <label for="eppOtro">¿Cuál otro EPP?</label>
          <input type="text" id="eppOtro" name="eppOtro" value="${esc(b.eppOtro || '')}" placeholder="Especifique">
        </div>
      </div>

      <div class="campo">
        <label for="descripcion">Descripción de lo sucedido</label>
        <textarea id="descripcion" name="descripcion" placeholder="Detalle breve del hecho…">${esc(b.descripcion || '')}</textarea>
      </div>
    </section>

    <section class="tarjeta">
      <div class="tarjeta-cabecera"><h2><span class="paso">2</span>Aceptación y firma</h2></div>

      <div class="declaracion" id="declaracion">${declaracionHTML(b.nombre, b.tipo)}</div>

      <span class="etiqueta">Firma del colaborador</span>
      <div class="caja-firma" id="cajaFirma">
        <canvas id="lienzoFirma"></canvas>
        <div class="firma-pie">
          <span>Firme con el dedo o el mouse dentro del recuadro</span>
          <button type="button" class="btn btn-secundario btn-pequeno" id="btnLimpiarFirma">Borrar</button>
        </div>
      </div>

      <div class="aviso-negacion">
        <label class="casilla" style="border:0;padding:0;background:none">
          <input type="checkbox" id="seNego" name="seNego" ${b.seNegoAFirmar ? 'checked' : ''}>
          <strong>Se negó a firmar</strong>
        </label>
        <div class="campo ${b.seNegoAFirmar ? '' : 'oculto'}" id="bloqueTestigo" style="margin:10px 0 0">
          <label for="testigo">Testigo de la negativa</label>
          <input type="text" id="testigo" name="testigo" value="${esc(b.testigo || '')}" placeholder="Nombre del testigo">
        </div>
      </div>

      <div class="acciones" style="margin-top:16px">
        <button type="submit" class="btn">Guardar llamado</button>
        <button type="button" class="btn btn-secundario" id="btnLimpiarForm">Limpiar</button>
      </div>
      <p class="pista">Al acumular ${LLAMADOS_POR_AMONESTACION} llamados, la aplicación genera la amonestación automáticamente.</p>
    </section>
  </form>`;
}

export function declaracionHTML(nombre, tipo) {
  const t = TIPO_MAPA[tipo] || TIPO_MAPA.otro;
  const quien = nombre?.trim()
    ? `<span class="nombre-resaltado">${esc(nombre.trim())}</span>`
    : `<span class="nombre-resaltado">_______________________</span>`;
  return `Yo, ${quien}, he recibido un llamado de atención por ${esc(t.motivo)}. ` +
         `Además, se me suministró información sobre ${esc(t.refuerzo)}, ` +
         `por lo que acepto la falta en la que he incurrido.`;
}

/* ---------------- 3. Lista de llamados ---------------- */

export function vistaLlamados(datos, ajustes, filtros) {
  const periodos = ['todos', ...new Set(datos.llamados.map(l => periodoDe(l.fecha)))].filter(Boolean).sort().reverse();
  const cuadrillas = ['todas', ...new Set(datos.llamados.map(l => l.cuadrilla || 'Sin cuadrilla'))];
  const busq = (filtros.busqueda || '').toLowerCase();

  const lista = datos.llamados
    .filter(l => filtros.periodo === 'todos' || periodoDe(l.fecha) === filtros.periodo)
    .filter(l => filtros.cuadrilla === 'todas' || (l.cuadrilla || 'Sin cuadrilla') === filtros.cuadrilla)
    .filter(l => filtros.tipo === 'todos' || l.tipo === filtros.tipo)
    .filter(l => !busq || (l.nombre || '').toLowerCase().includes(busq))
    .sort((a, b) => (b.fecha + b.id).localeCompare(a.fecha + a.id));

  return `
  <h1>Llamados de atención</h1>

  <div class="filtros">
    <div class="campo"><label for="fBusq">Buscar</label>
      <input type="search" id="fBusq" data-filtro="busqueda" value="${esc(filtros.busqueda || '')}" placeholder="Nombre del colaborador"></div>
    <div class="campo"><label for="fPeriodo">Mes</label>
      <select id="fPeriodo" data-filtro="periodo">
        ${opciones(periodos.map(p => ({ valor: p, texto: p === 'todos' ? 'Todos los meses' : nombrePeriodo(p) })), filtros.periodo)}
      </select></div>
    <div class="campo"><label for="fCuadrilla">Cuadrilla</label>
      <select id="fCuadrilla" data-filtro="cuadrilla">
        ${opciones(cuadrillas.map(c => ({ valor: c, texto: c === 'todas' ? 'Todas' : c })), filtros.cuadrilla)}
      </select></div>
    <div class="campo"><label for="fTipo">Motivo</label>
      <select id="fTipo" data-filtro="tipo">
        ${opciones([{ valor: 'todos', texto: 'Todos' }, ...TIPOS.map(t => ({ valor: t.id, texto: t.nombre }))], filtros.tipo)}
      </select></div>
  </div>

  <p class="pista" style="margin-bottom:10px">${plural(lista.length, 'llamado', 'llamados')}</p>

  ${lista.length ? `<div class="lista">${lista.map(l => tarjetaLlamado(l, datos)).join('')}</div>`
    : `<div class="vacio"><strong>Sin resultados</strong>No hay llamados que coincidan con el filtro.</div>`}
  `;
}

function tarjetaLlamado(l, datos) {
  const t = TIPO_MAPA[l.tipo] || TIPO_MAPA.otro;
  const enAmonestacion = datos.amonestaciones.some(a => (a.llamadoIds || []).includes(l.id));
  return `
  <article class="elemento" data-id="${l.id}">
    <div class="elemento-cabecera">
      <div>
        <p class="elemento-titulo">${esc(l.nombre)}</p>
        <p class="elemento-sub">${esc(l.cuadrilla || 'Sin cuadrilla')} · ${fmtFecha(l.fecha)}</p>
      </div>
      <span class="tag" style="background:${t.color}33;border-color:${t.color}">${esc(t.corto)}</span>
    </div>
    <p class="elemento-cuerpo">${esc(resumenFalta(l))}</p>
    <div class="etiquetas">
      ${l.seNegoAFirmar ? '<span class="tag tag-rojo">Se negó a firmar</span>' : (l.firma ? '<span class="tag tag-verde">Firmado</span>' : '<span class="tag tag-gris">Sin firma</span>')}
      ${enAmonestacion ? '<span class="tag tag-ambar">Incluido en amonestación</span>' : '<span class="tag tag-gris">Acumulando</span>'}
      ${l.lugar ? `<span class="tag tag-gris">${esc(l.lugar)}</span>` : ''}
    </div>
    <div class="elemento-pie">
      <button class="btn btn-secundario btn-pequeno" data-accion="ver-llamado" data-id="${l.id}">Ver</button>
      <button class="btn btn-secundario btn-pequeno" data-accion="pdf-llamado" data-id="${l.id}">PDF</button>
      <button class="btn btn-peligro-suave btn-pequeno" data-accion="borrar-llamado" data-id="${l.id}">Eliminar</button>
    </div>
  </article>`;
}

/* ---------------- 4. Amonestaciones ---------------- */

export function vistaAmonestaciones(datos, ajustes, filtros) {
  const periodos = ['todos', ...new Set(datos.amonestaciones.map(a => a.periodo))].filter(Boolean).sort().reverse();
  const lista = datos.amonestaciones
    .filter(a => filtros.periodo === 'todos' || a.periodo === filtros.periodo)
    .filter(a => filtros.estado === 'todas' || estadoAmonestacion(a) === filtros.estado ||
                 (filtros.estado === 'pendiente' && estadoAmonestacion(a) === ESTADO.VENCIDA))
    .sort((a, b) => {
      const pa = a.entregada ? 1 : 0, pb = b.entregada ? 1 : 0;
      if (pa !== pb) return pa - pb;
      return (b.fecha + b.id).localeCompare(a.fecha + a.id);
    });

  const pend = datos.amonestaciones.filter(a => !a.entregada).length;

  return `
  <h1>Amonestaciones</h1>
  ${bannerVencimiento(datos, ajustes)}

  <div class="filtros">
    <div class="campo"><label for="fEstado">Estado</label>
      <select id="fEstado" data-filtro="estado">
        ${opciones([
          { valor: 'todas', texto: `Todas (${datos.amonestaciones.length})` },
          { valor: 'pendiente', texto: `Pendientes de entregar (${pend})` },
          { valor: 'vencida', texto: 'Vencidas' },
          { valor: 'entregada', texto: 'Entregadas' }
        ], filtros.estado)}
      </select></div>
    <div class="campo"><label for="fPeriodo">Mes</label>
      <select id="fPeriodo" data-filtro="periodo">
        ${opciones(periodos.map(p => ({ valor: p, texto: p === 'todos' ? 'Todos los meses' : nombrePeriodo(p) })), filtros.periodo)}
      </select></div>
  </div>

  ${lista.length ? `<div class="lista">${lista.map(a => tarjetaAmonestacion(a, datos)).join('')}</div>`
    : `<div class="vacio"><strong>Sin amonestaciones</strong>Se generan solas cuando un colaborador acumula ${LLAMADOS_POR_AMONESTACION} llamados de atención.</div>`}
  `;
}

function tarjetaAmonestacion(a, datos) {
  const est = estadoAmonestacion(a);
  const llamados = (a.llamadoIds || []).map(id => datos.llamados.find(l => l.id === id)).filter(Boolean);
  const clase = est === ESTADO.ENTREGADA ? 'entregada' : (est === ESTADO.VENCIDA ? 'pendiente vencida' : 'pendiente');
  const etiqueta = est === ESTADO.ENTREGADA
    ? `<span class="tag tag-verde">Entregada ${fmtFecha(a.fechaEntrega)}</span>`
    : est === ESTADO.VENCIDA
      ? `<span class="tag tag-rojo">VENCIDA · ${nombrePeriodo(a.periodo)}</span>`
      : `<span class="tag tag-rojo">PENDIENTE DE ENTREGAR</span>`;

  return `
  <article class="elemento ${clase}" data-id="${a.id}">
    <div class="elemento-cabecera">
      <div>
        <p class="elemento-titulo">${esc(a.nombre)}</p>
        <p class="elemento-sub">${esc(a.cuadrilla || 'Sin cuadrilla')} · Debe entregarse en ${nombrePeriodo(a.periodo)}</p>
      </div>
      ${etiqueta}
    </div>
    <div class="elemento-cuerpo">
      <strong>Por acumular ${llamados.length} llamados:</strong>
      <ul style="margin:6px 0 0 18px;padding:0">
        ${llamados.map(l => `<li>${fmtFecha(l.fecha)} — ${esc(TIPO_MAPA[l.tipo]?.corto || 'Falta')}: ${esc(resumenFalta(l))}</li>`).join('')}
      </ul>
    </div>
    <div class="elemento-pie">
      ${a.entregada
        ? `<button class="btn btn-secundario btn-pequeno" data-accion="desmarcar-entrega" data-id="${a.id}">Marcar como NO entregada</button>`
        : `<button class="btn btn-pequeno" data-accion="entregar" data-id="${a.id}">Marcar como entregada</button>`}
      <button class="btn btn-secundario btn-pequeno" data-accion="pdf-amonestacion" data-id="${a.id}">PDF</button>
      <button class="btn btn-peligro-suave btn-pequeno" data-accion="borrar-amonestacion" data-id="${a.id}">Eliminar</button>
    </div>
  </article>`;
}

/* ---------------- 5. Trabajadores ---------------- */

export function vistaTrabajadores(datos, ajustes, filtros) {
  const busq = (filtros.busqueda || '').toLowerCase();
  const filas = datos.trabajadores
    .map(t => {
      const llam = datos.llamados.filter(l => l.trabajadorId === t.id);
      const amon = datos.amonestaciones.filter(a => a.trabajadorId === t.id);
      const cubiertos = new Set(amon.flatMap(a => a.llamadoIds || []));
      return {
        ...t,
        llamados: llam.length,
        amonestaciones: amon.length,
        pendientesAmon: amon.filter(a => !a.entregada).length,
        acumulando: llam.filter(l => !cubiertos.has(l.id)).length
      };
    })
    .filter(t => !busq || t.nombre.toLowerCase().includes(busq) || (t.cuadrilla || '').toLowerCase().includes(busq))
    .sort((a, b) => b.amonestaciones - a.amonestaciones || b.llamados - a.llamados || a.nombre.localeCompare(b.nombre));

  return `
  <h1>Trabajadores</h1>

  <div class="filtros">
    <div class="campo"><label for="fBusq">Buscar</label>
      <input type="search" id="fBusq" data-filtro="busqueda" value="${esc(filtros.busqueda || '')}" placeholder="Nombre o cuadrilla"></div>
  </div>

  ${filas.length ? `<div class="lista">${filas.map(t => `
    <article class="elemento ${t.pendientesAmon ? 'pendiente' : ''}">
      <div class="elemento-cabecera">
        <div>
          <p class="elemento-titulo">${esc(t.nombre)}</p>
          <p class="elemento-sub">${esc(t.cuadrilla || 'Sin cuadrilla')}</p>
        </div>
        ${t.pendientesAmon ? `<span class="tag tag-rojo">${plural(t.pendientesAmon, 'pendiente', 'pendientes')}</span>` : ''}
      </div>
      <div class="etiquetas">
        <span class="tag tag-gris">${plural(t.llamados, 'llamado', 'llamados')}</span>
        <span class="tag ${t.amonestaciones ? 'tag-rojo' : 'tag-gris'}">${plural(t.amonestaciones, 'amonestación', 'amonestaciones')}</span>
        <span class="tag">${t.acumulando} sin acumular</span>
      </div>
      <div class="elemento-pie">
        <button class="btn btn-secundario btn-pequeno" data-accion="editar-trabajador" data-id="${t.id}">Editar</button>
        <button class="btn btn-secundario btn-pequeno" data-accion="historial" data-id="${t.id}">Historial</button>
      </div>
    </article>`).join('')}</div>`
    : `<div class="vacio"><strong>Sin trabajadores</strong>Se agregan automáticamente al registrar el primer llamado de atención.</div>`}

  ${tarjeta('Cuadrillas', `
    <div class="etiquetas" style="margin:0 0 12px">
      ${[...new Set(datos.trabajadores.map(t => t.cuadrilla).filter(Boolean))].sort()
        .map(c => `<span class="tag">${esc(c)}</span>`).join('') || '<span class="pista">Aún no hay cuadrillas.</span>'}
    </div>
    <p class="pista">Las cuadrillas se crean solas al escribirlas en un llamado de atención.</p>`)}
  `;
}

/* ---------------- 6. Ajustes ---------------- */

export function vistaAjustes(datos, ajustes, estadoNube) {
  const cfg = ajustes.firebase ? JSON.stringify(ajustes.firebase, null, 2) : '';
  return `
  <h1>Ajustes</h1>

  ${tarjeta('Sincronización entre dispositivos', `
    <p class="pista" style="margin-bottom:12px">Estado actual: <strong>${esc(estadoNube.mensaje)}</strong></p>
    <div class="campo">
      <label for="cfgFirebase">Configuración de Firebase</label>
      <textarea id="cfgFirebase" style="min-height:150px;font-family:ui-monospace,Consolas,monospace;font-size:.82rem"
        placeholder='{ "apiKey": "…", "authDomain": "…", "projectId": "…", "storageBucket": "…", "messagingSenderId": "…", "appId": "…" }'>${esc(cfg)}</textarea>
      <p class="pista">Pegue aquí el bloque <code>firebaseConfig</code> de su proyecto. Debe pegarse igual en la computadora y en el celular para que compartan los datos. Vea el archivo <strong>GUIA.md</strong>.</p>
    </div>
    <div class="acciones">
      <button class="btn" data-accion="guardar-firebase">Guardar y conectar</button>
      <button class="btn btn-secundario" data-accion="copiar-firebase">Copiar configuración</button>
      ${ajustes.firebase ? `<button class="btn btn-peligro-suave" data-accion="quitar-firebase">Desconectar</button>` : ''}
    </div>`)}

  ${tarjeta('Avisos de fin de mes', `
    <div class="campo">
      <label for="cfgDias">Avisarme cuando falten estos días para que termine el mes</label>
      <input type="number" id="cfgDias" min="1" max="20" value="${ajustes.diasAvisoFinDeMes ?? 5}">
    </div>
    <label class="casilla" style="margin-bottom:12px">
      <input type="checkbox" id="cfgNotif" ${ajustes.notificaciones ? 'checked' : ''}>
      Mostrar notificaciones del sistema
    </label>
    <p class="pista">La notificación aparece cuando abre la aplicación y todavía hay amonestaciones sin entregar en el mes.</p>
    <div class="acciones"><button class="btn" data-accion="guardar-avisos">Guardar</button></div>`)}

  ${tarjeta('Datos de la empresa', `
    <div class="campo">
      <label for="cfgEmpresa">Nombre que aparece en los PDF</label>
      <input type="text" id="cfgEmpresa" value="${esc(ajustes.empresa || '')}" placeholder="Ej. Adelante Desarrollos">
    </div>
    <div class="campo">
      <label for="cfgSupervisor">Nombre que reporta por defecto</label>
      <input type="text" id="cfgSupervisor" value="${esc(ajustes.supervisorPredeterminado || '')}" placeholder="Su nombre">
    </div>
    <div class="acciones"><button class="btn" data-accion="guardar-empresa">Guardar</button></div>`)}

  ${tarjeta('Copia de seguridad', `
    <p class="pista" style="margin-bottom:12px">
      ${datos.llamados.length} llamados · ${datos.amonestaciones.length} amonestaciones · ${datos.trabajadores.length} trabajadores
    </p>
    <div class="acciones">
      <button class="btn btn-secundario" data-accion="exportar">Exportar respaldo</button>
      <button class="btn btn-secundario" data-accion="importar">Importar respaldo</button>
      <input type="file" id="archivoImportar" accept="application/json" class="oculto">
    </div>`)}

  ${tarjeta('Instalación', `
    <p class="pista">Para tener la aplicación como un ícono en el celular o en la computadora:</p>
    <ul style="margin:8px 0 12px 18px;padding:0;font-size:.9rem">
      <li><strong>Android / Chrome:</strong> menú ⋮ → «Instalar aplicación» o «Agregar a pantalla de inicio».</li>
      <li><strong>iPhone / Safari:</strong> botón Compartir → «Agregar a pantalla de inicio».</li>
      <li><strong>Windows:</strong> ícono de instalar en la barra de direcciones de Chrome o Edge.</li>
    </ul>
    <div class="acciones"><button class="btn" data-accion="instalar">Instalar ahora</button></div>`)}

  <p class="pista" style="text-align:center;margin:20px 0">Versión 1.0.0</p>
  `;
}

/* ---------------- Modales ---------------- */

export function modalDetalleLlamado(l) {
  const t = TIPO_MAPA[l.tipo] || TIPO_MAPA.otro;
  return modal('Llamado de atención', `
    <dl style="margin:0">
      ${det('Colaborador', esc(l.nombre))}
      ${det('Cuadrilla', esc(l.cuadrilla || '—'))}
      ${det('Fecha', fmtFecha(l.fecha))}
      ${det('Motivo', esc(t.nombre))}
      ${det('Detalle', esc(resumenFalta(l)))}
      ${l.descripcion ? det('Descripción', esc(l.descripcion)) : ''}
      ${l.lugar ? det('Lugar', esc(l.lugar)) : ''}
      ${l.supervisor ? det('Reporta', esc(l.supervisor)) : ''}
    </dl>
    <div class="declaracion" style="margin-top:14px">${esc(textoDeclaracion(l.nombre, l.tipo))}</div>
    ${l.seNegoAFirmar
      ? `<div class="aviso-negacion"><strong>Se negó a firmar.</strong>${l.testigo ? ` Testigo: ${esc(l.testigo)}` : ''}</div>`
      : (l.firma ? `<img class="imagen-firma" src="${l.firma}" alt="Firma del colaborador">` : '<p class="pista">Sin firma registrada.</p>')}
    <div class="acciones" style="margin-top:14px">
      <button class="btn" data-accion="pdf-llamado" data-id="${l.id}">Descargar PDF</button>
    </div>`);
}

export function modalEntrega(a) {
  return modal('Entregar amonestación', `
    <p><strong>${esc(a.nombre)}</strong> · ${esc(a.cuadrilla || 'Sin cuadrilla')}</p>
    <p class="pista">Corresponde a ${nombrePeriodo(a.periodo)}.</p>
    <div class="campo">
      <label for="entFecha">Fecha de entrega</label>
      <input type="date" id="entFecha" value="${hoyISO()}" max="${hoyISO()}">
    </div>
    <div class="campo">
      <label for="entPor">Entregada por</label>
      <input type="text" id="entPor" placeholder="Nombre de quien entrega">
    </div>
    <div class="campo">
      <label for="entObs">Observaciones</label>
      <textarea id="entObs" placeholder="Opcional"></textarea>
    </div>
    <span class="etiqueta">Firma de recibido</span>
    <div class="caja-firma" id="cajaFirma">
      <canvas id="lienzoFirma"></canvas>
      <div class="firma-pie">
        <span>Firme dentro del recuadro</span>
        <button type="button" class="btn btn-secundario btn-pequeno" id="btnLimpiarFirma">Borrar</button>
      </div>
    </div>
    <div class="aviso-negacion">
      <label class="casilla" style="border:0;padding:0;background:none">
        <input type="checkbox" id="entNego"> <strong>Se negó a firmar</strong>
      </label>
    </div>
    <div class="acciones" style="margin-top:16px">
      <button class="btn" data-accion="confirmar-entrega" data-id="${a.id}">Confirmar entrega</button>
      <button class="btn btn-secundario" data-accion="cerrar-modal">Cancelar</button>
    </div>`);
}

export function modalHistorial(t, datos) {
  const llam = datos.llamados.filter(l => l.trabajadorId === t.id)
    .sort((a, b) => b.fecha.localeCompare(a.fecha));
  const amon = datos.amonestaciones.filter(a => a.trabajadorId === t.id);
  return modal(esc(t.nombre), `
    <p class="pista">${esc(t.cuadrilla || 'Sin cuadrilla')} · ${plural(llam.length, 'llamado', 'llamados')} · ${plural(amon.length, 'amonestación', 'amonestaciones')}</p>
    <h3 style="margin-top:14px">Llamados de atención</h3>
    ${llam.length ? `<div class="lista">${llam.map(l => `
      <div class="elemento" style="padding:10px">
        <div class="elemento-cabecera">
          <div><p class="elemento-titulo" style="font-size:.92rem">${fmtFecha(l.fecha)} — ${esc(TIPO_MAPA[l.tipo]?.corto || '')}</p>
          <p class="elemento-sub">${esc(resumenFalta(l))}</p></div>
        </div>
      </div>`).join('')}</div>` : '<p class="pista">Ninguno.</p>'}
    <h3 style="margin-top:16px">Amonestaciones</h3>
    ${amon.length ? `<div class="lista">${amon.map(a => `
      <div class="elemento ${a.entregada ? 'entregada' : 'pendiente'}" style="padding:10px">
        <p class="elemento-titulo" style="font-size:.92rem">${nombrePeriodo(a.periodo)}</p>
        <p class="elemento-sub">${a.entregada ? 'Entregada el ' + fmtFecha(a.fechaEntrega) : 'Pendiente de entregar'}</p>
      </div>`).join('')}</div>` : '<p class="pista">Ninguna.</p>'}`);
}

export function modalEditarTrabajador(t) {
  return modal('Editar trabajador', `
    <div class="campo">
      <label for="edNombre">Nombre</label>
      <input type="text" id="edNombre" value="${esc(t.nombre)}">
    </div>
    <div class="campo">
      <label for="edCuadrilla">Cuadrilla</label>
      <input type="text" id="edCuadrilla" value="${esc(t.cuadrilla || '')}">
    </div>
    <p class="pista">El cambio se aplica también a sus llamados y amonestaciones.</p>
    <div class="acciones" style="margin-top:14px">
      <button class="btn" data-accion="guardar-trabajador" data-id="${t.id}">Guardar</button>
      <button class="btn btn-secundario" data-accion="cerrar-modal">Cancelar</button>
    </div>`);
}

export function modalAmonestacionGenerada(nombre, a, cantidad) {
  return modal('Se generó una amonestación', `
    <div class="banner critico" style="margin:0 0 14px">
      <span class="icono">⚠️</span>
      <div>
        <strong>${esc(nombre)} acumuló ${cantidad} llamados de atención</strong>
        <p>Se creó automáticamente una amonestación que debe entregarse en <strong>${nombrePeriodo(a.periodo)}</strong>.</p>
      </div>
    </div>
    <div class="acciones">
      <button class="btn" data-accion="ir-amonestaciones">Ver amonestaciones</button>
      <button class="btn btn-secundario" data-accion="cerrar-modal">Después</button>
    </div>`);
}

export function modalConfirmar(titulo, mensaje, accion, id) {
  return modal(titulo, `
    <p>${esc(mensaje)}</p>
    <div class="acciones" style="margin-top:16px">
      <button class="btn btn-peligro" data-accion="${accion}" data-id="${id}">Sí, continuar</button>
      <button class="btn btn-secundario" data-accion="cerrar-modal">Cancelar</button>
    </div>`);
}

function modal(titulo, cuerpo) {
  return `<div class="modal">
    <div class="modal-cabecera">
      <h2>${titulo}</h2>
      <button class="modal-cerrar" data-accion="cerrar-modal" aria-label="Cerrar">✕</button>
    </div>
    <div class="modal-cuerpo">${cuerpo}</div>
  </div>`;
}

function det(k, v) { return `<div class="detalle-fila"><dt>${k}</dt><dd>${v}</dd></div>`; }
