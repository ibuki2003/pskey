import React from "react";
import { processColor } from "react-native";

export interface MKTheme {
  background: string;
  foreground: string;
}

export function opaqueBackground(background: string): string {
  const color = processColor(background);
  if (typeof color !== "number" || color >>> 24 === 255) {
    return background;
  }
  return `rgb(${(color >>> 16) & 255}, ${(color >>> 8) & 255}, ${color & 255})`;
}

const ThemeContext = React.createContext<MKTheme>({
  background: "white",
  foreground: "black",
});

const useTheme = () => React.useContext(ThemeContext);
const ThemeProvider: React.FC<{ value: MKTheme; children: React.ReactNode }> = (
  props
) => (
  <ThemeContext.Provider value={props.value}>
    {props.children}
  </ThemeContext.Provider>
);

export { useTheme, ThemeProvider };
