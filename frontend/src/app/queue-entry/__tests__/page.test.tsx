import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AuthProvider } from "@/contexts/AuthContext";
import { ticketService } from "@/services/tickets";
import QueueEntry from "../page";

jest.mock("@/services/tickets", () => ({
  ticketService: { createTicket: jest.fn() },
}));

const createTicket = jest.mocked(ticketService.createTicket);

/* O bilhete na tela. O de papel tem o mesmo número, mas só aparece ao imprimir. */
const onScreen = async () => within(await screen.findByRole("status"));

const takeTicket = async () => {
  render(<QueueEntry />, { wrapper: AuthProvider });
  await userEvent.click(
    screen.getByRole("button", { name: "Gerar minha senha" }),
  );
};

describe("Entrada na fila", () => {
  beforeEach(() => {
    localStorage.setItem("token", "t");
    localStorage.setItem("user", JSON.stringify({ id: "conta-1" }));
  });

  it("outra conta entrou em outra aba: a senha continua sendo desta", async () => {
    createTicket.mockResolvedValue({
      code: "A012",
      priority: false,
      publicToken: "segredo",
      position: 4,
      estimatedWait: 6,
    });
    render(<QueueEntry />, { wrapper: AuthProvider });
    localStorage.setItem("token", "outra-conta");
    await userEvent.click(
      screen.getByRole("button", { name: "Gerar minha senha" }),
    );

    expect(createTicket).toHaveBeenLastCalledWith("t", false);
  });

  it("sem conta neste aparelho, pede para entrar", async () => {
    localStorage.clear();
    createTicket.mockClear();
    await takeTicket();

    expect(
      screen.getByRole("link", { name: "Entrar na conta" }),
    ).toBeInTheDocument();
    expect(createTicket).not.toHaveBeenCalled();
  });

  it("mostra a senha, a posição e a espera", async () => {
    createTicket.mockResolvedValue({
      code: "A012",
      priority: false,
      publicToken: "segredo",
      position: 4,
      estimatedWait: 6,
    });
    await takeTicket();

    expect((await onScreen()).getByText("A012")).toBeInTheDocument();
    expect(screen.getByText("6 minutos")).toBeInTheDocument();
  });

  it("sem a posição, mostra só a senha", async () => {
    createTicket.mockResolvedValue({
      code: "A012",
      priority: false,
      publicToken: "segredo",
      position: null,
      estimatedWait: null,
    });
    await takeTicket();

    expect((await onScreen()).getByText("A012")).toBeInTheDocument();
    expect(screen.queryByText("Posição na fila")).not.toBeInTheDocument();
  });

  it("imprime o bilhete com número, tipo, QR code e endereço", async () => {
    createTicket.mockResolvedValue({
      code: "P003",
      priority: true,
      publicToken: "segredo",
      position: 2,
      estimatedWait: 3,
    });
    window.print = jest.fn();
    await takeTicket();
    const button = (await onScreen()).getByRole("button", { name: "Imprimir" });

    const slip = screen.getByText("Senha preferencial").parentElement!;
    expect(slip.parentElement).toBe(document.body);
    expect(within(slip).getByText("P003")).toBeInTheDocument();
    expect(within(slip).getByText("localhost/s/segredo")).toBeInTheDocument();
    expect(within(slip).getByTitle(/QR code/)).toBeInTheDocument();

    await userEvent.click(button);
    expect(window.print).toHaveBeenCalledTimes(1);
  });

  it("tira senha preferencial", async () => {
    createTicket.mockResolvedValue({
      code: "P003",
      priority: true,
      publicToken: "segredo",
      position: 2,
      estimatedWait: 3,
    });
    render(<QueueEntry />, { wrapper: AuthProvider });
    await userEvent.click(
      screen.getByRole("button", { name: "Senha preferencial" }),
    );

    expect(createTicket).toHaveBeenLastCalledWith("t", true);
    expect(
      await screen.findByText("Sua senha preferencial"),
    ).toBeInTheDocument();
  });

  it("mostra o QR code e volta ao início depois de 45 segundos", async () => {
    jest.useFakeTimers();
    createTicket.mockResolvedValue({
      code: "A012",
      priority: false,
      publicToken: "segredo",
      position: 4,
      estimatedWait: 6,
    });
    render(<QueueEntry />, { wrapper: AuthProvider });
    await act(async () =>
      screen.getByRole("button", { name: "Gerar minha senha" }).click(),
    );

    expect(
      (await onScreen()).getByRole("img", { name: /QR code/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Abrir neste aparelho" }),
    ).toHaveAttribute("href", "http://localhost/s/segredo");

    act(() => jest.advanceTimersByTime(44_000));
    expect(screen.getAllByText("A012")).not.toHaveLength(0);
    act(() => jest.advanceTimersByTime(1000));
    expect(screen.queryByText("A012")).not.toBeInTheDocument();
    jest.useRealTimers();
  });
});
