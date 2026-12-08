import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/ui/dialog", () => {
  const Passthrough = ({ children }: { children: React.ReactNode }) => <>{children}</>;
  return {
    Dialog: Passthrough,
    DialogContent: Passthrough,
    DialogDescription: Passthrough,
    DialogHeader: Passthrough,
    DialogTitle: Passthrough,
    DialogTrigger: Passthrough,
  };
});
vi.mock("@/components/CompensatoryBankPanel", () => ({
  CompensatoryBankPanel: ({
    tool,
    initialSelectedId,
  }: {
    tool: string;
    initialSelectedId?: string;
  }) => (
    <p>
      Staff tool {tool} for {initialSelectedId ?? "nobody"}
    </p>
  ),
}));

import { AgentToolDialog } from "./AgentToolDialog";

describe("AgentToolDialog", () => {
  it("offers adding an agent with the existing create form", () => {
    const html = renderToStaticMarkup(
      <AgentToolDialog tool="create" agents={[]} onSaved={() => {}} />,
    );
    expect(html).toContain("Agregar agente");
    expect(html).toContain("Staff tool create for nobody");
  });
  it("edits the selected agent with the existing profile form", () => {
    const html = renderToStaticMarkup(
      <AgentToolDialog tool="profile" agents={[]} agentId="a1" onSaved={() => {}} />,
    );
    expect(html).toContain("Editar datos");
    expect(html).toContain("Staff tool profile for a1");
  });
});
