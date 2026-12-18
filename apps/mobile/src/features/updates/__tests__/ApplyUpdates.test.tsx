import { render, screen } from "@testing-library/react-native";
import { ApplyUpdates } from "../ApplyUpdates";

type State = { isUpdatePending: boolean };
const hookWith = (state: State) => () => state;

describe("ApplyUpdates (aplica o EAS Update assim que termina de baixar)", () => {
  it("sem atualização baixada: não mostra nada e não reinicia", async () => {
    const reload = jest.fn(async () => {});
    await render(<ApplyUpdates enabled useUpdatesState={hookWith({ isUpdatePending: false })} reload={reload} />);
    expect(screen.queryByText("Atualizando o Miaucha...")).toBeNull();
    expect(reload).not.toHaveBeenCalled();
  });

  it("atualização baixada: avisa e reinicia o app uma vez só (o APK novo não abre mais no código antigo)", async () => {
    const reload = jest.fn(() => new Promise<void>(() => {})); // o app reinicia: a promessa não volta
    const state = { isUpdatePending: true };
    await render(<ApplyUpdates enabled useUpdatesState={() => state} reload={reload} />);
    expect(screen.getByText("Atualizando o Miaucha...")).toBeOnTheScreen();
    expect(reload).toHaveBeenCalledTimes(1);
    await screen.rerender(<ApplyUpdates enabled useUpdatesState={() => ({ ...state })} reload={reload} />);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("em desenvolvimento ou com o EAS Update desligado: não faz nada", async () => {
    const reload = jest.fn(async () => {});
    await render(<ApplyUpdates enabled={false} useUpdatesState={hookWith({ isUpdatePending: true })} reload={reload} />);
    expect(reload).not.toHaveBeenCalled();
    expect(screen.queryByText("Atualizando o Miaucha...")).toBeNull();
  });

  it("se o reinício falhar, some o aviso e o app segue (a atualização entra na próxima abertura)", async () => {
    const reload = jest.fn(async () => {
      throw new Error("sem runtime");
    });
    await render(<ApplyUpdates enabled useUpdatesState={hookWith({ isUpdatePending: true })} reload={reload} />);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Atualizando o Miaucha...")).toBeNull();
  });
});
