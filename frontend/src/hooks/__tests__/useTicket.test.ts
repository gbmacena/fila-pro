import { renderHook, act } from "@testing-library/react";
import { ticketService } from "@/services/tickets";
import { useTicket } from "../useTicket";

jest.mock("@/services/tickets", () => ({
  ticketService: { createTicket: jest.fn() },
}));

const createTicket = jest.mocked(ticketService.createTicket);
const ticket = {
  code: "A012",
  priority: false,
  publicToken: "segredo",
  position: 4,
  estimatedWait: 6,
};

describe("useTicket", () => {
  it("gera a senha na conta da aba, mesmo com outra no navegador", async () => {
    localStorage.setItem("token", "outra-conta");
    createTicket.mockResolvedValue(ticket);
    const { result } = renderHook(() => useTicket("t"));

    await act(() => result.current.createTicket());

    expect(createTicket).toHaveBeenCalledWith("t", false);
    expect(result.current.ticket).toEqual(ticket);
  });

  it("reset limpa a senha", async () => {
    createTicket.mockResolvedValue(ticket);
    const { result } = renderHook(() => useTicket("t"));
    await act(() => result.current.createTicket());

    act(() => result.current.reset());

    expect(result.current.ticket).toBeNull();
    expect(result.current.error).toBeNull();
  });
});
