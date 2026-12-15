import { createFileRoute } from "@tanstack/react-router";
import { SipsalGuide } from "@/components/SipsalGuide";

export const Route = createFileRoute("/sipsal")({
  head: () => ({
    meta: [
      { title: "SIPSAL · Enfermería SeLIAR" },
      {
        name: "description",
        content:
          "Cómo pedir una licencia por salud en SIPSAL: canales, paso a paso y casos especiales.",
      },
    ],
  }),
  component: SipsalGuide,
});
