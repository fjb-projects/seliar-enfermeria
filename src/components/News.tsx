import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { NewsShare } from "@/components/NewsShare";
import {
  formatNewsDate,
  newsPhotoUrl,
  newsRef,
  type NewsBadge,
  type NewsCategoryColor,
  type NewsFront,
  type NewsSummary,
} from "@/lib/news";

const badgeColors: Record<NewsCategoryColor, string> = {
  teal: "bg-[oklch(0.9_0.045_195)] text-[oklch(0.32_0.06_200)]",
  orange: "bg-[oklch(0.9_0.075_72)] text-[oklch(0.36_0.08_50)]",
  blue: "bg-[oklch(0.91_0.045_250)] text-[oklch(0.36_0.11_260)]",
  green: "bg-[oklch(0.92_0.06_150)] text-[oklch(0.35_0.08_155)]",
  violet: "bg-[oklch(0.91_0.045_305)] text-[oklch(0.37_0.12_300)]",
  gray: "bg-[oklch(0.92_0.008_200)] text-[oklch(0.36_0.02_205)]",
};
const badgeClass = "inline-flex rounded-md px-2 py-0.5 text-xs font-bold leading-5";

export function NewsCategoryBadge({ name, color }: NewsBadge) {
  return <span className={`${badgeClass} ${badgeColors[color]}`}>{name}</span>;
}

/** Above the headline, as newspapers do: "Importante" first, then the category. */
export function NewsBadges({
  important,
  category,
}: {
  important: boolean;
  category: NewsBadge | null;
}) {
  if (!important && !category) return null;
  return (
    <p className="flex flex-wrap gap-1.5">
      {important && (
        <span className={`${badgeClass} bg-destructive text-destructive-foreground`}>
          Importante
        </span>
      )}
      {category && <NewsCategoryBadge {...category} />}
    </p>
  );
}

const headlineLink =
  "underline-offset-4 decoration-[var(--brand-orange)] decoration-2 after:absolute after:inset-0 after:rounded-2xl group-hover:underline focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring";

function Headline({ post }: { post: NewsSummary }) {
  return (
    <Link to="/noticias/$newsId" params={{ newsId: newsRef(post) }} className={headlineLink}>
      {post.title}
    </Link>
  );
}

function NewsDate({ date, className = "" }: { date: Date; className?: string }) {
  return (
    <time dateTime={date.toISOString()} className={`block text-xs font-semibold ${className}`}>
      {formatNewsDate(date)}
    </time>
  );
}

export function NewsLead({ post }: { post: NewsSummary }) {
  return (
    // The row wraps by itself: the text sits beside a square or vertical photo and drops below a
    // wide one, so no photo is ever cropped.
    <article className="group relative flex flex-wrap overflow-hidden rounded-2xl bg-primary text-primary-foreground">
      {post.photoId && (
        <img
          src={newsPhotoUrl(post.photoId)}
          alt=""
          decoding="async"
          className="h-auto max-h-[70svh] w-full bg-black/20 object-contain md:max-h-[34rem] md:w-auto md:max-w-full md:grow"
        />
      )}
      <div className="min-w-0 flex-[999_1_22rem] self-center space-y-2 p-5 md:p-8">
        <NewsBadges {...post} />
        <h3 className="max-w-[24ch] text-balance break-words font-display text-[1.7rem] font-bold leading-[1.1] md:text-4xl">
          <Headline post={post} />
        </h3>
        {post.subtitle && (
          <p className="max-w-[60ch] text-base font-semibold leading-snug md:text-lg">
            {post.subtitle}
          </p>
        )}
        {post.summary && (
          <p className="max-w-[65ch] text-sm text-primary-foreground/85 md:text-base">
            {post.summary}
          </p>
        )}
        <NewsDate date={post.publishedAt} className="pt-1 text-primary-foreground/85" />
        {/* Above the headline's link, which covers the whole card. */}
        <NewsShare story={post} className="relative z-10 w-fit max-w-full pt-2" />
      </div>
    </article>
  );
}

export function NewsList({ posts }: { posts: NewsSummary[] }) {
  return (
    <ul className="divide-y divide-border">
      {posts.map((post) => (
        <li key={post.id} className="group relative flex gap-4 py-5 first:pt-0">
          <div className="min-w-0 flex-1 space-y-1.5">
            <NewsBadges {...post} />
            <h3 className="text-balance break-words font-display text-xl font-bold leading-tight md:text-2xl">
              <Headline post={post} />
            </h3>
            {post.subtitle && <p className="text-sm font-semibold">{post.subtitle}</p>}
            {post.summary && (
              <p className="line-clamp-2 max-w-[65ch] text-sm text-muted-foreground">
                {post.summary}
              </p>
            )}
            <NewsDate date={post.publishedAt} className="text-muted-foreground" />
          </div>
          {post.photoId && (
            <img
              src={newsPhotoUrl(post.photoId)}
              alt=""
              loading="lazy"
              decoding="async"
              className="size-20 shrink-0 rounded-lg bg-muted object-contain md:h-24 md:w-36"
            />
          )}
        </li>
      ))}
    </ul>
  );
}

/** Home body: news with the given column beside them, or that column alone when there are none. */
export function HomeNews({ front, children }: { front: NewsFront; children: ReactNode }) {
  if (!front) return <div className="mx-auto max-w-2xl">{children}</div>;
  return (
    <div className="space-y-6 md:space-y-8">
      <section aria-labelledby="home-news-title">
        <div className="mb-2 flex items-center justify-between gap-3">
          <h2 id="home-news-title" className="font-display text-2xl font-bold">
            Noticias
          </h2>
          <Link
            to="/noticias"
            className="inline-flex min-h-11 items-center rounded-md text-sm font-bold underline decoration-[var(--brand-orange)] decoration-2 underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Ver todas
          </Link>
        </div>
        <NewsLead post={front.lead} />
      </section>
      {front.rest.length > 0 ? (
        <div className="grid gap-8 md:grid-cols-[minmax(0,1.75fr)_minmax(16rem,1fr)] md:gap-10">
          <section aria-label="Más noticias">
            <NewsList posts={front.rest} />
          </section>
          <div>{children}</div>
        </div>
      ) : (
        <div className="mx-auto max-w-2xl">{children}</div>
      )}
    </div>
  );
}

/** Plain text: blank lines split paragraphs and web addresses become links. */
export function NewsBody({ text }: { text: string }) {
  return (
    <div className="max-w-[68ch] space-y-4 text-base leading-7">
      {text
        .split(/\n\s*\n/)
        .filter((paragraph) => paragraph.trim())
        .map((paragraph, index) => (
          <p key={index} className="whitespace-pre-line break-words">
            {paragraph.split(/(https?:\/\/[^\s<>"]*[^\s<>".,;:!?)])/).map((part, position) =>
              position % 2 ? (
                <a
                  key={position}
                  href={part}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold underline underline-offset-4"
                >
                  {part}
                </a>
              ) : (
                part
              ),
            )}
          </p>
        ))}
    </div>
  );
}

export function NewsArticleView({
  post,
  photoSrc = post.photoId ? newsPhotoUrl(post.photoId) : null,
}: {
  post: NewsSummary & { body: string };
  /** A photo chosen in the editor and not uploaded yet. */
  photoSrc?: string | null;
}) {
  return (
    <article className="space-y-3">
      <NewsBadges {...post} />
      <h2 className="text-balance break-words font-display text-3xl font-bold leading-[1.1] md:text-4xl">
        {post.title}
      </h2>
      {post.subtitle && (
        <p className="max-w-[60ch] text-lg font-semibold leading-snug">{post.subtitle}</p>
      )}
      <NewsDate date={post.publishedAt} className="text-muted-foreground" />
      {photoSrc && (
        <img
          src={photoSrc}
          alt="Foto de la noticia"
          decoding="async"
          className="max-h-[70svh] w-full rounded-xl bg-muted object-contain"
        />
      )}
      {post.summary && <p className="max-w-[65ch] font-medium leading-7">{post.summary}</p>}
      <NewsBody text={post.body} />
    </article>
  );
}
