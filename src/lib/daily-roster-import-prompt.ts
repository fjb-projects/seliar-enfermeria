import { FLOATING_UNIT, IMPORT_FORMAT } from "./daily-roster-import";

const weekdays = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

/**
 * Instructions for an outside AI chat that reads a photo of the official daily roster. It carries
 * only the unit catalog and the date: agent names stay in the app, which matches them itself.
 * The example names are made up.
 */
export function buildImportPrompt({ date, units }: { date: string; units: string[] }): string {
  const [year, month, day] = date.split("-");
  const weekday = weekdays[new Date(`${date}T12:00:00Z`).getUTCDay()];
  const catalog = [...units, FLOATING_UNIT].map((unit) => `"${unit}"`);
  const unitList = `${catalog.slice(0, -1).join(", ")} o ${catalog.at(-1)}`;
  const row = (
    movil: string,
    agente: string,
    tipo: string,
    entrada: string,
    salida: string,
    texto: string,
  ) =>
    `    { "movil": "${movil}", "agente": "${agente}", "tipo": "${tipo}", "entrada": "${entrada}", "salida": "${salida}", "texto": "${texto}", "duda": "" }`;
  const example = [
    "{",
    `  "formato": "${IMPORT_FORMAT}",`,
    `  "dia": ${Number(day)},`,
    '  "filas": [',
    [
      row("Móvil 15", "Pérez", "guardia", "06:00", "14:00", "Pérez/Luna"),
      row("Móvil 15", "Luna", "guardia", "14:00", "22:00", "Pérez/Luna"),
      row("Móvil 2", "Vidal", "lao", "", "", "Vidal (lao) Molina"),
      row("Móvil 2", "Molina", "guardia", "08:00", "08:00", "Vidal (lao) Molina"),
    ].join(",\n"),
    "  ]",
    "}",
  ].join("\n");

  return `Necesito que transcribas a JSON el parte diario de Enfermería de la imagen adjunta. No inventes nada: si algo no se lee o no se entiende, transcríbelo igual y explica la duda en el campo "duda".

## Cómo es la imagen
- La primera fila tiene los móviles, uno por columna (por ejemplo "Móvil 1", "Móvil 15", "Móvil Flotante").
- La fila "Horario" tiene el horario de cada móvil. Las personas de esa columna entran y salen en ese horario.
- Después viene una fila por día. Su primera celda tiene la inicial del día de la semana, el número del día y la letra del grupo de guardia: "M22 C" es martes 22, grupo C.
- Transcribe solo la fila del ${weekday} ${day}/${month}/${year}. Si la imagen tiene un solo día, es esa fila. Si el día de la imagen es otro, transcríbelo igual y escribe en "dia" el número que figura.

## Horarios (HH:MM, 24 horas)
- "8 a 8hs": entrada 08:00 y salida 08:00 del día siguiente (24 h). Lo mismo con "7 a 7hs" (07:00 a 07:00) y "6 a 6hs" (06:00 a 06:00).
- "6 a 12hs": entrada 06:00 y salida 12:00.
- "6 hs/14hs a 22hs" es un turno partido. Con dos personas separadas por "/", la primera entra a las 06:00 y sale a las 14:00, y la segunda entra a las 14:00 y sale a las 22:00. Con una sola persona, o con la misma persona a los dos lados de "/", es una sola fila de 06:00 a 22:00.
- Un horario pegado al nombre, como "Pérez20hs", es la salida de esa persona: sale a las 20:00. En "agente" va el nombre sin el horario.
- Si el horario de una columna no se lee, deja "entrada" y "salida" vacíos y explícalo en "duda".

## Personas de cada celda (una fila por persona)
- En un móvil puede haber más de una persona.
- "C/" significa "con": "Pérez C/Luna" son dos personas, cada una con el horario completo del móvil.
- Varias personas separadas por "-", como suele pasar en "Móvil Flotante": una fila por persona, todas con el horario completo.
- "Vidal (lao) Molina" o "Vidal(lao)/Molina": Vidal está de licencia (tipo "lao", sin horario) y Molina cubre la guardia con el horario del móvil.
- "(comp)" o "compensatorio" junto a un nombre: tipo "compensatorio", sin horario. Si al lado hay otra persona, esa persona cubre la guardia.
- Una persona con una aclaración entre paréntesis seguida de otra persona, como "Vidal (titular) Molina" o "Vidal (EFA) Molina": Molina cubre la guardia y Vidal solo figura. Carga igual a las dos como guardia, con el horario del móvil, y saca la aclaración del nombre. En la "duda" de Vidal escribe exactamente: "Figura como (titular); la guardia la cubre la persona que sigue. Quitá esta fila si no trabajó.", con la aclaración que corresponda en lugar de (titular).
- Una aclaración entre paréntesis sin nadie al lado: sácala del nombre, deja a la persona como guardia y copia la aclaración en "duda".
- Lo que no es una persona, como "Comuna Monte Vera", no va como fila.
- Una celda vacía significa que ese móvil no tiene a nadie ese día.

## Campos de cada fila
- "movil": el nombre como figura en este catálogo: ${unitList}. Las columnas "Móvil Flotante" van como "${FLOATING_UNIT}". Si la columna agrega un lugar, como "Móvil 9- Arroyo Leyes", va solo "Móvil 9".
- "agente": el nombre tal como está escrito (apellido, inicial o nombre). No lo completes ni lo corrijas: la app lo busca en su listado de agentes.
- "tipo": "guardia", "flotante" (columnas de flotantes), "lao" o "compensatorio".
- "entrada" y "salida": HH:MM; vacíos para "lao" y "compensatorio".
- "texto": el contenido completo de la celda de donde sale la fila, tal cual.
- "duda": vacío, o lo que no se pudo leer o no está claro.

## Respuesta
Responde solo con un bloque de código JSON, sin texto antes ni después, con esta forma (los nombres del ejemplo son inventados):

\`\`\`json
${example}
\`\`\`

Antes de responder, revisa que cada persona escrita en la fila del día tenga su fila. Si el chat permite crear archivos, entrégalo además como un archivo llamado parte-diario.json.`;
}
