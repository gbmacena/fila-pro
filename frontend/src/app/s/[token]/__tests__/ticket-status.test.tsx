import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiError } from "@/lib/api";
import { ticketService } from "@/services/tickets";
import type { TicketView } from "@/types";
import { TicketStatus } from "../ticket-status";

let socket: {
  auth: () => unknown;
  onStatus: (status: string) => void;
  on: { ticketUpdate: (ticket: TicketView) => void };
} | null;
const close = jest.fn();

jest.mock("@/services/socket", () => ({
  openSocket: (options: NonNullable<typeof socket>) => {
    socket = options;
    return close;
  },
}));
jest.mock("@/services/tickets", () => ({
  ticketService: { getPublic: jest.fn() },
}));

const getPublic = jest.mocked(ticketService.getPublic);

const view = (extra: Partial<TicketView> = {}): TicketView => ({
  code: "A012",
  priority: false,
  status: "WAITING",
  position: 4,
  estimatedWait: 6,
  counter: null,
  callCount: 0,
  ...extra,
});
const calling = (callCount = 1) =>
  view({
    status: "CALLING",
    position: null,
    estimatedWait: null,
    counter: 2,
    callCount,
  });
const send = (ticket: TicketView) => act(() => socket!.on.ticketUpdate(ticket));

const open = async (ticket: TicketView) => {
  getPublic.mockResolvedValue(ticket);
  render(<TicketStatus ticketToken="segredo" />);
  await screen.findByText(ticket.code);
};

beforeEach(() => {
  jest.clearAllMocks();
  socket = null;
});

describe("Senha no celular", () => {
  it("mostra a posição e, na vez, o balcão também no título da aba", async () => {
    await open(view());
    expect(getPublic).toHaveBeenCalledWith("segredo");
    expect(socket!.auth()).toEqual({ ticketToken: "segredo" });
    expect(screen.getByText("4ª da fila")).toBeInTheDocument();
    expect(screen.getByText("Cerca de 6 minutos")).toBeInTheDocument();
    expect(document.title).toBe("Sua senha");

    send(view({ position: 1, estimatedWait: 3 }));
    expect(screen.getByText("Você é a próxima pessoa")).toBeInTheDocument();

    send(calling());
    expect(screen.getByRole("heading")).toHaveTextContent("Sua vez");
    expect(screen.getByRole("status")).toHaveTextContent("Balcão 2");
    expect(document.title).toBe("Sua vez: balcão 2");
    expect(screen.queryByText("Chamando de novo")).not.toBeInTheDocument();

    send(calling(2));
    expect(screen.getByText("Chamando de novo")).toBeInTheDocument();
  });

  it("explica quando uma preferencial passa na frente, até a fila andar", async () => {
    await open(view());
    const passed = /preferencial entrou na frente/;
    expect(screen.queryByText(passed)).not.toBeInTheDocument();

    send(view({ position: 5 }));
    expect(screen.getByText(passed)).toHaveTextContent(
      "Você agora é a 5ª da fila.",
    );
    // Um aviso igual não apaga a explicação.
    send(view({ position: 5 }));
    expect(screen.getByText(passed)).toBeInTheDocument();

    send(view({ position: 4 }));
    expect(screen.queryByText(passed)).not.toBeInTheDocument();
  });

  it("quem não veio é orientado, e a conexão segue: ainda pode ser chamado", async () => {
    await open(view());
    send(view({ status: "NO_SHOW", position: null, callCount: 1 }));
    expect(screen.getByText("Fale com o atendente.")).toBeInTheDocument();
    expect(close).not.toHaveBeenCalled();
  });

  it("finalizada, encerra a conexão", async () => {
    await open(calling());
    send(view({ status: "DONE", position: null, callCount: 1 }));
    expect(screen.getByText("Atendimento finalizado")).toBeInTheDocument();
    expect(close).toHaveBeenCalled();
  });

  it("senha de outro dia nem abre conexão", async () => {
    await open(view({ status: "EXPIRED", position: null }));
    expect(screen.getByText("Esta senha já foi encerrada")).toBeInTheDocument();
    expect(socket).toBeNull();
  });

  it("endereço errado diz o que fazer e não abre conexão", async () => {
    getPublic.mockRejectedValue(new ApiError("x", 404));
    render(<TicketStatus ticketToken="x" />);
    expect(await screen.findByText("Senha não encontrada")).toBeInTheDocument();
    expect(socket).toBeNull();
  });

  it("falha ao buscar deixa tentar de novo", async () => {
    getPublic.mockRejectedValueOnce(new ApiError("x", 0));
    render(<TicketStatus ticketToken="segredo" />);
    expect(screen.getByText("Buscando a sua senha")).toBeInTheDocument();
    getPublic.mockResolvedValue(view());
    await userEvent.click(
      await screen.findByRole("button", { name: "Buscar de novo" }),
    );
    expect(await screen.findByText("A012")).toBeInTheDocument();
  });

  it("sem conexão, manda olhar a tela do local em vez de mostrar posição velha", async () => {
    await open(view());
    act(() => socket!.onStatus("reconnecting"));
    expect(screen.getByRole("status")).toHaveTextContent(
      "Sem conexão. Acompanhe pela tela do local.",
    );
    expect(screen.queryByText("4ª da fila")).not.toBeInTheDocument();
  });

  it("ao voltar para a página, busca de novo", async () => {
    await open(view());
    getPublic.mockResolvedValue(calling());
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(document.title).toBe("Sua vez: balcão 2");
  });

  it("resposta de busca mais velha que um aviso é descartada", async () => {
    await open(view());
    let answer!: (ticket: TicketView) => void;
    getPublic.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    send(calling());
    await act(async () => answer(view()));
    expect(screen.getByRole("heading")).toHaveTextContent("Sua vez");
  });
});
