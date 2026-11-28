import { Text } from "react-native";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { PressableBox } from "../PressableBox";

describe("PressableBox (Pressable com estilo por estado, sempre como objeto)", () => {
  const styleFor = ({ pressed, hovered }: { pressed: boolean; hovered: boolean }) => ({
    flexDirection: "row" as const,
    backgroundColor: pressed ? "red" : hovered ? "blue" : "white",
  });

  it("entrega ao Pressable um estilo fixo (objeto), nunca uma função", async () => {
    await render(
      <PressableBox testID="box" accessibilityRole="button" onPress={() => {}} style={styleFor}>
        <Text>ok</Text>
      </PressableBox>,
    );
    const box = screen.getByTestId("box");
    expect(typeof box.props.style).not.toBe("function");
    expect(box).toHaveStyle({ flexDirection: "row", backgroundColor: "white" });
  });

  it("muda o estilo enquanto pressionado e chama os handlers de quem usa", async () => {
    const onPress = jest.fn();
    const onPressIn = jest.fn();
    const onPressOut = jest.fn();
    await render(
      <PressableBox testID="box" onPress={onPress} onPressIn={onPressIn} onPressOut={onPressOut} style={styleFor}>
        <Text>ok</Text>
      </PressableBox>,
    );
    const box = screen.getByTestId("box");
    await fireEvent(box, "pressIn");
    expect(screen.getByTestId("box")).toHaveStyle({ backgroundColor: "red" });
    await fireEvent(box, "pressOut");
    expect(screen.getByTestId("box")).toHaveStyle({ backgroundColor: "white" });
    await fireEvent.press(box);
    expect(onPressIn).toHaveBeenCalled();
    expect(onPressOut).toHaveBeenCalled();
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("muda o estilo com o mouse em cima (web)", async () => {
    await render(
      <PressableBox testID="box" onPress={() => {}} style={styleFor}>
        <Text>ok</Text>
      </PressableBox>,
    );
    await fireEvent(screen.getByTestId("box"), "hoverIn");
    expect(screen.getByTestId("box")).toHaveStyle({ backgroundColor: "blue" });
    await fireEvent(screen.getByTestId("box"), "hoverOut");
    expect(screen.getByTestId("box")).toHaveStyle({ backgroundColor: "white" });
  });

  it("aceita estilo comum (objeto) e repassa as outras props", async () => {
    await render(
      <PressableBox testID="box" accessibilityLabel="Abrir" disabled onPress={() => {}} style={{ minHeight: 44 }}>
        <Text>ok</Text>
      </PressableBox>,
    );
    expect(screen.getByLabelText("Abrir")).toHaveStyle({ minHeight: 44 });
    expect(screen.getByTestId("box").props.accessibilityState).toMatchObject({ disabled: true });
  });
});
