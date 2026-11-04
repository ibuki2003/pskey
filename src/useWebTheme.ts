import React from "react";
import { Platform } from "react-native";
import { setBackgroundColor } from "@/background";
import { MKTheme, opaqueBackground } from "@/theme";
import lightOrDarkColor from "@check-light-or-dark/color";

export function useWebTheme(cached: MKTheme | undefined, active: boolean) {
  const [sourceTheme, setTheme] = React.useState<MKTheme>({
    background: "#fff",
    foreground: "#000",
  });
  const theme = React.useMemo(
    () => ({
      ...sourceTheme,
      background: opaqueBackground(sourceTheme.background),
    }),
    [sourceTheme]
  );
  const isLight = lightOrDarkColor(theme.background) === "light";

  React.useEffect(() => {
    setTheme(cached ?? { background: "#fff", foreground: "#000" });
  }, [cached]);

  React.useEffect(() => {
    if (active && Platform.OS === "android") {
      setBackgroundColor(theme.background, isLight);
    }
  }, [active, theme.background, isLight]);

  return { theme, isLight, setTheme };
}
