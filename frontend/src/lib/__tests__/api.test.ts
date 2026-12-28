import { api, ApiError } from "../api";

const answer = (status: number, body: unknown) =>
  ({
    ok: status < 400,
    status,
    json: () => Promise.resolve(body),
  }) as Response;

const fetchMock = jest.fn();
global.fetch = fetchMock;

const failure = (path = "/x") =>
  api(path).then(
    () => {
      throw new Error("deveria falhar");
    },
    (error: ApiError) => error,
  );

describe("api", () => {
  beforeEach(() => fetchMock.mockReset());

  it("manda o token e abre o envelope da resposta", async () => {
    fetchMock.mockResolvedValue(answer(200, { success: true, data: { a: 1 } }));

    await expect(
      api("/x", { method: "POST", token: "t", body: { version: 0 } }),
    ).resolves.toEqual({ a: 1 });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/x$/);
    expect(init.headers.Authorization).toBe("Bearer t");
    expect(init.body).toBe('{"version":0}');
  });

  it("guarda o status e o código do erro", async () => {
    fetchMock.mockResolvedValue(
      answer(409, { message: "Ninguém na fila", code: "QUEUE_EMPTY" }),
    );

    expect(await failure()).toMatchObject({
      status: 409,
      code: "QUEUE_EMPTY",
      message: "Ninguém na fila",
    });
  });

  it("junta as mensagens da validação", async () => {
    fetchMock.mockResolvedValue(answer(400, { message: ["Um.", "Dois."] }));
    expect((await failure()).message).toBe("Um. Dois.");
  });

  it("status 0 quando a rede cai ou a resposta chega pela metade", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Load failed"));
    expect((await failure()).status).toBe(0);

    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: () => Promise.reject(new SyntaxError()),
    });
    expect((await failure()).status).toBe(0);
  });

  it("desiste de uma ação que passa do tempo", async () => {
    fetchMock.mockImplementation(
      (_url, { signal }: RequestInit) =>
        new Promise((_, reject) =>
          signal?.addEventListener("abort", () => reject(signal.reason)),
        ),
    );

    await expect(
      api("/x", { method: "POST", timeout: 20 }),
    ).rejects.toMatchObject({ status: 0 });
  });
});
