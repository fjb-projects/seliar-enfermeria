# Parte diario y cálculo de compensatorios

**Estado:** fases 0, 1 y 2 implementadas en ramas locales, sin publicar. La fase 3 requiere autorización expresa.
**Fecha:** 18/12/2026. Reemplaza la propuesta del 17/12/2026.
**Objetivo:** cargar cada día la planificación del día siguiente, confirmar lo que realmente ocurrió y acumular por agente las guardias, los feriados, los viajes y los eventos, sin armar un JSON a mano cada mes.

---

## 1. Alcance

**Incluye**
- Parte diario en `/coordinacion`, solo para administradores.
- Viajes y eventos por agente.
- Cálculo automático del acumulado mensual.
- Cierre de mes hacia el banco de compensatorios existente.

**No incluye**
- Asistente de IA, Telegram, MCP ni servidor propio. Esa línea queda suspendida.
- Libro de novedades. Se evalúa aparte.
- Fichaje por parte de los agentes.

La lectura automática de la imagen del diagrama queda como mejora opcional (fase 4).

---

## 2. Flujo diario

El diagrama se publica la noche anterior, por lo que muestra lo **previsto**, no lo trabajado. Cada fecha pasa por dos estados:

| Estado | Cuándo | Efecto |
|---|---|---|
| **Previsto** | La noche anterior, al cargar la planificación del día siguiente | Muestra cuánto sumaría cada agente. No cuenta como trabajado |
| **Confirmado** | Cuando terminó la última guardia de esa fecha | Suma al acumulado del mes |

**Pasada diaria del administrador**
1. Carga la planificación de mañana. Puede partir de la de 4 días antes, porque la rotación A-B-C-D es un ciclo de 4 días.
2. Confirma la última guardia terminada. Si no hubo cambios, es una sola acción. Si los hubo, corrige antes reemplazos, ausencias y horarios.
3. Agrega los viajes y eventos de esa fecha.

**Reglas del flujo**
- Cualquier administrador puede cargar y confirmar. Se registra quién lo hizo y cuándo.
- No se puede confirmar una fecha mientras quede una guardia sin terminar.
- "Copiar de 4 días antes" toma la versión **prevista**, para no arrastrar los reemplazos puntuales de la confirmada.
- Si la copia difiere del diagrama publicado, prevalece el diagrama. Flotantes no figura en el diagrama y se carga aparte.
- Lo previsto se conserva al confirmar, para poder comparar.
- Una corrección posterior a la confirmación exige un motivo y queda auditada.

---

## 3. Reglas de cálculo

Son los criterios confirmados por Coordinación para 2026, con los cambios decididos para 2027 (sección 7).

### 3.1 Horas de guardia
- Se computan desde la entrada hasta la salida cargadas.
- Las guardias que cruzan la medianoche se parten por día calendario, también en el cambio de mes.
- Un mismo tramo no se cuenta dos veces para el mismo agente.
- **LAO:** el titular suma 0 h y la guardia corresponde al reemplazante.
- **Compensatorio tomado:** el titular suma 0 h y la guardia corresponde a quien cubre.
- **Flotantes:** 24 h por persona, salvo que figure ese día en otro móvil.
- **M15:** dos personas, 8 h cada una; una sola persona, 16 h.
- **M9:** desde su paso a guardia activa se computa el horario cargado, como cualquier móvil.

### 3.2 Conceptos que generan compensatorio

| Concepto | Criterio |
|---|---|
| **Excedente** | Horas de guardia del mes por encima de **160 h**, umbral fijo para todos |
| **Feriado** | 1 h por cada hora de guardia dentro de la fecha del feriado. Los días no laborables cuentan igual |
| **Viaje** | Por distancia de ida, por ruta, desde la base de salida: hasta 100 km, 6 h; más de 100 y hasta 250 km, 12 h; más de 250 km, 18 h |
| **Evento** | Solo el tramo fuera de la guardia propia. Sin horario informado, 6 h |

- **Feriado y excedente se acumulan.** Ejemplo validado: 168 h de guardia con 8 h en feriado generan 16 h (8 + 8). Las horas de feriado integran las 160 h una sola vez, como horas de guardia.
- Los viajes y los eventos son conceptos separados y no suman a las 160 h.
- Un viaje hecho por completo dentro de la guardia propia no suma. Si una parte cae fuera, se computan solo las horas reales de esa parte, sin superar las del destino. Si falta el horario de regreso, queda **pendiente de revisión**.
- Los tramos por distancia rigen desde el 1/1/2027. Los viajes de 2026 conservan el criterio anterior: hasta 70 km 6 h, Buenos Aires y Córdoba 18 h, Rosario, Concordia y el resto 12 h. El parte diario usa siempre los tramos nuevos: en la prueba local de diciembre de 2026 los viajes pueden diferir de los reales.
- La app guarda una lista de destinos con su distancia, de la que salen las horas. Un destino nuevo suma 0 h y queda **pendiente de revisión** hasta que un administrador lo agrega a la lista.
- Un viaje o evento en feriado suma solo como viaje o evento. No genera además horas de feriado. Las guardias en feriado siguen sumando.
- Un viaje suspendido no suma.

`compensatory_staff.monthly_limit_minutes` es una referencia informativa del perfil y **no** se usa como umbral.

### 3.3 Compensatorios tomados
- Los solicitados en la app ya se descuentan del saldo por su propio circuito. **No se vuelven a descontar al cerrar el mes.**
- `externalTakenMinutes` se reserva para los que se tomaron por fuera de la app.
- Si un agente figura en la planificación y tiene un compensatorio aprobado para esa fecha, la app lo advierte.

### 3.4 Resultado mensual

```text
generado = excedente + feriado + viajes + eventos
neto     = generado − tomado por fuera de la app
```

Si el neto es negativo, la diferencia se descuenta del saldo acumulado del agente. Si el saldo no alcanza, queda **negativo** y se compensa con las horas que el agente genere después. Rige desde enero de 2027, sin recalcular 2026.

### 3.5 Saldo negativo
- **Puede dejar el saldo negativo:** registrar o revertir un período mensual, y descontar una solicitud que ya estaba aprobada.
- **Sigue exigiendo saldo disponible:** aprobar una solicitud nueva y cargar un débito manual.
- El panel muestra el saldo negativo tal cual y avisa qué agentes están en esa situación.

El acumulado es **provisorio** hasta el cierre y no puede usarse como saldo: el excedente solo se conoce al superar las 160 h, y el banco admite un único período activo por agente y mes.

---

## 4. Diseño técnico

### 4.1 Piezas existentes que se reutilizan

| Pieza | Dónde |
|---|---|
| Rol `admin` y acceso a Coordinación | `src/lib/access.ts`, `src/routes/coordinacion.tsx` |
| Padrón de agentes | `compensatory_staff` |
| Bases y móviles | `efa_base` |
| Registro y reversión de períodos | `src/lib/compensatory-bank.server.ts` |
| Formato de detalle mensual | `src/lib/compensatory-period-import.ts` |

### 4.2 Tablas nuevas (migración `0038` o la siguiente disponible)

| Tabla | Contenido |
|---|---|
| `calendar_holiday` | Fecha, nombre y tipo (feriado o no laborable) |
| `daily_roster` | Una fila por fecha: estado, autor y hora de la carga, autor y hora de la confirmación, `version` |
| `daily_roster_entry` | Parte, etapa (prevista o trabajada), agente, móvil, entrada, salida, tipo (guardia, Flotantes, LAO, compensatorio), agente cubierto y nota |
| `trip_destination` | Destino y distancia en km. Las horas se calculan a partir de la distancia |
| `staff_extra_activity` | Viajes y eventos: agente, fecha, tipo, destino, salida, regreso, estado (vigente o anulado) y nota. Las horas y los pendientes se calculan, no se guardan |
| `daily_roster_audit` | Cambios del parte y de las actividades: autor, motivo, valores anteriores y posteriores |

Se aplican los patrones del repositorio: `version` con `expectedVersion`, idempotencia por `operationId` y auditoría con usuario.

### 4.3 Módulos
- `src/lib/compensatory-daily-ledger.ts`: motor de cálculo puro, sin acceso a la base. Recibe guardias, feriados, viajes y eventos, y devuelve los totales por concepto junto con los casos pendientes.
- `src/lib/daily-roster.functions.ts`, `.server.ts` y `.server.db.ts`: carga, confirmación, corrección y consulta.
- Sección "Parte diario" en `/coordinacion`: carga de mañana, confirmación pendiente y acumulado por agente.

El acumulado se **recalcula** desde los partes. No se guarda como un total que pueda quedar desactualizado.

### 4.4 Avisos en el panel
- Fecha sin planificación o sin confirmar.
- Agente que superó las 160 h, con la cantidad de horas.
- Horas trabajadas en feriado o día no laborable.
- Viaje o evento pendiente de revisión.
- Agente planificado con un compensatorio aprobado.
- Agente asignado a dos móviles en horarios superpuestos.

No se envían correos: hoy no hay una tarea programada que los dispare.

### 4.5 Cierre de mes
1. Se habilita cuando todas las fechas del mes están confirmadas y no quedan viajes ni eventos pendientes.
2. Muestra una vista previa por agente con cada concepto.
3. Registra un período por agente con `recordCompensatoryPeriod`. Si el proceso se interrumpe, al reintentar omite los ya registrados.
4. El detalle del período guarda los totales y una referencia al parte diario. Así respeta el límite de 1.000 caracteres aun con muchos viajes.

**Correcciones después del cierre:** las fechas de un mes cerrado quedan bloqueadas. Para corregirlas hay que revertir el período del agente, corregir el parte y volver a registrarlo. Lo puede hacer cualquier administrador, con motivo obligatorio. Si el agente ya usó esas horas, la reversión no se rechaza: el saldo puede quedar negativo (sección 3.5).

**Cambios necesarios para admitir saldo negativo:**
- Migración que quite las restricciones `compensatory_staff_balance_nonnegative` y `compensatory_ledger_balance_nonnegative`. La que verifica que cada movimiento cuadre con el saldo anterior se conserva.
- Ajustar los controles de `recordCompensatoryPeriod` y `reverseCompensatoryPeriod` (`src/lib/compensatory-bank.server.ts`) y el descuento de solicitudes aprobadas (`src/lib/compensatory-lifecycle.server.ts:189`).
- Mostrar el valor real: hoy el disponible se recorta a 0 (`src/lib/compensatory-lifecycle.server.ts:267`).

### 4.6 Privacidad
- De un viaje se guardan agente, fecha, destino y horarios. Nunca datos del paciente.
- Los datos de prueba del repositorio son ficticios. Este documento no incluye nombres.

---

## 5. Fases

| Fase | Entrega | Criterio de aceptación |
|---|---|---|
| **0. Cambio de año** (independiente, antes del 31/12) | Permitir registrar en enero los meses del año anterior | Un mes de 2026 se registra con fecha de servicio de enero de 2027, desde el importador y desde el formulario manual |
| **1. Parte diario, en local** | Feriados, carga prevista, copia de 4 días antes, confirmación, viajes, eventos, motor y avisos | Se carga, corrige y confirma una semana completa, y cada regla de la sección 3 tiene su prueba automática |
| **2. Cierre de mes, en local** | Vista previa, registro de períodos, saldo negativo, bloqueo y corrección | Un mes completo se registra una sola vez, un reintento no duplica y una reversión con horas ya usadas deja el saldo negativo correcto |
| **3. Producción** | Migración, descuento de solicitudes aprobadas a futuro y puesta en marcha | Enero coincide con el cálculo manual o cada diferencia está explicada. Requiere autorización expresa |
| **4. Opcional** | Pegar texto o leer la imagen como borrador de la planificación | Nada se guarda sin revisión de un administrador |

**Fase 0.** La restricción está en tres lugares: `src/lib/compensatory-bank.server.ts:466`, `src/lib/compensatory-period-import.ts:134` y `src/components/CompensatoryHoursForm.tsx:461`. Afecta a todos los meses de 2026: desde el 1 de enero podrían revertirse, pero no volver a registrarse.

**Fase 3.** Las solicitudes aprobadas para una fecha futura se descuentan con `scripts/compensatory-settlements.mjs`, que solo admite bases locales. En el repositorio no hay un ejecutor para producción.

---

## 6. Prueba en la copia local

**Base:** `local_enf_seliar`, según los registros del proyecto. Falta verificar que esté al día.

**Antes de empezar**
1. Confirmar que la conexión apunta a la base local. `db:migrate` toma la conexión de `.env` y `.env.local`, por lo que un valor equivocado migraría otra base.
2. Verificar las migraciones aplicadas y hacer un respaldo fuera del repositorio.
3. Si faltan datos recientes, pedir autorización antes de copiarlos de producción.

**Etapas**

| Desde | Qué valida | Límite |
|---|---|---|
| **16/12/2026** | Carga, copia, confirmación, correcciones, viajes y eventos | El excedente no es válido sin las guardias del 1 al 15 |
| **Diciembre completo** (si se cargan del 1 al 15) | Comparación con el cálculo manual de diciembre | Requiere carga retroactiva |
| **1/1/2027** | Primer mes completo en paralelo con el cálculo manual | Hay que cargar también la guardia del 31/12: sus horas posteriores a la medianoche caen en enero y en feriado |

La comparación se hace **concepto por concepto** (guardia, excedente, feriado, viajes, eventos), no solo por el total. Los JSON de 2026 pueden incluir conciliaciones manuales, y los de agosto a noviembre se generaron sin viajes.

Diciembre se registra en la app real con el método actual, sin mezclar los dos cálculos.

---

## 7. Decisiones tomadas

1. **Diciembre parcial. Resuelta (18/12/2026).** El JSON del feriado y los viajes del 1 al 15 está importado en producción. Queda como está hasta tener listo el mes completo; recién entonces se revierten esos períodos y se registra diciembre. Si eso ocurre en enero, la fase 0 debe estar publicada antes de revertir. No se esperan rechazos por saldo: el formulario público de solicitudes con base de datos no está publicado. Mientras tanto, no deben cargarse débitos ni solicitudes desde Coordinación para esos agentes.
2. **Neto negativo. Resuelta (19/12/2026).** Se descuenta del saldo acumulado (sección 3.4). El banco ya lo admite; el que recorta a 0 es el importador (`src/lib/compensatory-period-import.ts:153`), por lo que el cierre de mes no debe heredar ese recorte.
3. **Corrección de un mes cerrado con horas ya usadas. Resuelta (19/12/2026).** La reversión no se rechaza: el saldo puede quedar negativo. Lo puede hacer cualquier administrador, con motivo (secciones 3.5 y 4.5).
4. **Horas de viaje por destino. Resuelta (19/12/2026).** Se aplican tres tramos por distancia desde el 1/1/2027 (sección 3.2). Falta medir las distancias antes de cargar la lista. Concordia y otros destinos que en 2026 sumaban 12 h pasarían a 18 h si superan los 250 km.
5. **Viaje que empieza dentro de la guardia y termina fuera. Resuelta.** Coordinación ya lo definió el 25/11/2026: solo se computa la parte fuera de la guardia (sección 3.2).
6. **Viaje o evento en feriado. Resuelta (19/12/2026).** Suma solo como viaje o evento, sin duplicar con el feriado (sección 3.2).
7. **Agentes sin DNI en los archivos. Resuelta (19/12/2026).** Los 6 ya tienen perfil en la app, según confirmó el usuario. El parte elige a los agentes directamente del padrón, así que no hay bloqueo.

No quedan decisiones abiertas. Tarea pendiente: medir las distancias de los destinos antes de cargar la lista.

---

## 8. Próximo paso

Probar el parte diario con datos reales en la copia local de la base y medir las distancias de los destinos. El primer mes que se puede cerrar desde el parte es enero de 2027.
