import { act, renderHook } from "@testing-library/react-native";
import { useCountdown } from "../useCountdown";

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe("useCountdown", () => {
  it("conta os segundos que faltam e, no zero, para de renderizar a tela a cada segundo", async () => {
    let renders = 0;
    const { result } = await renderHook(() => {
      renders++;
      return useCountdown(3);
    });
    expect(result.current.left).toBe(0);

    await act(async () => result.current.start());
    expect(result.current.left).toBe(3);

    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(result.current.left).toBe(2);

    await act(async () => {
      jest.advanceTimersByTime(3000);
    });
    expect(result.current.left).toBe(0);

    const atZero = renders;
    await act(async () => {
      jest.advanceTimersByTime(10_000);
    });
    expect(renders).toBe(atZero);
  });
});
