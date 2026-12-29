export type HrMotive = {
  /** Catalog code, or `custom:<id>` for the ones added by coordination. */
  key: string;
  name: string;
  article: string | null;
  clause: string | null;
};
export type HrCatalogMotive = HrMotive & {
  /** Everyday words people type for this motive. */
  keywords: string;
  /** What the decree says, summarized. */
  points: string[];
};

export const HR_DECREE_URL =
  "https://documentos.atesantafe.com.ar/digesto/parte-i-1/decreto-no-1.919-89";

function motive(
  article: string | null,
  clause: string | null,
  name: string,
  keywords: string,
  points: string[],
): HrCatalogMotive {
  const key = article ? `${article}${clause ?? ""}`.replace(/\s/g, "") : "pedido-medico";
  return { key, name, article, clause, keywords, points };
}

/** Articles of Decreto 1919/89 that coordination informs. Art. 53 a is suspended and 56 repealed. */
export const HR_CATALOG: readonly HrCatalogMotive[] = [
  motive(null, null, "Pedido médico", "enfermedad enfermo medico carpeta certificado reposo", [
    "Se informa sin artículo.",
    "Cuando se conozca el encuadre, edita la novedad y elige el artículo que corresponda.",
  ]),
  motive(
    "14",
    null,
    "Enfermedad de corta duración",
    "enfermo medico gripe reposo carpeta certificado",
    [
      "35 días por año calendario con goce íntegro, continuos o alternados.",
      "Los 35 siguientes, con el 60 % de haberes. El resto, sin remuneración.",
      "Si requiere más de 15 días continuos, se puede pedir larga duración.",
    ],
  ),
  motive(
    "17",
    null,
    "Enfermedad de larga duración",
    "enfermo medico cirugia tratamiento carpeta junta",
    [
      "Hasta 2 años con goce total por cada enfermedad o accidente inculpable.",
      "Hasta 5 años con goce en toda la carrera.",
    ],
  ),
  motive(
    "23",
    null,
    "Atención de familiar enfermo",
    "hijo hija madre padre enfermedad cuidado internado conyuge",
    [
      "Hasta 30 días hábiles por año calendario, continuos o alternados, con goce de haberes.",
      "Puede ampliarse hasta un año sin goce de haberes.",
      "Se tramita igual que una licencia por enfermedad.",
    ],
  ),
  motive(
    "25",
    null,
    "Accidente o enfermedad de trabajo",
    "art laboral lesion golpe caida trayecto in itinere",
    ["Hasta 2 años de licencia con goce de haberes."],
  ),
  motive("34", "a", "Licencia preparto", "maternidad embarazo parto embarazada", [
    "Hasta 45 días antes de la fecha probable de parto.",
    "Si el nacimiento se adelanta, los días no usados se suman a la licencia por maternidad.",
  ]),
  motive("34", "b", "Maternidad", "nacimiento bebe parto hijo embarazo", [
    "Hasta que el recién nacido cumpla 3 meses.",
    "Hasta los 6 meses por nacimiento múltiple, pretérmino o con capacidades diferentes.",
  ]),
  motive("39", null, "Guarda o tenencia judicial", "adopcion adoptar menor juez hijo", [
    "Menores de 3 meses: hasta que cumplan esa edad, con un mínimo de 60 días corridos.",
    "De 3 meses a 7 años: 60 días corridos con goce de haberes.",
    "De 7 a 12 años: el plazo lo dictamina el juez, hasta 60 días corridos.",
  ]),
  motive("52", null, "Matrimonio", "casamiento casarse boda civil", [
    "10 días hábiles con goce de haberes desde la celebración.",
    "Puede iniciarse hasta 5 días antes. Después se justifica con el acta.",
  ]),
  motive("54", null, "Exámenes", "examen estudio estudiar rendir facultad final parcial", [
    "Hasta 28 inasistencias por año calendario, con goce íntegro.",
    "Cada período no supera las 7 inasistencias y la última coincide con el examen.",
    "Requiere constancia del establecimiento educativo.",
  ]),
  motive(
    "55",
    "a",
    "Capacitación, congresos y jornadas",
    "curso congreso jornada formacion estudio",
    [
      "Hasta 15 días por año calendario, corridos o alternados, con goce de haberes.",
      "Para cursos o jornadas relacionados con sus funciones. Requiere certificación.",
      "Las capacitaciones que organiza la Provincia no se imputan a licencia.",
    ],
  ),
  motive("55", "b", "Examen o trabajo final de un curso", "tesis curso rendir capacitacion", [
    "Un día con goce de haberes por cada 10 horas de curso.",
    "Hasta 8 días hábiles por año.",
  ]),
  motive(
    "61",
    null,
    "Atención de hijos por fallecimiento del cónyuge",
    "fallecio murio viudez viudo hijos esposa concubina duelo",
    [
      "Hijos menores de 3 meses: hasta que los cumplan, con un mínimo de 60 días corridos.",
      "Hijos de hasta 6 años: 30 días corridos. De hasta 12 años: 15 días corridos.",
      "Se toma inmediatamente después de los días por duelo.",
    ],
  ),
  motive("63", "a", "Nacimiento de hijo", "paternidad parto bebe nacio padre guarda", [
    "8 días corridos, para quien no usa la licencia por maternidad o guarda.",
    "Se comunica el mismo día, en las dos primeras horas de labor.",
  ]),
  motive("63", "b", "Matrimonio de un hijo", "casamiento hija boda", [
    "2 días laborables.",
    "4 días laborables si se celebra a más de 500 km de la residencia del agente.",
  ]),
  motive(
    "63",
    "c",
    "Fenómeno meteorológico o fuerza mayor",
    "tormenta lluvia inundacion temporal incendio derrumbe clima",
    [
      "Se acredita con certificación policial o del Juzgado de Paz.",
      "Se comunica el mismo día, en las dos primeras horas de labor.",
    ],
  ),
  motive("63", "d", "Donación de sangre", "donar donante hemoterapia", [
    "El día en que se realiza.",
    "Se comunica el mismo día, en las dos primeras horas de labor.",
  ]),
  motive("63", "f", "Integrar mesas examinadoras", "docente mesa examen profesor tribunal", [
    "Hasta 18 días laborables por año calendario, si hay conflicto de horarios.",
  ]),
  motive("63", "g", "Mudanza", "mudarse casa domicilio traslado", [
    "2 días corridos en cada oportunidad.",
    "Se acredita dentro de los 30 días corridos.",
  ]),
  motive("63", "h", "Paro de transporte", "colectivo huelga transportes omnibus", [
    "Para quien vive a más de 20 cuadras del lugar de trabajo.",
    "Si está fuera de su residencia, lo acredita con un certificado de autoridad competente.",
  ]),
  motive("63", "i", "Día preventivo de la salud", "chequeo control iapos estudios medico", [
    "1 día por año calendario para exámenes médicos preventivos.",
  ]),
  motive(
    "63",
    "j",
    "Fallecimiento de familiar",
    "fallecio murio muerte duelo luto abuelo abuela madre padre hermano hermana hijo suegro cuñado",
    [
      "Cónyuge o concubino, padres, hijos y hermanos: 5 días laborables.",
      "Abuelos, sobrinos y nietos: 3 días laborables.",
      "Padres, hermanos e hijos políticos: 2 días laborables.",
      "Se comunica el mismo día, en las dos primeras horas de labor.",
    ],
  ),
  motive("63", "k", "Concurso interno o abierto", "entrevista evaluacion postulacion cargo", [
    "Hasta 4 días hábiles por concurso y 12 por año calendario.",
    "Requiere constancia de inscripción y acreditar cada etapa.",
  ]),
  motive("63", "l", "Trámite de carpeta médica", "citacion junta reconocimiento turno medico", [
    "Los días en que el organismo competente cita al agente.",
  ]),
  motive(
    "64",
    "a",
    "Razones particulares con goce",
    "particular personal tramite permiso salida horas retiro tardanza",
    [
      "Hasta una jornada por mes y 6 por año calendario.",
      "También salidas de hasta 3 horas por mes, que pueden fraccionarse.",
      "La justifica el jefe inmediato.",
    ],
  ),
  motive(
    "64",
    "b",
    "Razones particulares sin goce",
    "particular personal tramite permiso sueldo haberes",
    ["Hasta 6 jornadas por año calendario.", "La justifica el jefe inmediato."],
  ),
  motive("65", null, "Descanso por lactancia", "amamantar bebe madre leche", [
    "2 descansos de media hora por jornada, que pueden unirse en uno de una hora.",
    "Hasta un año después del nacimiento, salvo razones médicas.",
    "Para jornadas de más de 4 horas.",
  ]),
  motive("66", null, "Función maternal", "tardanza tarde hijo madre escuela", [
    "Hasta 2 tardanzas de 30 minutos por mes, para madres de menores de hasta 12 años.",
  ]),
  motive("67", null, "Función paternal", "tardanza tarde hijo padre escuela", [
    "Hasta 2 tardanzas de 30 minutos por mes, para padres con menores de hasta 12 años a su cargo.",
  ]),
  motive("68", "a", "Franquicia a compensar", "compensacion devolver turno jornada permiso", [
    "Hasta 3 jornadas laborables por mes calendario.",
    "Se compensan dentro de los 30 días, o hasta 90 por razones de servicio.",
  ]),
  motive("68", "b", "Horas compensatorias", "compensatorio horas extra compensacion franco", [
    "Horas trabajadas fuera del horario habitual que no se pagaron como extraordinarias.",
    "Se otorgan a pedido del agente, si el servicio lo permite.",
  ]),
  motive(
    "69 bis",
    null,
    "Acompañamiento de persona con discapacidad",
    "hijo rehabilitacion terapia escuela especial control tutor",
    [
      "Para padres, tutores o guardadores de una persona con discapacidad severa o profunda.",
      "Las horas se compensan. Requiere certificaciones.",
    ],
  ),
  motive("70 bis", null, "Permiso gremial", "sindicato delegado gremio reunion asamblea", [
    "Hasta 24 horas mensuales para delegados y miembros de comisiones internas.",
    "Requiere certificación escrita.",
  ]),
];

const byKey = new Map(HR_CATALOG.map((item) => [item.key, item]));
export const findCatalogMotive = (key: string) => byKey.get(key) ?? null;

/** "Art. 63, inc. j", or null when the motive has no article. */
export function motiveReference({ article, clause }: Pick<HrMotive, "article" | "clause">) {
  if (!article) return null;
  return `Art. ${article}${clause ? `, inc. ${clause}` : ""}`;
}

export const normalizeText = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

/**
 * Every typed word must start a word of the motive, so "murio" or "63 j" work and "art" is ignored.
 * Matches in the name or the article go before matches in the keywords.
 */
export function searchMotives<T extends HrMotive & { keywords?: string }>(
  motives: readonly T[],
  query: string,
): T[] {
  const words = normalizeText(query)
    .replace(/(\d)([a-z])\b/g, "$1 $2")
    .split(/[^a-z0-9ñ]+/)
    .filter(
      (word) => word && !["art", "articulo", "inc", "inciso", "de", "del", "por"].includes(word),
    );
  if (!words.length) return [...motives];
  const tokens = (text: string) => normalizeText(text).split(/[^a-z0-9ñ]+/);
  const ranked = motives.flatMap((item, index) => {
    const main = tokens(`${item.name} ${item.article ?? ""}`);
    const extra = tokens(item.keywords ?? "");
    let score = 0;
    for (const word of words) {
      const exact = /^\d+$/.test(word);
      const hit = (token: string) => (exact ? token === word : token.startsWith(word));
      // A single letter is a clause, never the beginning of a word.
      if (word.length === 1 && !exact) {
        if (item.clause?.toLowerCase() !== word) return [];
      } else if (main.some(hit)) score += 2;
      else if (extra.some(hit)) score += 1;
      else return [];
    }
    return [{ item, index, score }];
  });
  return ranked.sort((a, b) => b.score - a.score || a.index - b.index).map(({ item }) => item);
}
