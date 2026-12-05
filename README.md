# Agenda Nupcial 💍

Aplicativo en **TypeScript** (Node.js) para centralizar la agenda de una maquilladora profesional de bodas.

**Incluye:** calendario por día/semana/mes · duración y tiempos de traslado por servicio · catálogo de servicios, paquetes y extras · botón de WhatsApp · códigos QR · reservas en línea y agenda interna · base de datos PostgreSQL · español y pesos colombianos (COP).

## Cómo ejecutarlo

Necesitas [Node.js 20 o superior](https://nodejs.org).

```bash
npm install
npm run dev        # desarrollo: abre http://localhost:5173
```

Para usarlo como en producción (un solo servidor):

```bash
npm run build
ADMIN_PASSWORD="tu-clave-segura" npm start   # http://localhost:3001
```

- **Sitio público:** `/` (catálogo) y `/reservar`.
- **Panel privado:** `/admin` (contraseña por defecto `admin123`; cámbiala con `ADMIN_PASSWORD`).
- La primera vez se carga un catálogo de ejemplo que puedes editar o borrar desde el panel.

## Lo que puedes cambiar sin programar (Panel → Ajustes)
Número de WhatsApp (hoy es el genérico `573000000000`), nombre del negocio, dirección pública para los QR, anticipo sugerido, intervalo y margen entre citas, tiempos de traslado (domicilio / lugar de la boda), horario laboral y los mensajes de WhatsApp.

## Cómo funciona el agendamiento
- Cada servicio tiene **duración**; un paquete suma la de sus servicios; los extras pueden añadir minutos.
- Si la cita es a domicilio o en el lugar de la boda se reserva además el **traslado** (antes y después) y un **margen** entre citas.
- Las clientas solo ven horarios libres (dentro del horario laboral y con aviso mínimo); sus reservas quedan **pendientes** hasta que las confirmes.
- Desde el panel puedes agendar a cualquier hora (p. ej. bodas de madrugada) y arrastrar citas para moverlas. Se avisa si hay cruces.

## Estructura
```
server/  API (Fastify + SQLite). schema.sql = esquema de la base de datos
web/     Interfaz (React + Vite + FullCalendar)
```
Pruebas: `npm test` · Tipos: `npm run typecheck`.

## Base de datos
PostgreSQL. En tu computador usa **PGlite** (Postgres embebido, se guarda en `server/data/pglite`, sin instalar nada). En producción usa la variable `DATABASE_URL` (Neon u otro Postgres). El esquema está en `server/src/schema.ts` y se crea solo al arrancar.

## Publicar en Vercel
1. Importa el repositorio en Vercel (ya incluye `vercel.json`).
2. Conecta una base **Neon** desde *Storage* en el proyecto (crea `DATABASE_URL`).
3. Añade la variable `ADMIN_PASSWORD` (tu contraseña del panel).
4. Redespliega. `api/index.js` es la API ya empaquetada: se regenera con `npm run build`; si cambias algo en `server/`, haz el build y súbelo.
