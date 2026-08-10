/* ============================================================
   Capa de datos.
   Dos modos, misma interfaz:
     - "local": todo se guarda en este dispositivo (localStorage).
     - "nube" : Firebase Firestore, con sincronización en vivo
                entre dispositivos y trabajo sin conexión.
   ============================================================ */

import { APP, AJUSTES_INICIALES } from './config.js';

export const COLECCIONES = ['trabajadores', 'cuadrillas', 'llamados', 'amonestaciones'];

const vacio = () => ({ trabajadores: [], cuadrillas: [], llamados: [], amonestaciones: [] });

/* ---------------- Ajustes locales del dispositivo ---------------- */

export function leerAjustes() {
  try {
    const crudo = localStorage.getItem(APP.claveAjustes);
    return { ...AJUSTES_INICIALES, ...(crudo ? JSON.parse(crudo) : {}) };
  } catch {
    return { ...AJUSTES_INICIALES };
  }
}

export function guardarAjustes(ajustes) {
  localStorage.setItem(APP.claveAjustes, JSON.stringify(ajustes));
}

/* ---------------- Almacén ---------------- */

class Almacen {
  constructor() {
    this.modo = 'local';
    this.estado = 'local';          // local | conectando | conectado | sin-linea | error
    this.mensajeEstado = 'Solo en este equipo';
    this.datos = vacio();
    this.oyentes = new Set();
    this.fb = null;                  // referencias de firebase cuando aplica
    this.desuscriptores = [];
  }

  alCambiar(fn) { this.oyentes.add(fn); return () => this.oyentes.delete(fn); }

  _emitir() { for (const fn of this.oyentes) { try { fn(this.datos); } catch (e) { console.error(e); } } }

  _emitirEstado() {
    document.dispatchEvent(new CustomEvent('estado-nube', {
      detail: { estado: this.estado, mensaje: this.mensajeEstado, modo: this.modo }
    }));
  }

  /* ---------- Arranque ---------- */
  async iniciar() {
    const ajustes = leerAjustes();
    this._cargarLocal();
    this._emitir();

    if (ajustes.firebase && ajustes.firebase.projectId) {
      try {
        await this._iniciarNube(ajustes.firebase);
        return;
      } catch (err) {
        console.error('No se pudo conectar con Firebase:', err);
        this.estado = 'error';
        this.mensajeEstado = 'Error de conexión: ' + (err?.message || err);
        this._emitirEstado();
      }
    } else {
      this.estado = 'local';
      this.mensajeEstado = 'Solo en este equipo';
      this._emitirEstado();
    }
  }

  /* ---------- Modo local ---------- */
  _cargarLocal() {
    try {
      const crudo = localStorage.getItem(APP.claveLocal);
      this.datos = crudo ? { ...vacio(), ...JSON.parse(crudo) } : vacio();
    } catch {
      this.datos = vacio();
    }
  }

  _guardarLocal() {
    localStorage.setItem(APP.claveLocal, JSON.stringify(this.datos));
  }

  /* ---------- Modo nube ---------- */
  async _iniciarNube(config) {
    const localPrevio = JSON.parse(JSON.stringify(this.datos));
    this.estado = 'conectando';
    this.mensajeEstado = 'Conectando…';
    this._emitirEstado();

    const V = 'https://www.gstatic.com/firebasejs/10.12.2';
    const [{ initializeApp }, fs, auth] = await Promise.all([
      import(`${V}/firebase-app.js`),
      import(`${V}/firebase-firestore.js`),
      import(`${V}/firebase-auth.js`)
    ]);

    const app = initializeApp(config);

    // Caché local persistente: la app funciona sin internet y sube los
    // cambios automáticamente cuando vuelve la señal.
    let db;
    try {
      db = fs.initializeFirestore(app, {
        localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() })
      });
    } catch {
      db = fs.getFirestore(app);
    }

    // Sesión anónima (permite reglas de seguridad que exijan autenticación)
    try {
      const a = auth.getAuth(app);
      await auth.signInAnonymously(a);
    } catch (e) {
      console.warn('Sin autenticación anónima (revise que esté habilitada en Firebase):', e?.code || e);
    }

    this.fb = { app, db, fs, ruta: (col) => fs.collection(db, 'espacios', APP.espacio, col) };
    this.modo = 'nube';

    // Suscripción en vivo a cada colección
    await new Promise((resolve) => {
      const listas = new Set();
      for (const col of COLECCIONES) {
        const un = fs.onSnapshot(this.fb.ruta(col),
          (snap) => {
            this.datos[col] = snap.docs.map(d => ({ ...d.data(), id: d.id }));
            this.estado = snap.metadata.fromCache && !navigator.onLine ? 'sin-linea' : 'conectado';
            this.mensajeEstado = this.estado === 'conectado' ? 'Sincronizado' : 'Sin conexión (se guardará)';
            this._guardarRespaldo();
            this._emitirEstado();
            this._emitir();
            listas.add(col);
            if (listas.size === COLECCIONES.length) resolve();
          },
          (err) => {
            console.error(`Error escuchando ${col}:`, err);
            this.estado = 'error';
            this.mensajeEstado = 'Error: ' + (err?.code || err?.message || 'desconocido');
            this._emitirEstado();
            resolve();
          });
        this.desuscriptores.push(un);
      }
      // Si en 8 s no llegó nada, seguimos igual (modo sin conexión)
      setTimeout(resolve, 8000);
    });

    // Primera conexión: si la nube está vacía y este equipo tenía datos, se suben
    const nubeVacia = COLECCIONES.every(c => this.datos[c].length === 0);
    const habiaLocal = COLECCIONES.some(c => localPrevio[c]?.length);
    if (nubeVacia && habiaLocal) {
      try {
        for (const col of COLECCIONES) await this.guardarVarios(col, localPrevio[col] || []);
        console.info('Datos locales migrados a la nube.');
      } catch (e) { console.error('No se pudieron migrar los datos locales:', e); }
    }

    window.addEventListener('online', () => {
      this.estado = 'conectado'; this.mensajeEstado = 'Sincronizado'; this._emitirEstado();
    });
    window.addEventListener('offline', () => {
      this.estado = 'sin-linea'; this.mensajeEstado = 'Sin conexión (se guardará)'; this._emitirEstado();
    });
  }

  /** Copia de respaldo local de lo que está en la nube (solo para exportar) */
  _guardarRespaldo() {
    try { localStorage.setItem(APP.claveLocal + '.espejo', JSON.stringify(this.datos)); } catch { /* cuota */ }
  }

  /* ---------- Escrituras ---------- */

  async guardar(col, obj) {
    if (!obj.id) throw new Error('El registro necesita un id');
    const limpio = limpiarIndefinidos(obj);

    if (this.modo === 'nube') {
      const { fs, db } = this.fb;
      await fs.setDoc(fs.doc(db, 'espacios', APP.espacio, col, obj.id), limpio, { merge: true });
      return limpio;                        // onSnapshot refresca la vista
    }

    const lista = this.datos[col];
    const i = lista.findIndex(x => x.id === obj.id);
    if (i >= 0) lista[i] = { ...lista[i], ...limpio };
    else lista.push(limpio);
    this._guardarLocal();
    this._emitir();
    return limpio;
  }

  async borrar(col, id) {
    if (this.modo === 'nube') {
      const { fs, db } = this.fb;
      await fs.deleteDoc(fs.doc(db, 'espacios', APP.espacio, col, id));
      return;
    }
    this.datos[col] = this.datos[col].filter(x => x.id !== id);
    this._guardarLocal();
    this._emitir();
  }

  /** Escribe varios registros de una vez (usado al importar y al generar amonestaciones) */
  async guardarVarios(col, objs) {
    if (!objs.length) return;
    if (this.modo === 'nube') {
      const { fs, db } = this.fb;
      const lote = fs.writeBatch(db);
      objs.forEach(o => lote.set(fs.doc(db, 'espacios', APP.espacio, col, o.id), limpiarIndefinidos(o), { merge: true }));
      await lote.commit();
      return;
    }
    for (const o of objs) {
      const i = this.datos[col].findIndex(x => x.id === o.id);
      if (i >= 0) this.datos[col][i] = { ...this.datos[col][i], ...limpiarIndefinidos(o) };
      else this.datos[col].push(limpiarIndefinidos(o));
    }
    this._guardarLocal();
    this._emitir();
  }

  /* ---------- Exportar / importar ---------- */

  exportar() {
    return {
      aplicacion: APP.nombre,
      version: APP.version,
      exportado: new Date().toISOString(),
      datos: this.datos
    };
  }

  async importar(paquete, { reemplazar = false } = {}) {
    const entrantes = paquete?.datos || paquete;
    if (!entrantes || typeof entrantes !== 'object') throw new Error('Archivo no válido');

    for (const col of COLECCIONES) {
      const lista = Array.isArray(entrantes[col]) ? entrantes[col] : [];
      if (reemplazar) {
        const actuales = [...this.datos[col]];
        for (const x of actuales) await this.borrar(col, x.id);
      }
      await this.guardarVarios(col, lista.filter(x => x && x.id));
    }
  }
}

function limpiarIndefinidos(obj) {
  const salida = {};
  for (const [k, v] of Object.entries(obj)) if (v !== undefined) salida[k] = v;
  return salida;
}

export const almacen = new Almacen();
