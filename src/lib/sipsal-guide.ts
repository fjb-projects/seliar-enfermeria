// Content transcribed from the official "Instructivo SIPSAL - Santa Fe" (public/sipsal).

export const SIPSAL_WHATSAPP = {
  display: "911-4789-8646",
  href: "https://wa.me/5491147898646?text=Hola",
} as const;

export const SIPSAL_ACCIDENT_LINE = {
  display: "0800-345-0804",
  href: "tel:08003450804",
} as const;

export const SIPSAL_GUIDE_PDF = "/sipsal/instructivo-sipsal-santa-fe.pdf";

export type SipsalStep = { title: string; description: string };

export const sipsalSteps: SipsalStep[] = [
  {
    title: "Agendá el contacto oficial",
    description:
      "Guardá en tu teléfono el WhatsApp 911-4789-8646, identificado como Gobernación Santa Fe.",
  },
  {
    title: "Iniciá el asistente virtual",
    description:
      'Escribí y enviá la palabra "Hola" para desplegar el saludo inicial y el menú de gestión.',
  },
  {
    title: "Validá tu identidad",
    description:
      'Presioná el botón "Validar identidad" que envía el asistente para autenticarte con tu ID Ciudadana.',
  },
  {
    title: "Seleccioná el motivo",
    description:
      'Elegí "Salud laboral", indicá si la gestión es propia o para un tercero y seleccioná el motivo (por ejemplo, "Malestar").',
  },
  {
    title: "Atención por telemedicina",
    description:
      "Recibirás un enlace y un horario asignado para conectarte por videollamada con un profesional médico.",
  },
  {
    title: "Certificación y derivación",
    description:
      "El médico determina los días de reposo y emite las recetas digitales. Si hace falta una revisión física, te deriva a un prestador presencial cercano a tu domicilio.",
  },
];

export type SipsalSpecialCase = { situation: string; procedure: string };

export const sipsalSpecialCases: SipsalSpecialCase[] = [
  {
    situation: "Licencias de corta duración",
    procedure:
      "Representan cerca del 80 % de los casos. El certificado de un médico particular ya no justifica la inasistencia por sí solo: es obligatorio ingresar al SIPSAL por WhatsApp para que el profesional del sistema valide los días de reposo.",
  },
  {
    situation: "Licencias de larga duración",
    procedure:
      "Se respeta el criterio de tu médico tratante, pero debés iniciar el trámite en SIPSAL y adjuntar la documentación médica respaldatoria durante la consulta de telemedicina.",
  },
  {
    situation: "Discrepancia en los días otorgados",
    procedure:
      "Si tu médico particular indica más días de reposo que el médico evaluador de SIPSAL, podrás presentar un reclamo que será resuelto en el ámbito de la Administración.",
  },
  {
    situation: "Cuidado de familiar enfermo",
    procedure:
      "No sigue el circuito de telemedicina: se justifica presentando el certificado médico que acredite la atención del familiar a cargo.",
  },
  {
    situation: "Trabajadoras gestantes (embarazo)",
    procedure:
      "No requiere telemedicina: se respeta plenamente la intervención y los certificados emitidos por su médico tratante.",
  },
  {
    situation: "Internación o urgencia crítica",
    procedure:
      "Si no podés hacer la gestión en el momento, podés informar la situación una vez recuperado o a través de un familiar, con los certificados médicos de internación.",
  },
];
