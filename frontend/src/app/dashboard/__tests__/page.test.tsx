import { useSyncExternalStore } from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiError } from "@/lib/api";
import { counterService, queueService } from "@/services/queue";
import { counter, staffState } from "@/test/fixtures";
import type { StaffState } from "@/types";
import DashboardPage from "../page";

let address: string;
let sendUpdate: (state: StaffState) => void;
const listeners = new Set<() => void>();

// O endereço de verdade: trocar de balcão muda a URL, e a tela lê dela.
const go = (url: string) => {
  address = url;
  listeners.forEach((listener) => listener());
};
const router = { push: go, replace: go };

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

jest.mock("next/navigation", () => ({
  useRouter: () => router,
  useSearchParams: () =>
    new URLSearchParams(
      useSyncExternalStore(subscribe, () => address).split("?")[1],
    ),
}));
jest.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    user: { id: "conta-1", username: "loja" },
    token: "t",
    logout: jest.fn(),
    isAuthenticated: true,
    isLoading: false,
  }),
}));
jest.mock("@/services/socket", () => ({
  openSocket: ({ on }: { on: { queueUpdate: typeof sendUpdate } }) => {
    sendUpdate = on.queueUpdate;
    return jest.fn();
  },
}));
jest.mock("@/services/queue", () => ({
  queueService: { getState: jest.fn() },
  counterService: {
    create: jest.fn(),
    setActive: jest.fn(),
    callNext: jest.fn(),
    finish: jest.fn(),
  },
}));

const getState = jest.mocked(queueService.getState);
const callNext = jest.mocked(counterService.callNext);

const open = async (state: StaffState, url = "/dashboard") => {
  address = url;
  getState.mockResolvedValue(state);
  render(<DashboardPage />);
  await waitFor(() =>
    expect(screen.queryByText("Buscando os balcões")).not.toBeInTheDocument(),
  );
};

const callButton = () => screen.getByRole("button", { name: /^Cham/ });

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
});

describe("Escolha do balcão", () => {
  it("com um balcão só, entra direto", async () => {
    await open(staffState([counter(1)]));
    expect(address).toBe("/dashboard?balcao=1");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Balcão 1",
    );
  });

  it("com mais de um, pergunta e lembra da resposta", async () => {
    const state = staffState([counter(1, { code: "A005" }), counter(2)]);
    await open(state);
    expect(screen.getByText("Em qual balcão você está?")).toBeInTheDocument();
    expect(screen.getByText("A005 em atendimento")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /Balcão 2/ }));
    expect(address).toBe("/dashboard?balcao=2");
    expect(localStorage.getItem("balcao")).toBe("2");
  });

  it("volta ao último balcão usado, mas o endereço manda", async () => {
    const state = staffState([counter(1), counter(2), counter(3)]);
    localStorage.setItem("balcao", "3");
    await open(state);
    expect(address).toBe("/dashboard?balcao=3");
  });

  it("trocar de balcão abre a escolha, mesmo com um balcão só", async () => {
    await open(staffState([counter(1)]));
    await userEvent.click(
      screen.getByRole("button", { name: "Trocar balcão" }),
    );
    expect(screen.getByText("Em qual balcão você está?")).toBeInTheDocument();
  });

  it.each([
    ["7", "Esse balcão não existe. Escolha um da lista."],
    ["2", "O balcão 2 está desativado. Escolha outro ou reative."],
  ])("endereço com o balcão %s avisa e pergunta", async (number, notice) => {
    await open(
      staffState([counter(1), counter(2, { active: false })]),
      `/dashboard?balcao=${number}`,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(notice);
  });

  it("sem balcões, oferece adicionar", async () => {
    jest.mocked(counterService.create).mockResolvedValue(counter(1));
    await open(staffState([]), "/dashboard?balcao=escolher");
    expect(screen.getByText("Nenhum balcão ainda")).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: "Adicionar balcão" }),
    );
    expect(
      await screen.findByRole("button", { name: /Balcão 1\. Livre/ }),
    ).toBeInTheDocument();
  });

  it("não carregou: diz por quê e deixa tentar de novo", async () => {
    address = "/dashboard";
    getState.mockRejectedValueOnce(new ApiError("Unauthorized", 401));
    render(<DashboardPage />);
    expect(await screen.findByText("Entrar de novo")).toBeInTheDocument();
  });

  it("F2 não chama ninguém", async () => {
    await open(staffState([counter(1), counter(2)], ["A001"]));
    await userEvent.keyboard("{F2}");
    expect(callNext).not.toHaveBeenCalled();
  });
});

describe("Painel do balcão", () => {
  const url = "/dashboard?balcao=2";

  it("chama com a versão que a tela mostra e exibe a senha da resposta", async () => {
    const mine = counter(2, { version: 7 });
    await open(staffState([counter(1), mine], ["A006", "A007"]), url);
    // Outro balcão levou a A006 no mesmo instante.
    callNext.mockResolvedValue(counter(2, { version: 8, code: "A007" }));

    await userEvent.click(callButton());

    expect(callNext).toHaveBeenCalledWith("t", mine);
    expect(await screen.findByText("em atendimento")).toBeInTheDocument();
    expect(document.querySelector(".placa")).toHaveTextContent("A007");
  });

  it("clique duplo e F2 juntos mandam um pedido só", async () => {
    await open(staffState([counter(2)], ["A006"]), url);
    callNext.mockReturnValue(new Promise(() => {}));

    // Os dois cliques chegam antes de a tela se redesenhar.
    act(() => {
      callButton().click();
      callButton().click();
    });
    await userEvent.keyboard("{F2}");

    expect(callNext).toHaveBeenCalledTimes(1);
  });

  it("balcão que já mudou: mostra a senha atual, sem chamar outra", async () => {
    await open(staffState([counter(2)], ["A006", "A007"]), url);
    callNext.mockRejectedValue(
      new ApiError(
        "x",
        409,
        "COUNTER_CHANGED",
        counter(2, { version: 1, code: "A006" }),
      ),
    );

    await userEvent.click(callButton());

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Este balcão já tinha mudado. A senha atual é A006.",
    );
    expect(document.querySelector(".placa")).toHaveTextContent("A006");
  });

  it("balcão desativado por outra tela volta à escolha", async () => {
    await open(staffState([counter(1), counter(2)]), url);
    act(() =>
      sendUpdate(
        staffState([counter(1), counter(2, { version: 1, active: false })]),
      ),
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "O balcão 2 está desativado.",
    );
  });

  it("resposta de GET mais velha que um aviso é descartada", async () => {
    await open(staffState([counter(2)], ["A001"]), url);
    let answer!: (state: StaffState) => void;
    getState.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    callNext.mockResolvedValue(counter(2, { version: 1, code: "A001" }));
    await userEvent.click(callButton());

    act(() =>
      sendUpdate(
        staffState([counter(2, { version: 1, code: "A001" })], ["A002"]),
      ),
    );
    await act(async () => answer(staffState([counter(2)], ["A001"])));

    await waitFor(() =>
      expect(callButton()).toHaveTextContent("Chamar próximaA002"),
    );
  });

  it("mostra onde estão os outros balcões", async () => {
    await open(
      staffState([
        counter(1, { code: "A004" }),
        counter(2),
        counter(3),
        counter(4, { active: false }),
      ]),
      url,
    );
    const others = screen.getByText("Outros balcões").parentElement!;
    expect(others).toHaveTextContent("Balcão 1 A004");
    expect(others).toHaveTextContent("Balcão 3 livre");
    expect(others).not.toHaveTextContent("Balcão 4");
  });
});
