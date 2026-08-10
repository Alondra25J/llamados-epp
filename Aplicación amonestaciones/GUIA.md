# Guía de la aplicación de Llamados de Atención

Aplicación para registrar llamados de atención por no usar EPP, acciones inseguras,
fumado y faltas de respeto, con generación automática de amonestaciones.

Funciona en la computadora y en el celular, se instala como una app (no hace falta
abrir el navegador cada vez) y los datos se sincronizan entre los dispositivos.

---

## Paso 1 — Publicar la aplicación en internet

La aplicación son archivos sueltos en esta carpeta. Para poder instalarla en el
celular tiene que estar en una dirección `https`. Es gratis y toma un minuto.

> ⚠️ **No sirve abrir `index.html` con doble clic.** Los navegadores bloquean parte
> del código cuando se abre un archivo directamente del disco. Use uno de estos dos métodos.
>
> Para probarla **solo en esta computadora**, sin publicar nada, haga doble clic en
> **`Probar en esta computadora.cmd`**: abre la aplicación en el navegador y se cierra
> cuando cierre esa ventana negra. (Así no se puede instalar en el celular.)

### Opción A — Netlify Drop (la más rápida, recomendada)

1. Abra **https://app.netlify.com/drop**
2. Cree una cuenta gratuita (con su correo o con Google).
3. Arrastre **toda la carpeta** `Aplicación amonestaciones` a la zona punteada de la página.
4. En unos segundos le da una dirección como `https://algo-al-azar.netlify.app`.
5. Opcional: en *Site configuration → Change site name* póngale un nombre más fácil,
   por ejemplo `llamados-adelante` → quedaría `https://llamados-adelante.netlify.app`.
6. Guarde esa dirección. Es la que va a abrir en la computadora y en el celular.

Cuando cambie algo de la aplicación, vuelva a arrastrar la carpeta al mismo sitio
(*Deploys → Drag and drop*).

### Opción B — GitHub Pages

1. Cree una cuenta en https://github.com
2. Cree un repositorio nuevo, por ejemplo `llamados-epp`, marcado como **Public**.
3. Suba todos los archivos de esta carpeta (*Add file → Upload files*).
4. Vaya a *Settings → Pages → Source: Deploy from a branch → Branch: main / (root)* → **Save**.
5. A los 2 minutos queda publicada en `https://SUUSUARIO.github.io/llamados-epp/`

---

## Paso 2 — Instalar la app en el celular y en la computadora

Abra la dirección que obtuvo en el paso anterior y:

| Dispositivo | Cómo instalar |
|---|---|
| **Android (Chrome)** | Menú ⋮ → *Instalar aplicación* / *Agregar a pantalla de inicio* |
| **iPhone / iPad (Safari)** | Botón Compartir ⬆️ → *Agregar a pantalla de inicio* |
| **Windows (Chrome o Edge)** | Ícono de instalar ⊕ en la barra de direcciones, o menú ⋮ → *Instalar* |

También aparece el botón verde **«Instalar app»** arriba a la derecha cuando el
navegador lo permite.

Queda con su propio ícono, se abre a pantalla completa y **funciona sin internet**:
los llamados que registre sin señal se guardan y se suben solos cuando vuelve la conexión.

---

## Paso 3 — Activar la sincronización entre dispositivos (Firebase)

Sin este paso la aplicación funciona perfectamente, pero cada dispositivo guarda
sus propios datos. Con este paso, lo que registre en el celular aparece en la
computadora y al revés.

### 3.1 Crear el proyecto

1. Entre a **https://console.firebase.google.com** con su cuenta de Google.
2. **Crear un proyecto** → nombre, por ejemplo `llamados-epp`.
3. Puede **desactivar** Google Analytics (no hace falta) → **Crear proyecto**.

### 3.2 Crear la base de datos

4. En el menú de la izquierda: **Compilación → Firestore Database → Crear base de datos**.
5. Elija **modo de producción** y una ubicación (por ejemplo `us-central`) → **Habilitar**.
6. Entre a la pestaña **Reglas**, borre lo que haya y pegue esto:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /espacios/{espacio}/{documento=**} {
      allow read, write: if request.auth != null;
    }
  }
}
```

7. **Publicar**.

### 3.3 Permitir el ingreso anónimo

8. **Compilación → Authentication → Comenzar**.
9. Pestaña **Sign-in method** → **Anónimo** → **Habilitar** → **Guardar**.

*(Esto es lo que hace que solo su aplicación pueda leer y escribir los datos.)*

### 3.4 Obtener las claves

10. Arriba a la izquierda, el engranaje ⚙️ → **Configuración del proyecto**.
11. Baje hasta **Tus apps** → ícono **`</>`** (Web) → apodo `app` → **Registrar app**.
12. Le muestra un bloque parecido a este. **Copie solo lo que está entre llaves `{ }`**:

```js
const firebaseConfig = {
  apiKey: "AIza....",
  authDomain: "llamados-epp.firebaseapp.com",
  projectId: "llamados-epp",
  storageBucket: "llamados-epp.appspot.com",
  messagingSenderId: "123456789",
  appId: "1:1234:web:abcd"
};
```

### 3.5 Pegarlo en la aplicación

13. En la app abra **Ajustes → Sincronización entre dispositivos**.
14. Pegue el bloque en el cuadro de texto → **Guardar y conectar**.
15. La aplicación se reinicia y arriba, junto al título, debe decir **«Sincronizado»**.
16. **Repita los pasos 13 a 15 en el celular** con exactamente el mismo texto
    (puede mandárselo por WhatsApp o usar el botón *Copiar configuración*).

> Los datos que ya tenía guardados en el primer dispositivo se suben automáticamente
> la primera vez que se conecta.

---

## Cómo se usa

### Registrar un llamado de atención

Pestaña **Nuevo**. Tiene dos secciones:

1. **Información general y falta** — nombre del colaborador, cuadrilla, fecha, lugar,
   quién reporta y el motivo (no uso de EPP, acción insegura, fumado, falta de
   respeto u otra). Si es por EPP se marcan las casillas del equipo que no estaba
   usando: respirador, lentes, guantes, casco, barbiquejo, zapatos de seguridad,
   chaleco, protección auditiva, arnés, careta, manga larga u otro.

2. **Aceptación y firma** — muestra el texto de aceptación con el nombre del
   trabajador ya puesto, y el espacio para que firme con el dedo (o el mouse).
   Si no quiere firmar, se marca **«Se negó a firmar»** y se anota el testigo.

El nombre se guarda una sola vez aunque lo escriba con mayúsculas, minúsculas o
tildes distintas: la aplicación reconoce que es la misma persona.

### Amonestaciones

- Cuando un colaborador junta **2 llamados de atención**, la aplicación crea sola
  la amonestación y se lo avisa en pantalla.
- Las amonestaciones **pendientes de entregar salen en rojo**.
- El botón **«Marcar como entregada»** abre la pantalla para poner la fecha, quién
  la entregó, las observaciones y la **firma de recibido** del trabajador
  (o marcar que se negó a firmar).
- Cada llamado y cada amonestación se puede descargar en **PDF** con la firma incluida.

### Aviso de fin de mes

Las amonestaciones deben entregarse dentro del mismo mes en que se acumularon los
llamados. La aplicación:

- Muestra un aviso cuando faltan pocos días para que termine el mes y todavía hay
  amonestaciones sin entregar (el número de días se cambia en **Ajustes**).
- Marca como **VENCIDA** en rojo fuerte cualquier amonestación de un mes anterior
  que siga sin entregar.
- Si activa las notificaciones en Ajustes, además le manda una notificación del
  sistema. *La notificación aparece cuando abre la aplicación*: una aplicación de
  este tipo no puede avisar con el teléfono apagado sin un servidor de por medio.

### Panel

Estadísticas por cuadrilla, trabajadores más amonestados, trabajadores con más
llamados, tipo de llamado, EPP que más se omite y tendencia de los últimos 6 meses.
Todo se puede filtrar por mes y por cuadrilla.

### Respaldos

**Ajustes → Copia de seguridad → Exportar respaldo** descarga un archivo con toda la
información. **Importar respaldo** lo vuelve a cargar (no duplica lo que ya existe).

---

## Preguntas frecuentes

**¿Y si borro un llamado de atención?**
La amonestación que lo incluía se elimina y el conteo se recalcula solo.

**¿Puedo cambiar el número de llamados que generan una amonestación?**
Sí: en `js/config.js`, la línea `export const LLAMADOS_POR_AMONESTACION = 2;`

**¿Puedo agregar más equipo de protección a la lista?**
Sí: en `js/config.js`, la lista `EPP`.

**¿Cuánto cuesta Firebase?**
Para este volumen de uso queda muy por debajo del plan gratuito.

**Corregí un nombre mal escrito, ¿se arregla en todo lado?**
Sí. En **Personal → Editar** el cambio se aplica también a sus llamados y amonestaciones.

---

## Qué hay en la carpeta

```
index.html               Pantalla principal
manifest.webmanifest     Datos para poder instalarla como app
sw.js                    Permite usarla sin internet
css/estilos.css          Colores y diseño (verde #add010, fondo blanco, letra negra)
iconos/                  Íconos de la aplicación
js/app.js                Control general y navegación
js/vistas.js             Las pantallas
js/dominio.js            Reglas: 2 llamados = 1 amonestación, vencimientos
js/store.js              Guardado local y sincronización con Firebase
js/pdf.js                Generación de los PDF
js/config.js             Listas de EPP, tipos de falta y ajustes
js/utils.js              Utilidades (fechas, textos)
Probar en esta computadora.cmd   Abre la app localmente para probarla
servidor-local.ps1               (lo usa el archivo anterior)
```
