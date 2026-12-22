import { ChevronLeft, ChevronRight, Download, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { SipsalContactLinks } from "@/components/SipsalContactLinks";
import { WorkflowHeader } from "@/components/WorkflowHeader";
import { WorkflowShell } from "@/components/WorkflowShell";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  type CarouselApi,
} from "@/components/ui/carousel";
import { SIPSAL_GUIDE_PDF, sipsalSpecialCases, sipsalSteps } from "@/lib/sipsal-guide";

const sectionTitle = "font-display text-xl font-bold text-foreground";

function StepsCarousel() {
  const [api, setApi] = useState<CarouselApi>();
  const [selected, setSelected] = useState(0);

  useEffect(() => {
    if (!api) return;
    const update = () => setSelected(api.selectedScrollSnap());
    update();
    api.on("select", update);
    api.on("reInit", update);
    return () => {
      api.off("select", update);
      api.off("reInit", update);
    };
  }, [api]);

  const total = sipsalSteps.length;
  const controlClass =
    "flex size-11 items-center justify-center rounded-full border border-border bg-card text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40 motion-reduce:transition-none";

  return (
    <Carousel setApi={setApi} aria-label="Paso a paso por WhatsApp">
      <CarouselContent>
        {sipsalSteps.map((step, index) => (
          <CarouselItem key={step.title} aria-label={`Paso ${index + 1} de ${total}`}>
            <article className="flex min-h-48 flex-col rounded-xl border border-border bg-card p-4 shadow-sm sm:p-5">
              <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                Paso {index + 1} de {total}
              </p>
              <div className="mt-3 flex items-start gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary font-display text-base font-bold text-primary-foreground">
                  {index + 1}
                </span>
                <div className="min-w-0">
                  <h3 className="font-display text-lg font-bold leading-tight text-foreground">
                    {step.title}
                  </h3>
                  <p className="mt-1 text-sm leading-6 text-muted-foreground">{step.description}</p>
                </div>
              </div>
            </article>
          </CarouselItem>
        ))}
      </CarouselContent>
      <div className="mt-3 flex items-center justify-between gap-3">
        <button
          type="button"
          className={controlClass}
          onClick={() => api?.scrollPrev()}
          disabled={selected === 0}
          aria-label="Paso anterior"
        >
          <ChevronLeft className="size-5" aria-hidden="true" />
        </button>
        <div className="flex items-center gap-1">
          {sipsalSteps.map((step, index) => (
            <button
              key={step.title}
              type="button"
              onClick={() => api?.scrollTo(index)}
              aria-label={`Ir al paso ${index + 1}`}
              aria-current={selected === index ? "step" : undefined}
              className="flex size-7 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span
                className={`block size-2.5 rounded-full transition-colors motion-reduce:transition-none ${selected === index ? "bg-primary" : "bg-border"}`}
              />
            </button>
          ))}
        </div>
        <button
          type="button"
          className={controlClass}
          onClick={() => api?.scrollNext()}
          disabled={selected === total - 1}
          aria-label="Paso siguiente"
        >
          <ChevronRight className="size-5" aria-hidden="true" />
        </button>
      </div>
    </Carousel>
  );
}

export function SipsalGuide() {
  return (
    <WorkflowShell
      contentWidth="narrow"
      header={
        <WorkflowHeader
          eyebrow="Gestiones de enfermería"
          title="SIPSAL"
          description="Cómo gestionar una enfermedad o un accidente laboral en el sistema provincial."
          contentWidth="narrow"
        />
      }
    >
      <div className="space-y-8 pb-8">
        <section
          className="rounded-xl bg-[var(--brand-orange)] p-4 text-primary shadow-sm"
          aria-labelledby="sipsal-channels-title"
        >
          <h2 id="sipsal-channels-title" className="font-display text-lg font-bold">
            Canales de atención
          </h2>
          <p className="mt-1 text-sm leading-5 text-primary/80">
            WhatsApp para enfermedad común. Línea gratuita para accidentes durante la jornada
            laboral.
          </p>
          <div className="mt-3">
            <SipsalContactLinks />
          </div>
        </section>

        <section aria-labelledby="sipsal-steps-title">
          <h2 id="sipsal-steps-title" className={sectionTitle}>
            Paso a paso por enfermedad común
          </h2>
          <p className="mb-3 mt-1 text-sm text-muted-foreground">
            Deslizá o usá las flechas para avanzar.
          </p>
          <StepsCarousel />
          <div className="mt-4 flex gap-3 rounded-xl border border-border bg-card p-4 shadow-sm">
            <ShieldCheck className="size-5 shrink-0 text-primary" aria-hidden="true" />
            <p className="text-sm leading-6 text-foreground">
              <strong>Sin costo:</strong> la consulta por telemedicina y los medicamentos recetados
              dentro de SIPSAL son gratuitos. No reemplaza tu obra social ni te impide consultar a
              tu médico de confianza.
            </p>
          </div>
        </section>

        <section aria-labelledby="sipsal-cases-title">
          <h2 id="sipsal-cases-title" className={sectionTitle}>
            Casos especiales
          </h2>
          <Accordion
            type="single"
            collapsible
            className="mt-3 rounded-xl border border-border bg-card px-4 shadow-sm"
          >
            {sipsalSpecialCases.map(({ situation, procedure }) => (
              <AccordionItem key={situation} value={situation} className="last:border-b-0">
                <AccordionTrigger className="min-h-12 text-left text-sm font-semibold">
                  {situation}
                </AccordionTrigger>
                <AccordionContent className="leading-6 text-muted-foreground">
                  {procedure}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </section>

        <a
          href={SIPSAL_GUIDE_PDF}
          download
          className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-bold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transition-none"
        >
          <Download className="size-5" aria-hidden="true" />
          Descargar instructivo (PDF)
        </a>
      </div>
    </WorkflowShell>
  );
}
