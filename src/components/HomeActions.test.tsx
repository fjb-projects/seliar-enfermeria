import { ClipboardClock, LogIn } from "lucide-react";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { HomeActions } from "./HomeActions";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, children, ...props }: { to: string; children: ReactNode }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));

const html = renderToStaticMarkup(
  <HomeActions
    title="Tu guardia"
    actions={[
      { to: "/ingreso", title: "Registrar ingreso", hint: "Completá tus datos", icon: LogIn },
      { to: "/control-guardia", title: "Control de guardia", icon: ClipboardClock },
    ]}
  />,
);

describe("home actions", () => {
  it("makes each card one link, with no button inside", () => {
    expect(html).toMatch(
      /<a href="\/ingreso"[^>]*>.*Registrar ingreso.*Completá tus datos.*?<\/a>/,
    );
    expect(html.match(/<a /g)).toHaveLength(3);
    expect(html).not.toContain("<button");
  });

  it("alternates text only when the card has a hint", () => {
    expect(html.match(/home-action-text/g)).toHaveLength(1);
  });

  it("puts Postas sanitarias last, lower and without a subtitle", () => {
    const postas = html.slice(html.indexOf('href="/postas"'));
    expect(postas).toContain("Postas sanitarias");
    expect(postas).toContain("min-h-12");
    expect(postas).not.toContain("Ubicaciones");
  });
});
