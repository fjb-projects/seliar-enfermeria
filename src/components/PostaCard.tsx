import type { CSSProperties, ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Navigation } from "lucide-react";
import { mapsDirectionsUrl, postaNumber, type PublicPosta } from "@/lib/efa-base-location";

/**
 * Where the "107" used to be on public/postas/ambulancia-sies*.{webp,png}.
 *
 * scripts/ambulance-card/prepare_ambulance.py measures it on the final
 * 720x480 image and writes panel-transform.json: the sides are the old digits'
 * extreme columns (vertical, like the door seams) and the top and bottom edges
 * are lines fitted to the digits' upper and lower outlines, so they follow the
 * panel's perspective. Corners in px at 720x480:
 *   top-left 48.1,104.5 · top-right 252.5,71.7 · bottom-right 252.5,211.6 · bottom-left 48.1,232.1
 * The box below is the top-left corner plus the mean width and height, in
 * percent of the image so it scales with the card. A least-squares affine fit
 * of that box onto the four corners gives matrix(1, -0.1405, 0, 0.9846, 0, 0):
 * skewY(-8deg) with a 1.5 % vertical squeeze. Its worst corner is 4.1 px off
 * at 720 px (about 2 px on a 360 px card), so the exact matrix3d is not needed.
 * Re-run the script and update these values if the image changes.
 */
const AMBULANCE_PANEL = {
  left: "6.68%",
  top: "21.77%",
  width: "28.39%",
  height: "27.87%",
  transform: "matrix(1, -0.1405, 0, 0.9846, 0, 0)",
} as const;

/**
 * Font size in percent of the image width. The panel box is 18.6 % of the width
 * tall and 28.4 % wide; Barlow Condensed digits are 0.72em tall and "107" is
 * 1.26em wide in ink, so 1-2 digits fill 85 % of the height and 3 digits 84 %
 * of the width.
 */
const PLATE_SIZE_BY_DIGITS: Record<number, number> = { 1: 22, 2: 22, 3: 19 };

const IMAGE = "/postas/ambulancia-sies";
const IMAGE_SIZES = "(min-width: 1024px) 352px, (min-width: 600px) 50vw, 100vw";

function postaTitle(name: string) {
  const number = postaNumber(name);
  return number ? `Posta ${number}` : name;
}

function AmbulanceStage({ number, lazy }: { number: string | null; lazy: boolean }) {
  return (
    <div className="relative aspect-[3/2] overflow-hidden bg-[var(--posta-stage)] [container-type:inline-size]">
      <picture>
        <source
          type="image/webp"
          srcSet={`${IMAGE}.webp 360w, ${IMAGE}@2x.webp 720w`}
          sizes={IMAGE_SIZES}
        />
        <img
          src={`${IMAGE}.png`}
          srcSet={`${IMAGE}.png 360w, ${IMAGE}@2x.png 720w`}
          sizes={IMAGE_SIZES}
          alt=""
          width={360}
          height={240}
          loading={lazy ? "lazy" : undefined}
          decoding="async"
          className="absolute inset-0 size-full object-contain"
        />
      </picture>
      {number && (
        <span
          aria-hidden="true"
          className="posta-plate-number absolute flex select-none items-center justify-center whitespace-nowrap"
          style={
            {
              ...AMBULANCE_PANEL,
              transformOrigin: "0 0",
              "--plate-size": PLATE_SIZE_BY_DIGITS[Math.min(number.length, 3)],
            } as CSSProperties
          }
        >
          <span className="posta-plate-digits">{number}</span>
        </span>
      )}
    </div>
  );
}

function Directions({ post, title }: { post: PublicPosta; title: string }) {
  const directions = mapsDirectionsUrl(post.latitude, post.longitude);
  if (!directions) {
    return <p className="text-sm text-muted-foreground">Sin indicaciones de mapa por ahora.</p>;
  }
  return (
    <a
      href={directions}
      target="_blank"
      rel="noreferrer"
      aria-label={`Cómo llegar a la ${title}`}
      className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[linear-gradient(100deg,var(--posta-red),var(--posta-orange))] px-4 text-base font-bold text-white transition-[filter,transform] hover:brightness-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--posta-ink)] active:scale-[0.98] motion-safe:duration-150 motion-reduce:transition-none"
    >
      <Navigation className="size-4" aria-hidden="true" />
      Cómo llegar
    </a>
  );
}

export function PostaCard({
  post,
  index,
  detail = false,
  children,
}: {
  post: PublicPosta;
  index: number;
  detail?: boolean;
  children?: ReactNode;
}) {
  const title = postaTitle(post.name);
  const Heading = detail ? "h1" : "h2";
  return (
    <article className="flex h-full flex-col overflow-hidden rounded-2xl border border-[var(--posta-line)] bg-card text-card-foreground shadow-[0_1px_2px_rgb(31_27_23/0.05)]">
      <AmbulanceStage number={postaNumber(post.name)} lazy={index >= 2} />
      <div className="flex flex-1 flex-col gap-4 p-4">
        <div>
          <Heading className="font-display text-xl font-bold leading-tight text-[var(--posta-ink)]">
            {detail ? (
              title
            ) : (
              <Link
                to="/postas"
                search={{ base: post.id }}
                className="rounded-sm underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--posta-ink)]"
              >
                {title}
              </Link>
            )}
          </Heading>
          <p className="mt-1 break-words text-sm leading-5 text-muted-foreground">
            {post.address ?? "Sin dirección cargada."}
          </p>
        </div>
        <div className="mt-auto">
          <Directions post={post} title={title} />
          {children}
        </div>
      </div>
    </article>
  );
}
