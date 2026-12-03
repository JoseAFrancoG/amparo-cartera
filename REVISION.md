# Revisión de código — PR Recordatorios por WhatsApp (`REVISION.md`)

## 1. Decisión

**No se puede unir todavía.** El cambio contiene vulnerabilidades críticas de seguridad (secreto en código fuente e inyección SQL), riesgo alto de envíos duplicados ante concurrencia o reintentos, y errores en zona horaria y cálculo de deuda que afectarían directamente a los clientes.

---

## 2. Comentarios (ordenados de mayor a menor gravedad)

### 1. [BLOQUEA] Credencial de producción expuesta en el código fuente
* **Dónde:** `src/recordatorios.ts`, líneas 5–7.
* **Qué pasa:** El token `wa_live_8f3b2c91d04e4a7f9c55e1b0a6d2f713` está escrito en texto claro en el repositorio. Cualquiera con acceso al historial de Git puede usar la cuenta productiva de WhatsApp de Amparo.
* **Propuesta:** Leer el token desde variable de entorno (ej. `process.env.WHATSAPP_TOKEN`), fallar rápido al arrancar si falta, y **rotar/revocar de inmediato** el token expuesto en el proveedor de WhatsApp.

### 2. [BLOQUEA] Inyección SQL en el filtro opcional `plan`
* **Dónde:** `src/recordatorios.ts`, líneas 25–28 (alimentado desde `src/rutas.ts`, línea 9).
* **Qué pasa:** Se concatena `req.query.plan` directamente dentro del SQL (`WHERE plan = '${plan}'`). Si alguien llama `POST /recordatorios/enviar?plan=' OR '1'='1` (o inyecta sentencias), puede exponer o alterar la base de datos.
* **Propuesta:** Usar consulta parametrizada:
```ts
const params: string[] = [];
let consulta = `SELECT documento, nombre, telefono, plan, valor_plan FROM clientes`;
if (plan) {
  params.push(plan);
  consulta += ` WHERE plan = $1`;
}
const { rows: clientes } = await db.query(consulta, params);
```

### 3. [BLOQUEA] Condición de carrera y envíos duplicados ante concurrencia o fallos parciales
* **Dónde:** `migracion.sql` (líneas 1–7) y `src/recordatorios.ts` (líneas 33–59).
* **Qué pasa:** Primero se consulta `recordatorios` para el día, luego se envían los mensajes en paralelo con `Promise.all` y al final se hace `INSERT`. Si se dispara una ejecución manual al mismo tiempo que el cron de las 8:00 a. m., o si el `INSERT` falla después de `whatsapp.enviar(...)`, se le enviarán múltiples WhatsApps al mismo cliente el mismo día. Tampoco hay restricción única en la tabla.
* **Propuesta:** Agregar restricción única `UNIQUE (documento, fecha)` en `migracion.sql` (o insertar antes con estado `pendiente` usando `ON CONFLICT (documento, fecha) DO NOTHING RETURNING id` y actualizar a `enviado` tras la respuesta del proveedor).

### 4. [IMPORTANTE] Cálculo de `hoy()` en UTC en lugar de hora de Bogotá
* **Dónde:** `src/recordatorios.ts`, líneas 11–13 y 31.
* **Qué pasa:** `new Date().toISOString().slice(0, 10)` obtiene la fecha en **UTC**, contradiciendo `DESCRIPCION.md` (8:00 a. m. hora Bogotá). Si alguien ejecuta el endpoint manualmente después de las 7:00 p. m. hora Colombia, `hoy()` ya será el día siguiente; además `new Date(fecha)` construye medianoche UTC (`19:00` del día anterior en Bogotá), lo que puede desfasar la fecha de corte dentro de `clientesEnMora`.
* **Propuesta:** Formatear `hoy()` explícitamente en zona `America/Bogota` (`Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" })`) y pasar la fecha de corte consistente con esa zona horaria.

### 5. [IMPORTANTE] Posible error de escala (\$/100) y cálculo simplificado de la deuda
* **Dónde:** `src/recordatorios.ts`, líneas 15–17 y línea 45.
* **Qué pasa:** `formatearPesos(valor)` divide `valor / 100` (asumiendo centavos) y muestra dos decimales (`$49900.00`). Si `clientes.valor_plan` viene en pesos como en `clientes.csv` (`49900`), se le cobraría al cliente `$499.00` en el mensaje. Además, `cliente.periodos.length * cliente.valor_plan` ignora pagos insuficientes o abonos parciales.
* **Propuesta:** Aclarar/normalizar la unidad en BD (`valor_plan_cents`), usar `Intl.NumberFormat("es-CO", ...)` y tomar el saldo adeudado real calculado por cartera en lugar de multiplicar `periodos.length * valor_plan`.

### 6. [IMPORTANTE] El endpoint oculta fallos devolviendo `200 OK`
* **Dónde:** `src/rutas.ts`, líneas 12–14.
* **Qué pasa:** Ante cualquier caída de PostgreSQL o error general, el `catch` responde `200 OK` con `{ enviados: 0 }`. El cron y las alertas pensarán que todo salió bien cuando en realidad falló el proceso.
* **Propuesta:** Loguear el error y responder `500` (o propagar al manejador global de errores de Express).

### 7. [IMPORTANTE] `Promise.all` sin aislamiento de errores ni control de concurrencia
* **Dónde:** `src/recordatorios.ts`, líneas 43–59.
* **Qué pasa:** Si falla el envío #20 (por teléfono inválido o rate limit de WhatsApp), `Promise.all` aborta el lote completo aunque otros mensajes ya salieron y varios podrían quedar sin registro o sin intentar. Con muchos clientes en mora también puede saturar al proveedor.
* **Propuesta:** Procesar con concurrencia acotada (p. ej. lotes pequeños o `p-limit`) y `Promise.allSettled` para que un teléfono fallido no aborte el resto y quede trazabilidad de fallos.

### 8. [IMPORTANTE] Prueba unitaria sin cobertura real de comportamiento
* **Dónde:** `src/recordatorios.test.ts`, líneas 1–20.
* **Qué pasa:** Mockea `clientesEnMora` devolviendo `[]`, `db.query` devolviendo `[]` y `WhatsApp`, y únicamente verifica `expect(resultado).toBeDefined()`. La prueba pasa incluso si el SQL está roto, si el monto está mal o si se envían duplicados.
* **Propuesta:** Probar casos concretos: filtrado parametrizado por `plan`, omisión de clientes ya notificados hoy, formato correcto del mensaje/monto y manejo cuando un envío falla.

### 9. [MENOR] Exposición de PII en logs y falta de `TIMESTAMPTZ` / autenticación
* **Dónde:** `src/recordatorios.ts` línea 51 (`console.log("Enviando recordatorio", cliente)`), `migracion.sql` línea 6 (`TIMESTAMP`), `src/rutas.ts` línea 7.
* **Qué pasa:** Se registran datos personales (teléfono/documento/nombre) en logs; `enviado_en` no guarda zona horaria; y la ruta `POST /recordatorios/enviar` no muestra middleware de autorización.
* **Propuesta:** Loguear solo `documento` e `id` de envío, usar `TIMESTAMPTZ` en `migracion.sql` y proteger el endpoint con token/autenticación interna.

---

## 3. Preguntas para la autora (lo que no se pudo confirmar leyendo el cambio)

1. ¿En qué unidad está almacenado `clientes.valor_plan` en la tabla actual (pesos como `49900` o centavos como `4990000`), y qué estructura exacta devuelve `clientesEnMora`?
2. ¿Cómo garantiza `clientesEnMora` que no se incluyan clientes cancelados o con `telefono` nulo/inválido?
3. ¿Existe un middleware de autenticación previo al montar `rutas` en la app principal, o `POST /recordatorios/enviar` quedaría expuesto públicamente?
4. ¿El proveedor `WhatsApp` soporta un `idempotencyKey` por `(documento, fecha)` y qué límites de peticiones por segundo (rate limit) tiene?
