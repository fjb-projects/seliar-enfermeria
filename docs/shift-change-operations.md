# Cambios de guardia: operación

Las solicitudes de `/cambio-guardia` se guardan en la base y se resuelven en `/coordinacion/cambios-guardia`.

- **Antes de publicar:** aplicar la migración `0042_shift_change_requests`. Solo agrega tablas; sin ella, el formulario y la bandeja fallan.
- **Correo:** usa `EMAIL_API_KEY` y `EMAIL_FROM`, igual que compensatorios. La pantalla final muestra el remitente definido en `RESOLUTION_EMAIL_SENDER` (`src/lib/public-agents.ts`); si cambia `EMAIL_FROM`, hay que actualizarlo ahí.
- **Destinatarios:** se propone avisar a quien solicita y a la contraparte si tiene correo en su ficha. El de la contraparte es opcional y nunca se pide en el formulario público. Un envío fallido no revierte la decisión.
- **Cancelación:** solo antes del día de la guardia, con fundamento. No envía correos.
- **Parte diario:** aprobar un cambio no lo modifica; se carga por separado.
- **Vencidas:** una solicitud pendiente cuya guardia ya pasó queda en el historial sin resolución.
- **Vuelta atrás:** el formulario de Google sigue en `ShiftChangeGoogleForm`; `src/routes/cambio-guardia.tsx` indica cómo restaurarlo.
