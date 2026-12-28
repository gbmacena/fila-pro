import { counter, staffState } from "@/test/fixtures";
import { mergeCounter, mergeStaffState } from "../staff-state";

describe("mergeStaffState", () => {
  it("aviso lido antes da minha ação não apaga o resultado dela", () => {
    const mine = counter(1, { version: 3, code: "A006" });
    const known = staffState([mine, counter(2, { version: 5 })], ["A007"]);
    const late = staffState(
      [counter(1, { version: 2, code: "A005" }), counter(2, { version: 6 })],
      ["A006", "A007"],
    );

    const merged = mergeStaffState(known, late);

    expect(merged.counters[0]).toEqual(mine);
    expect(merged.counters[1].version).toBe(6);
    // Quem já está no balcão não volta a aparecer na fila.
    expect(merged.next.map(({ code }) => code)).toEqual(["A007"]);
    expect(merged.total).toBe(1);
  });

  it("a presença é sempre a que acabou de chegar", () => {
    const merged = mergeStaffState(
      staffState([counter(1, { version: 3 })]),
      staffState([counter(1, { version: 2, inUse: true })]),
    );
    expect(merged.counters[0]).toMatchObject({ version: 3, inUse: true });
  });

  it("com a mesma versão vale o que acabou de chegar", () => {
    const merged = mergeStaffState(
      staffState([counter(1, { version: 2 })]),
      staffState([counter(1, { version: 2, active: false })]),
    );
    expect(merged.counters[0].active).toBe(false);
  });
});

describe("mergeCounter", () => {
  it("troca só o balcão da ação e tira a senha chamada da fila", () => {
    const state = staffState([counter(1), counter(2)], ["A001", "A002"]);
    const merged = mergeCounter(
      state,
      counter(2, { version: 1, code: "A001" }),
    );

    expect(merged.counters.map(({ current }) => current?.code)).toEqual([
      undefined,
      "A001",
    ]);
    expect(merged.next.map(({ code }) => code)).toEqual(["A002"]);
  });

  it("resposta atrasada não desfaz uma versão mais nova", () => {
    const state = staffState([counter(1, { version: 4, code: "A009" })]);
    expect(
      mergeCounter(state, counter(1, { version: 3 })).counters[0].version,
    ).toBe(4);
  });

  it("balcão novo entra na ordem", () => {
    const merged = mergeCounter(staffState([counter(1)]), counter(2));
    expect(merged.counters.map(({ number }) => number)).toEqual([1, 2]);
  });
});
