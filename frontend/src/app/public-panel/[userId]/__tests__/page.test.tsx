import { act, render, screen } from "@testing-library/react";
import type { PanelState } from "@/types";
import PublicPanel from "../page";

let sendUpdate: (state: PanelState) => void;

jest.mock("next/navigation", () => ({
  useParams: () => ({ userId: "conta-1" }),
}));

jest.mock("@/services/socket", () => ({
  openSocket: ({
    on,
  }: {
    on: { publicQueueUpdate: typeof sendUpdate };
  }) => {
    sendUpdate = on.publicQueueUpdate;
    return jest.fn();
  },
}));

const queue = (...calls: [string, number, number?][]): PanelState => ({
  calls: calls.map(([code, counter, callCount = 1]) => ({
    code,
    counter,
    callCount,
  })),
  next: [{ code: "A009" }],
  total: 1,
});

const announced = () => screen.getByRole("status").textContent;

describe("Tela pública", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    render(<PublicPanel />);
  });
  afterEach(() => jest.useRealTimers());

  it("anuncia a senha e o balcão, menos no primeiro estado recebido", () => {
    act(() => sendUpdate(queue(["A005", 1])));
    expect(announced()).toBe("Senha atual: A005, balcão 1.");

    act(() => sendUpdate(queue(["A006", 2], ["A005", 1])));
    expect(announced()).toBe("Senha A006, balcão 2. É a sua vez.");
    expect(screen.getByText("Nos balcões")).toBeInTheDocument();
    expect(screen.getByText("A005")).toBeInTheDocument();

    act(() => jest.advanceTimersByTime(8000));
    expect(announced()).toBe("Última chamada: A006, balcão 2.");
  });

  it("finalizar um balcão não anuncia de novo quem já foi chamado", () => {
    act(() => sendUpdate(queue(["A006", 2], ["A005", 1])));
    act(() => sendUpdate(queue(["A005", 1])));
    expect(announced()).toBe("Senha atual: A005, balcão 1.");
  });

  it("a mesma senha chamada outra vez é anunciada", () => {
    act(() => sendUpdate(queue(["A005", 1])));
    act(() => sendUpdate(queue(["A005", 1, 2])));
    expect(announced()).toBe("Senha A005, balcão 1. É a sua vez.");
  });
});
