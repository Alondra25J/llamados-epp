/* Catálogos y constantes de la aplicación */

export const APP = {
  nombre: 'Control de Llamados de Atención',
  version: '1.0.0',
  claveLocal: 'llamados.datos.v1',
  claveAjustes: 'llamados.ajustes.v1',
  espacio: 'principal'            // carpeta raíz de los datos en la nube
};

/* Equipo de protección personal */
export const EPP = [
  { id: 'respirador',   nombre: 'Respirador / mascarilla' },
  { id: 'lentes',       nombre: 'Lentes de seguridad' },
  { id: 'guantes',      nombre: 'Guantes' },
  { id: 'casco',        nombre: 'Casco' },
  { id: 'barbiquejo',   nombre: 'Barbiquejo' },
  { id: 'zapatos',      nombre: 'Zapatos de seguridad' },
  { id: 'chaleco',      nombre: 'Chaleco reflectivo' },
  { id: 'auditiva',     nombre: 'Protección auditiva' },
  { id: 'arnes',        nombre: 'Arnés / línea de vida' },
  { id: 'careta',       nombre: 'Careta facial' },
  { id: 'mangas',       nombre: 'Camisa manga larga' },
  { id: 'otro',         nombre: 'Otro EPP' }
];

export const EPP_MAPA = Object.fromEntries(EPP.map(e => [e.id, e.nombre]));

/* Tipos de llamado de atención */
export const TIPOS = [
  {
    id: 'epp',
    nombre: 'No uso de EPP',
    corto: 'EPP',
    color: '#add010',
    motivo: 'no usar el EPP completo',
    refuerzo: 'la importancia de usarlo'
  },
  {
    id: 'accion_insegura',
    nombre: 'Acción insegura',
    corto: 'Acción insegura',
    color: '#f59e0b',
    motivo: 'incurrir en una acción insegura',
    refuerzo: 'la importancia de trabajar de forma segura'
  },
  {
    id: 'fumado',
    nombre: 'Fumado en área no permitida',
    corto: 'Fumado',
    color: '#6366f1',
    motivo: 'fumar en un área no permitida',
    refuerzo: 'la importancia de respetar las áreas designadas'
  },
  {
    id: 'falta_respeto',
    nombre: 'Falta de respeto',
    corto: 'Falta de respeto',
    color: '#d92d20',
    motivo: 'incurrir en una falta de respeto',
    refuerzo: 'la importancia del respeto y la buena convivencia laboral'
  },
  {
    id: 'otro',
    nombre: 'Otra falta',
    corto: 'Otra',
    color: '#6b7280',
    motivo: 'incumplir las normas de la empresa',
    refuerzo: 'la importancia de cumplir con las normas establecidas'
  }
];

export const TIPO_MAPA = Object.fromEntries(TIPOS.map(t => [t.id, t]));

/* Cuántos llamados de atención generan una amonestación */
export const LLAMADOS_POR_AMONESTACION = 2;

/* Ajustes por defecto */
export const AJUSTES_INICIALES = {
  empresa: '',
  diasAvisoFinDeMes: 5,
  notificaciones: false,
  firebase: null
};
