import {
  arrangeCalls,
  CALL_HIGHLIGHT_MS,
  type PanelCall,
  trackCalls,
} from "../panel-calls";

const call = (code: string, counter: number, callCount = 1): PanelCall => ({
  code,
  counter,
  callCount,
});
const codes = (calls: PanelCall[]) => calls.map(({ code }) => code);

describe("chamadas da tela pública", () => {
  const opened = trackCalls(null, [], 0);

  it("o que já estava na tela ao abrir não é destaque", () => {
    const calls = [call("A006", 2), call("A005", 1)];
    const view = arrangeCalls(calls, trackCalls(null, calls, 100), 100);

    expect(view.isCalling).toBe(false);
    expect(codes(view.large)).toEqual(["A006"]);
    expect(codes(view.small)).toEqual(["A005"]);
  });

  it("dois balcões juntos dividem o destaque, e cada um termina na sua hora", () => {
    const first = [call("A005", 2)];
    const both = [call("A006", 1), ...first];
    const times = trackCalls(trackCalls(opened, first, 0), both, 3000);

    const during = arrangeCalls(both, times, 3000);
    expect(codes(during.large)).toEqual(["A006", "A005"]);
    expect(during.nextChange).toBe(CALL_HIGHLIGHT_MS);

    const later = arrangeCalls(both, times, CALL_HIGHLIGHT_MS);
    expect(codes(later.large)).toEqual(["A006"]);
    expect(codes(later.small)).toEqual(["A005"]);
    expect(later.isCalling).toBe(true);

    expect(arrangeCalls(both, times, 3000 + CALL_HIGHLIGHT_MS).isCalling).toBe(
      false,
    );
  });

  it("um aviso repetido não estica o destaque", () => {
    const calls = [call("A005", 1)];
    const times = trackCalls(trackCalls(opened, calls, 0), calls, 5000);
    expect(arrangeCalls(calls, times, CALL_HIGHLIGHT_MS).isCalling).toBe(false);
  });

  it("chamar de novo destaca a mesma senha", () => {
    const times = trackCalls(null, [call("A005", 1)], 0);
    const again = [call("A005", 1, 2)];
    expect(
      arrangeCalls(again, trackCalls(times, again, 9000), 9000).isCalling,
    ).toBe(true);
  });

  it("acima de quatro, ninguém some: os demais ficam marcados embaixo", () => {
    const calls = [6, 5, 4, 3, 2, 1].map((n) => call(`A00${n}`, n));
    const view = arrangeCalls(calls, trackCalls(opened, calls, 0), 0);

    expect(codes(view.large)).toEqual(["A003", "A004", "A005", "A006"]);
    expect(view.small).toEqual([
      { ...call("A001", 1), isNew: true },
      { ...call("A002", 2), isNew: true },
    ]);
  });
});
