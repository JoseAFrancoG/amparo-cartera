# Decisiones de diseño y negocio (`DECISIONES.md`)

## 1. Decisiones donde el enunciado dejaba margen

1. **Idempotencia en dos niveles (`id` del evento y objeto de negocio):**
   * En `datos/eventos.json` aparecen reintentos con el mismo `id` (`evt_304a259ba5af9f` de Bruno Salcedo) y reemisiones con `id` distinto pero mismo `payment_id` (`pay_64a8d32c6f71b9` de Carla Mendoza).
   * *Decisión:* guardar el evento crudo en `eventos_webhook` con `id` como `PRIMARY KEY`, y además usar `payment_id`, `refund_id` y `dispute_id` como `PRIMARY KEY` en sus tablas normalizadas (`pagos`, `reembolsos`, `disputas`), respetando exactamente los nombres de `docs/pasarela.md`. Así un reintento o reemisión responde `200 OK` sin duplicar cobros ni alterar el recaudo.

2. **Eventos fuera de orden y sin claves foráneas rígidas:**
   * `payment.refunded` (`pay_6b917f73ff03ca` de Elena Vargas) llega antes del `payment.succeeded`, y `payment.failed` de Olga Pinzón llega después del pago exitoso. Además existen un pago de una suscripción inexistente en `clientes.csv` (`sub_7992833c8baa1f`) y un reembolso sobre un pago no presente (`pay_51cf95309879e5`).
   * *Decisión:* no imponer claves foráneas entre `pagos`, `reembolsos`, `disputas` y `clientes` al momento de ingerir el webhook. Todo se persiste normalizado y el estado se calcula dinámicamente en consulta a partir de la `fechaCorte` (filtrando movimientos cuya fecha en Bogotá sea `<= fechaCorte`).

3. **Convivencia de versiones `2024-06` y `2026-01` + zona horaria de Bogotá:**
   * Los montos de `2024-06` (`"49900.00"`) se parsean por cadena exacta a centavos enteros (`4990000`) para evitar errores de punto flotante.
   * Cuando no existe `billing_period` (`2024-06`), el periodo se calcula convirtiendo `paid_at` a `America/Bogota` (`UTC-5`). Esto ubica `2026-11-01T02:40:00Z` de Gloria Nieto en **`2026-10`** (`2026-10-31 21:40` hora local), dejándola **Al día**.

4. **Pago insuficiente (Nicolás Herrera, `1012345014`):**
   * En `2026-11` pagó `$19.900` frente a un plan Básico de `$29.900`.
   * *Decisión:* se exige que el monto aprobado no devuelto ni disputado cubra al menos el `valor_plan_centavos`. Por tanto queda **En mora** (`2026-11`, saldo pendiente `$10.000`) y aparece en **Casos para revisar**.

5. **Evento no documentado `payment.disputed` (Marta Cifuentes, `1012345013`):**
   * Su pago de `2026-10` tiene una disputa por `unrecognized_charge`.
   * *Decisión:* se persiste en la tabla `disputas` y el cliente se marca **En mora preventivamente** en `2026-10` mientras cartera y PagoNorte resuelven el contracargo, además de destacarse en **Casos para revisar**.

6. **Reembolso parcial (Fabio Quintero, `1012345006`):**
   * En `2026-10` pagó `$79.900` y recibió devolución parcial de `$20.000`.
   * *Decisión:* siguiendo literalmente *"un pago que se devuelve completo deja de cubrir su periodo"*, sigue **Al día** (el reembolso parcial sí reduce el recaudo neto de octubre en `$20.000` y se reporta en **Casos para revisar**).

7. **Cancelación y cobro posterior (Irene Cabrera, `1012345009`):**
   * `effective_at` (`2026-10-01T04:59:59Z`) corresponde a `2026-09-30 23:59:59` en Bogotá. Octubre no es exigible y su estado es **Cancelado**. El cobro aprobado del `2026-10-01` entra en el recaudo neto de octubre (dinero efectivamente ingresado) y se marca como **Cobro post-cancelación** en **Casos para revisar** para tramitar devolución.

8. **Emparejamiento por `subscription_id` y eventos huérfanos/malformados:**
   * Karen Ospina envió `"1.045.778.210"` y `"CC 1045778210"`: se vincula por `subscription_id` y se alerta la diferencia de formato.
   * El `payment.failed` malformado (`evt_ae93801a5376c8`, sin `payment_id` ni `subscription_id`) se responde `200 OK` y se guarda en `eventos_webhook` con estado `cuarentena` para evitar reintentos inútiles de PagoNorte y exponerlo en **Casos para revisar**.
   * El pago de `sub_7992833c8baa1f` y el reembolso huérfano `rfd_dfdd640d1fc67f` afectan el recaudo neto del periodo (`2026-11`) y se señalan explícitamente como movimientos huérfanos.

---

## 2. Qué quedó por fuera y qué haría antes de producción

* **Verificación de firma del webhook (HMAC) y autenticación del dashboard:** en producción el endpoint `POST /webhooks/pagonorte` debe validar la firma criptográfica de PagoNorte, y el API/UI de cartera debe tener autenticación/RBAC para el equipo de cartera.
* **Desacople con cola asíncrona:** aunque la respuesta actual en PostgreSQL toma milisegundos (< 5 s), en producción el endpoint debería encolar tras validar firma + registrar el evento crudo para tolerar picos de tráfico o mantenimientos de BD.
* **Soporte de cambios de plan, prorrateos o notas crédito:** hoy `clientes` guarda un único `valor_plan_centavos` vigente; en producción se requeriría historial de precios/planes por vigencia.
* **Paginación, exportación CSV y gestión de estado de *Casos para revisar*:** permitir marcar casos como "revisado / resuelto" con usuario y comentario de cartera.
* **Pruebas de integración HTTP contra PostgreSQL real:** actualmente la suite automatizada cubre las reglas de negocio y normalización en memoria; antes de producción agregaría pruebas de integración de `ingerirEventoWebhook` contra una base de pruebas (Testcontainers / BD efímera).

---

## 3. Cómo comprobé que los resultados son correctos

1. **Suite automatizada (`npm test` en `backend/`):** 14 pruebas unitarias ejecutadas sobre los datos reales (`datos/clientes.csv` y `datos/eventos.json`), validando:
   * Conversión horaria `America/Bogota` en borde de mes (`2026-11-01T02:40:00Z` -> `2026-10`) y formato `2024-06` (`"49900.00"` -> `4990000`).
   * Deduplicación de `evt_304a259ba5af9f` (reintento) y `pay_64a8d32c6f71b9` (reemisión).
   * Clasificación exacta al `2026-11-18`: **8 Al día**, **6 En mora** (Diego, Elena, Hugo, Luis, Marta, Nicolás) y **1 Cancelado** (Irene).
   * Recaudo neto exacto por periodo (p. ej. octubre: `$66.870.000` centavos brutos - `$2.000.000` devueltos = `$64.870.000` centavos netos).
   * Recálculo dinámico con fecha de corte anterior (`2026-11-10`, antes del día de cobro 15 de Hugo Lozano).
2. **Verificación end-to-end en PostgreSQL:** migración, carga de `clientes.csv`, reproducción secuencial de los 65 eventos vía `POST /webhooks/pagonorte` y validación visual en la interfaz Material UI con corte `2026-11-18`.
