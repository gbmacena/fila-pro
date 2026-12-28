import { useSyncExternalStore } from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiError } from "@/lib/api";
import { counterService, queueService } from "@/services/queue";
import { counter, staffState } from "@/test/fixtures";
import type { StaffState } from "@/types";
import DashboardPage from "../page";

let address: string;
// A conexão aberta por último, como o servidor a vê.
let socket: {
  auth: () => Record<string, unknown>;
  onStatus: (status: string) => void;
  on: {
    queueUpdate: (state: StaffState) => void;
    counterBusy: () => void;
    counterTaken: () => void;
  };
};
const sendUpdate = (state: StaffState) => socket.on.queueUpdate(state);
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
  openSocket: (options: typeof socket) => {
    socket = options;
    return jest.fn();
  },
}));
jest.mock("@/services/queue", () => ({
  queueService: { getState: jest.fn() },
  counterService: {
    create: jest.fn(),
    setActive: jest.fn(),
    callNext: jest.fn(),
    callTicket: jest.fn(),
    recall: jest.fn(),
    noShow: jest.fn(),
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

const callButton = () =>
  screen.getByRole("button", { name: /^Cham(ar próxima|ando)/ });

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

  it("balcão aberto em outra tela: pergunta antes de assumir", async () => {
    await open(staffState([counter(1), counter(2, { inUse: true })]));
    await userEvent.click(
      screen.getByRole("button", { name: /Balcão 2.*Aberto em outra tela/ }),
    );
    expect(address).toBe("/dashboard");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "O balcão 2 está aberto em outra tela.",
    );

    await userEvent.click(screen.getByRole("button", { name: "Assumir" }));
    expect(address).toBe("/dashboard?balcao=2");
    expect(socket.auth()).toMatchObject({
      counterId: "balcao-2",
      takeOver: true,
    });

    // Vale uma vez: uma reconexão não toma o balcão de volta sozinha.
    act(() => socket.onStatus("online"));
    expect(socket.auth()).toMatchObject({ takeOver: false });
  });

  it("não entra sozinho no único balcão se ele estiver em outra tela", async () => {
    await open(staffState([counter(1, { inUse: true })]));
    expect(screen.getByText("Em qual balcão você está?")).toBeInTheDocument();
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

    expect(callNext).toHaveBeenCalledWith("t", mine, undefined);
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

  describe("chamar de novo e não veio", () => {
    const { recall, noShow, callTicket } = jest.mocked(counterService);
    const button = (name: string) => screen.getByRole("button", { name });

    it("chama a mesma senha e diz quantas vezes já foi chamada", async () => {
      const mine = counter(2, { version: 3, code: "A005" });
      await open(staffState([mine], ["A006"]), url);
      recall.mockResolvedValue({
        ...mine,
        version: 4,
        current: { ...mine.current!, callCount: 2 },
      });

      await userEvent.dblClick(button("Chamar de novo"));

      expect(recall).toHaveBeenCalledTimes(1);
      expect(recall).toHaveBeenCalledWith("t", mine, undefined);
      expect(await screen.findByText("chamada 2 vezes")).toBeInTheDocument();
    });

    it("não veio: diz para onde a senha foi, e dá para chamar dali", async () => {
      await open(staffState([counter(2, { code: "A005" })], ["A006"]), url);
      expect(screen.queryByText(/Não vieram/)).not.toBeInTheDocument();
      const free = counter(2, { version: 1 });
      noShow.mockResolvedValue(free);
      getState.mockResolvedValue(staffState([free], ["A006"], ["A005"]));

      await userEvent.click(button("Não veio"));
      expect(
        await screen.findByText("A005 saiu da fila. Ela está em Não vieram."),
      ).toBeInTheDocument();
      expect(button("Chamar de novo")).toBeDisabled();

      callTicket.mockResolvedValue(counter(2, { version: 2, code: "A005" }));
      await userEvent.click(screen.getByText("Não vieram (1)"));
      await userEvent.click(button("Chamar A005"));
      expect(callTicket).toHaveBeenCalledWith("t", free, {
        ticketId: "senha-A005",
      });
      expect(document.querySelector(".placa")).toHaveTextContent("A005");
    });

    it("não veio com a resposta perdida: confere em vez de repetir", async () => {
      const mine = counter(2, { code: "A005" });
      await open(staffState([mine]), url);
      noShow.mockRejectedValue(new ApiError("x", 0));
      await userEvent.click(button("Não veio"));
      expect(await screen.findByRole("alert")).toHaveTextContent(
        "A senha continua em atendimento.",
      );
      expect(noShow).toHaveBeenCalledTimes(1);
    });

    it("senha de outro dia só pode ser finalizada", async () => {
      const mine = counter(2, { code: "A005" });
      mine.current!.stale = true;
      await open(staffState([mine], ["A006"]), url);
      expect(button("Chamar de novo")).toBeDisabled();
      expect(button("Não veio")).toBeDisabled();
      expect(button("Finalizar")).toBeEnabled();
      expect(callButton()).toHaveAttribute("aria-disabled", "false");
    });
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

  describe("outra tela assumiu", () => {
    it("trava as ações e deixa assumir de volta", async () => {
      await open(staffState([counter(2)], ["A006"]), url);
      act(() => socket.on.counterTaken());

      expect(screen.getByRole("alert")).toHaveTextContent(
        "Este balcão foi aberto em outra tela.",
      );
      await userEvent.keyboard("{F2}");
      expect(callNext).not.toHaveBeenCalled();

      await userEvent.click(
        screen.getByRole("button", { name: "Assumir de volta" }),
      );
      expect(socket.auth()).toMatchObject({ takeOver: true });
      act(() => socket.onStatus("online"));
      expect(callButton()).toBeInTheDocument();
    });
  });

  describe("a resposta se perdeu", () => {
    const lost = new ApiError("x", 0);
    const before = staffState([counter(2, { version: 7 })], ["A006", "A007"]);

    it("a chamada valeu: mostra a senha, sem erro e sem chamar outra", async () => {
      await open(before, url);
      callNext.mockRejectedValue(lost);
      getState.mockResolvedValue(
        staffState([counter(2, { version: 8, code: "A006" })], ["A007"]),
      );

      await userEvent.click(callButton());

      expect(await screen.findByText("em atendimento")).toBeInTheDocument();
      expect(document.querySelector(".placa")).toHaveTextContent("A006");
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(callNext).toHaveBeenCalledTimes(1);
    });

    it("enquanto confere, trava os botões", async () => {
      await open(before, url);
      callNext.mockRejectedValue(lost);
      getState.mockReturnValue(new Promise(() => {}));

      await userEvent.click(callButton());
      expect(
        screen.getByText("Conferindo se a chamada valeu"),
      ).toBeInTheDocument();

      // O aviso ao vivo já mostra a senha nova: um segundo clique chamaria outra pessoa.
      act(() =>
        sendUpdate(
          staffState([counter(2, { version: 8, code: "A006" })], ["A007"]),
        ),
      );
      await userEvent.click(callButton());
      expect(callNext).toHaveBeenCalledTimes(1);
    });

    it("não valeu: diz isso e deixa tentar de novo", async () => {
      await open(before, url);
      callNext.mockRejectedValueOnce(new ApiError("x", 503));

      await userEvent.click(callButton());
      expect(await screen.findByRole("alert")).toHaveTextContent(
        "A chamada não foi feita. Tente de novo.",
      );

      callNext.mockResolvedValue(counter(2, { version: 8, code: "A006" }));
      await userEvent.click(callButton());
      expect(callNext).toHaveBeenCalledTimes(2);
    });

    it("não deu para conferir: segue travado até conferir de novo", async () => {
      await open(before, url);
      callNext.mockRejectedValue(lost);
      getState.mockRejectedValueOnce(lost);

      await userEvent.click(callButton());
      const again = await screen.findByRole("button", {
        name: "Conferir de novo",
      });
      await userEvent.click(callButton());
      expect(callNext).toHaveBeenCalledTimes(1);

      await userEvent.click(again);
      expect(await screen.findByRole("alert")).toHaveTextContent(
        "A chamada não foi feita.",
      );
    });
  });

  it("o painel leva à tela onde a pessoa retira a senha", async () => {
    render(<DashboardPage />);
    const link = await screen.findByRole("link", { name: /Retirar senha/ });
    expect(link).toHaveAttribute("href", "/queue-entry");
  });
});
