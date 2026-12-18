import { fireEvent, render, screen } from "@testing-library/react-native";
import { mapEvents } from "@/test-utils/maplibreMock";
import { SuggestServiceForm } from "../SuggestServiceForm";

const here = { lat: -22.5446, lng: -44.1714 };

describe("SuggestServiceForm (indicar um estabelecimento)", () => {
  it("valida antes de enviar: tipo e nome obrigatórios", async () => {
    const onSubmit = jest.fn();
    await render(<SuggestServiceForm start={here} onSubmit={onSubmit} />);
    await fireEvent.press(screen.getByRole("button", { name: "Enviar indicação" }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText("Escolha o tipo do estabelecimento")).toBeOnTheScreen();
    expect(screen.getByText("Informe o nome (de 2 a 80 caracteres)")).toBeOnTheScreen();
  });

  it("envia tipo, nome, endereço, telefone e o ponto ajustado no mapa", async () => {
    const onSubmit = jest.fn();
    await render(<SuggestServiceForm start={here} onSubmit={onSubmit} />);
    await fireEvent.press(screen.getByRole("button", { name: "Veterinária" }));
    await fireEvent.changeText(screen.getByLabelText("Nome do estabelecimento"), "Clínica Amigo Fiel");
    await fireEvent.changeText(screen.getByLabelText("Endereço (opcional)"), "Rua A, 10 - Centro");
    await fireEvent.changeText(screen.getByLabelText("Telefone (opcional)"), "(24) 3333-0000");
    await fireEvent.press(screen.getByTestId("pin-picker-map"), mapEvents.at(-22.55, -44.18));
    await fireEvent.press(screen.getByRole("button", { name: "Enviar indicação" }));
    expect(onSubmit).toHaveBeenCalledWith({
      kind: "vet",
      name: "Clínica Amigo Fiel",
      lat: -22.55,
      lng: -44.18,
      address: "Rua A, 10 - Centro",
      phone: "(24) 3333-0000",
    });
  });

  it("mostra o erro do servidor e trava o botão enquanto envia", async () => {
    await render(<SuggestServiceForm start={here} onSubmit={jest.fn()} loading serverError="Sem conexão" />);
    expect(screen.getByText("Sem conexão")).toBeOnTheScreen();
    expect(screen.getByTestId("button-loading")).toBeOnTheScreen();
  });
});
