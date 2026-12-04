# Revisión de código — PR Recordatorios por WhatsApp

## 1. Decisión

**No se puede unir todavía.** Hay una credencial productiva en el código, el mensaje calcula la deuda con una regla distinta a la de cartera y la deduplicación diaria no está garantizada. Cualquiera de esos puntos puede enviar un cobro incorrecto o duplicado a clientes reales.

---

## 2. Comentarios (de mayor a menor gravedad)

### 1. [BLOQUEA] Token productivo de WhatsApp en el repositorio
- **Dónde:** `pr-recordatorios/src/recordatorios.ts:5-7`.
- **Qué pasa:** El token `wa_live_...` está en texto claro. Cualquiera con acceso al repo o a su historial puede enviar mensajes con la cuenta de Amparo y generar costos. Rotarlo no lo borra del historial de Git.
- **Propuesta:** Leerlo de `process.env.WHATSAPP_TOKEN` (o un secret manager), fallar al arrancar si falta, **rotar el token expuesto** y limpiar el historial (`git filter-repo`/BFG). No instanciar el cliente con el secreto a nivel de módulo.

### 2. [BLOQUEA] El monto del mensaje no es el saldo real
- **Dónde:** `pr-recordatorios/src/recordatorios.ts:48-52` (formato en `15-17`).
- **Qué pasa:** `cliente.periodos.length * cliente.valor_plan` supone que cada periodo debe el plan completo. No contempla pagos parciales, reembolsos, disputas ni cambios de tarifa. Con los datos de Amparo, a Nicolás Herrera (pagó 19.900 de 29.900) le diría que debe 29.900. Si `valor_plan` está en pesos, `/100` reduce el valor a la décima parte; y `toFixed(2)` no usa el formato colombiano (`$49900.00` en vez de `$ 49.900`).
- **Propuesta:** Usar el saldo que ya calcula cartera (`montoAdeudadoCentavos` o el resultado de `clientesEnMora`) en vez de recomputarlo, fijar la unidad en el contrato y formatear con `Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 })`.

### 3. [BLOQUEA] La deduplicación diaria no está garantizada
- **Dónde:** `pr-recordatorios/migracion.sql:1-7`; `pr-recordatorios/src/recordatorios.ts:36-61`.
- **Qué pasa:** Se consulta qué documentos ya tienen recordatorio, se envía y **después** se inserta, sin restricción única ni transacción. Dos ejecuciones concurrentes (cron + llamada manual, o un reintento) leen la tabla vacía y envían dos veces. Si el envío funciona pero el `INSERT` falla, el siguiente intento reenvía; la tabla no impide duplicados.
- **Propuesta:** `UNIQUE (documento, fecha)`; insertar primero una reserva con `ON CONFLICT (documento, fecha) DO NOTHING RETURNING id` y enviar solo si se obtuvo fila; agregar estado (`pendiente/enviado/error`), id del proveedor y detalle del error.

### 4. [BLOQUEA] Los errores se responden como 200
- **Dónde:** `pr-recordatorios/src/rutas.ts:12-14`.
- **Qué pasa:** Cualquier excepción (caída de PostgreSQL, token inválido, rate limit) se convierte en `200 { enviados: 0 }`. El cron y las alertas creen que todo salió bien, no hay reintento ni diagnóstico y el error no se registra.
- **Propuesta:** Loguear el error y responder `5xx` (o delegar al manejador global); devolver `enviados`, `fallidos` y motivos, y hacer que el cron falle si hubo fallos.

### 5. [IMPORTANTE] Endpoint de envío masivo sin autenticación visible
- **Dónde:** `pr-recordatorios/src/rutas.ts:7`.
- **Qué pasa:** La ruta no declara autenticación ni autorización. Si la app no monta un middleware global antes de `rutas`, cualquiera que alcance el servicio puede disparar envíos masivos y costos. No puedo confirmarlo desde este PR.
- **Propuesta:** Exigir token interno/rol y limitar la frecuencia; confirmar el montaje antes de unir.

### 6. [IMPORTANTE] `hoy()` y la fecha de corte usan UTC, no Bogotá
- **Dónde:** `pr-recordatorios/src/recordatorios.ts:11-13`, `23`, `34`.
- **Qué pasa:** `toISOString().slice(0, 10)` da la fecha UTC. Una ejecución manual después de las 19:00 de Bogotá ya usa el día siguiente: puede enviar dos veces en el mismo día bogotano o saltarse el recordatorio siguiente. Además, `new Date("AAAA-MM-DD")` es medianoche UTC (19:00 del día anterior en Bogotá), lo que puede desfasar el corte de `clientesEnMora`.
- **Propuesta:** Calcular la fecha con `Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" })` (o el helper compartido) y pasar a `clientesEnMora` un corte coherente con esa zona.

### 7. [IMPORTANTE] `Promise.all` sin límite ni aislamiento de fallos
- **Dónde:** `pr-recordatorios/src/recordatorios.ts:46-62`.
- **Qué pasa:** Se lanzan todos los envíos a la vez. Con muchos clientes en mora se satura el proveedor (rate limit) y, si uno falla, `Promise.all` rechaza el lote aunque otros ya hayan salido; el `return { enviados: pendientes.length }` nunca se alcanza y el conteo real se pierde. No hay timeout ni reintento.
- **Propuesta:** Concurrencia acotada (lotes de 5-10 o `p-limit`), `Promise.allSettled`, timeout por envío y reintentos con backoff solo para errores transitorios; contar enviados/fallidos reales.

### 8. [IMPORTANTE] Datos personales en logs
- **Dónde:** `pr-recordatorios/src/recordatorios.ts:54`.
- **Qué pasa:** `console.log("Enviando recordatorio", cliente)` imprime nombre, teléfono, documento, plan y deuda. Los logs suelen retenerse y compartirse; es PII innecesaria.
- **Propuesta:** Loguear solo un identificador interno y el resultado del envío; si se necesita el documento, enmascararlo. Configurar redacción de PII en el logger.

### 9. [IMPORTANTE] La prueba no prueba el comportamiento
- **Dónde:** `pr-recordatorios/src/recordatorios.test.ts:12-19`.
- **Qué pasa:** `clientesEnMora` está mockeado para devolver `[]` y solo se verifica `expect(resultado).toBeDefined()`. La prueba pasa aunque no se envíe nada, aunque el monto esté mal, aunque falle el filtro por plan o la deduplicación. Tampoco cubre el camino de error de la ruta.
- **Propuesta:** Probar: dos clientes en mora → dos llamadas a `whatsapp.enviar` con teléfono y mensaje esperados; documento ya enviado → no se envía; `plan` → SQL/params correctos; fallo del proveedor → se reporta y no se inserta como enviado; fijar reloj y zona horaria.

### 10. [MENOR] Detalles de esquema y consulta
- **Dónde:** `pr-recordatorios/migracion.sql:2-6`; `pr-recordatorios/src/recordatorios.ts:36-44`; `pr-recordatorios/src/rutas.ts:9`.
- **Qué pasa:** `enviado_en` es `TIMESTAMP` sin zona (mejor `TIMESTAMPTZ`); `SERIAL` puede ser `GENERATED ALWAYS AS IDENTITY`; falta índice por `fecha`; `documentosEnviados.includes` es O(n²) y carga toda la tabla en memoria; `req.query.plan as string` oculta que Express puede entregar arrays u objetos (`?plan=A&plan=B` no se valida y puede fallar en silencio). La consulta por plan ya usa `$1`: no vi inyección SQL ahí.
- **Propuesta:** `TIMESTAMPTZ`, índice/unique por `(documento, fecha)`, `Set` o `NOT EXISTS`, y validar `plan` como string (y contra una lista de planes permitidos) antes de pasarlo.

---

## 3. Lo que no pude confirmar leyendo el cambio

1. **Autenticación global:** ¿la app monta `rutas` detrás de un middleware de auth/RBAC? Si no, el punto 5 pasa a bloqueante.
2. **Contrato de `clientesEnMora`:** ¿devuelve `montoAdeudadoCentavos`? ¿`telefono` puede ser nulo o inválido? ¿Un mismo `documento` puede tener varias suscripciones (y la clave de deduplicación debería ser `suscripcion_id`)?
3. **Unidad de `valor_plan`:** ¿está en pesos o en centavos en la tabla real? ¿`clientes` tiene `telefono` y `valor_plan` con esos nombres?
4. **Proveedor de WhatsApp:** ¿tiene timeout, rate limit documentado, idempotency key y estados de entrega? ¿Qué devuelve cuando el número es inválido?
5. **Consentimiento/opt-out:** ¿hay autorización del cliente para recibir WhatsApp y plantilla aprobada? Es un requisito externo al código, pero afecta el envío.
6. **Zona del servidor:** ¿el proceso corre en UTC? Eso afecta `TIMESTAMP`, `now()` y cualquier fecha `DATE` del esquema.
