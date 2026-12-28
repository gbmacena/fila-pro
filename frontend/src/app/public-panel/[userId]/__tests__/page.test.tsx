import { act, render, screen } from "@testing-library/react";
import type { QueueState } from "@/types";
import PublicPanel from "../page";

let sendUpdate: (state: QueueState) => void;

jest.mock("next/navigation", () => ({
  useParams: () => ({ userId: "conta-1" }),
}));

jest.mock("@/services/socket", () => ({
  webSocketService: {
    connect: () => Promise.resolve(),
    disconnect: jest.fn(),
    onConnectionChange: jest.fn(),
    onPublicQueueUpdate: (callback: typeof sendUpdate) => {
      sendUpdate = callback;
    },
  },
}));

const queue = (current: string | null): QueueState => ({
  current,
  next: [{ code: "A009", position: 1, estimatedWait: 3 }],
  total: 1,
  averageTime: 3,
  estimatedWait: 3,
});

describe("Tela pública", () => {
  it("só anuncia a senha que muda depois do primeiro estado", () => {
    render(<PublicPanel />);

    act(() => sendUpdate(queue("A005")));
    expect(screen.getByRole("status")).toHaveTextContent("Senha atual: A005.");

    act(() => sendUpdate(queue("A006")));
    expect(screen.getByRole("status")).toHaveTextContent(
      "Senha A006, é a sua vez.",
    );
  });
});
