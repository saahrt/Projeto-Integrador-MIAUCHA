import { useState } from "react";
import { Pressable, type GestureResponderEvent, type MouseEvent, type PressableProps, type StyleProp, type ViewStyle } from "react-native";

export type PressState = { pressed: boolean; hovered: boolean };

type Props = Omit<PressableProps, "style"> & {
  style?: StyleProp<ViewStyle> | ((state: PressState) => StyleProp<ViewStyle>);
};

/**
 * `Pressable` com estilo por estado (pressionado, mouse em cima). No aparelho, o NativeWind 4 descarta o
 * `style` em forma de função do `Pressable` (as abas ficavam espremidas, o botão sumia e a caixa de
 * seleção caía em cima do texto). Aqui o estado fica num `useState` e o Pressable recebe sempre um objeto.
 */
export function PressableBox({ style, onPressIn, onPressOut, onHoverIn, onHoverOut, ...props }: Props) {
  const [pressed, setPressed] = useState(false);
  const [hovered, setHovered] = useState(false);
  const resolved = typeof style === "function" ? style({ pressed, hovered }) : style;

  return (
    <Pressable
      {...props}
      style={resolved}
      onPressIn={(e: GestureResponderEvent) => {
        setPressed(true);
        onPressIn?.(e);
      }}
      onPressOut={(e: GestureResponderEvent) => {
        setPressed(false);
        onPressOut?.(e);
      }}
      onHoverIn={(e: MouseEvent) => {
        setHovered(true);
        onHoverIn?.(e);
      }}
      onHoverOut={(e: MouseEvent) => {
        setHovered(false);
        onHoverOut?.(e);
      }}
    />
  );
}
