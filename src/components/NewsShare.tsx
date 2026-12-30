import { Share2 } from "lucide-react";
import { useState } from "react";
import { newsRef } from "@/lib/news";
import { shareStory } from "@/lib/news-share";

export function NewsShare({
  story,
  className = "",
}: {
  story: { id: string; slug: string | null; title: string };
  className?: string;
}) {
  const [message, setMessage] = useState("");

  async function share() {
    setMessage("");
    const url = `${window.location.origin}/noticias/${newsRef(story)}`;
    const result = await shareStory({ title: story.title, url }, navigator);
    if (result === "copied") setMessage("Enlace copiado.");
    if (result === "failed") setMessage(`No se pudo copiar. El enlace es ${url}`);
  }

  return (
    <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 ${className}`}>
      <button
        type="button"
        onClick={() => void share()}
        className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-current px-4 text-sm font-bold hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
      >
        <Share2 className="size-4" aria-hidden="true" />
        Compartir
      </button>
      <p role="status" className="min-w-0 break-all text-sm font-semibold">
        {message}
      </p>
    </div>
  );
}
