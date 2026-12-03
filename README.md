# Amparo · Control de Cartera

Solución full-stack para recibir notificaciones de eventos de PagoNorte, reproducir el histórico y presentar el estado de cartera al equipo financiero.

## Stack tecnológico

- **Backend:** TypeScript + Node.js + Fastify + PostgreSQL (`pg`)
- **Frontend:** React + TypeScript + Vite + Material UI (MUI)
- **Pruebas:** `node:test` + `tsx`

## Estructura del proyecto

```text
amparo-cartera/
├── backend/              # API REST, webhook PagoNorte, migraciones y CLIs
├── frontend/             # Panel de cartera en React + Material UI
├── datos/                # clientes.csv y eventos.json
├── docker-compose.yml    # PostgreSQL 16 listo para desarrollo/evaluación
├── DECISIONES.md         # Decisiones de negocio, alcance y verificación
└── REVISION.md           # Revisión del PR de recordatorios por WhatsApp
```

## Cómo ejecutarlo desde cero

### Requisitos previos
- Node.js 20+ y npm
- PostgreSQL 16 (puedes levantarlo con Docker o con una instancia local)

### 1. Levantar PostgreSQL

**Opción A (Docker):**
```bash
docker compose up -d
```

**Opción B (PostgreSQL instalado localmente en Windows/Linux/macOS):**
Crea una base de datos llamada `amparo_cartera` (por ejemplo con usuario `amparo` y contraseña `amparo_password`, o ajusta `DATABASE_URL` en `backend/.env`).

### 2. Configurar y migrar el backend

```bash
cd backend
cp .env.example .env   # en Windows PowerShell: Copy-Item .env.example .env
npm install
npm run db:migrate
npm run seed
```

### 3. Iniciar el servidor backend

```bash
npm run dev
```
El servicio queda escuchando en `http://localhost:3001`.

### 4. Reproducir el histórico de eventos (`datos/eventos.json`)

En otra terminal, dentro de `backend/`:
```bash
npm run replay
```
Esto lee `datos/eventos.json` y envía cada evento secuencialmente mediante `POST /webhooks/pagonorte`, en el orden exacto del archivo.

### 5. Iniciar el frontend (Material UI)

En otra terminal:
```bash
cd frontend
npm install
npm run dev
```
Abre `http://localhost:5173`. Por defecto la pantalla consulta la fecha de corte **`2026-11-18`** (puede cambiarse desde la barra superior).

## Pruebas automatizadas

Dentro de `backend/`:
```bash
npm test
```

## Endpoints principales

- `POST /webhooks/pagonorte` — Recibe un evento JSON de PagoNorte, aplica idempotencia doble (`event.id` y objeto de negocio) y responde `200 OK`.
- `GET /api/cartera?cutoff=2026-11-18&status=EN_MORA` — Calcula el estado de cartera a la fecha de corte, el recaudo neto por periodo y los casos para revisar.
- `GET /api/health` — Verifica conectividad con PostgreSQL.
