import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ticketService } from "@/services/tickets";
import QueueEntry from "../page";

jest.mock("@/services/tickets", () => ({
  ticketService: { createTicket: jest.fn() },
}));

const createTicket = jest.mocked(ticketService.createTicket);

const takeTicket = async () => {
  render(<QueueEntry />);
  await userEvent.click(
    screen.getByRole("button", { name: "Gerar minha senha" }),
  );
};

describe("Entrada na fila", () => {
  beforeEach(() => localStorage.setItem("token", "t"));

  it("mostra a senha, a posição e a espera", async () => {
    createTicket.mockResolvedValue({
      code: "A012",
      priority: false,
      position: 4,
      estimatedWait: 6,
    });
    await takeTicket();

    expect(await screen.findByText("A012")).toBeInTheDocument();
    expect(screen.getByText("6 minutos")).toBeInTheDocument();
  });

  it("sem a posição, mostra só a senha", async () => {
    createTicket.mockResolvedValue({
      code: "A012",
      priority: false,
      position: null,
      estimatedWait: null,
    });
    await takeTicket();

    expect(await screen.findByText("A012")).toBeInTheDocument();
    expect(screen.queryByText("Posição na fila")).not.toBeInTheDocument();
  });

  it("tira senha preferencial", async () => {
    createTicket.mockResolvedValue({
      code: "P003",
      priority: true,
      position: 2,
      estimatedWait: 3,
    });
    render(<QueueEntry />);
    await userEvent.click(
      screen.getByRole("button", { name: "Senha preferencial" }),
    );

    expect(createTicket).toHaveBeenLastCalledWith("t", true);
    expect(
      await screen.findByText("Sua senha preferencial"),
    ).toBeInTheDocument();
  });
});
