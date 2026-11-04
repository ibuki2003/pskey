import React from "react";
import { NativeAppEventEmitter, NativeModules, Platform } from "react-native";

const { ActivityScreen } = NativeModules;

export function closeShare() {
  ActivityScreen.closeShare();
}

export function useActivityActive(screen: "pskey" | "pskeyShare") {
  const [active, setActive] = React.useState(Platform.OS !== "android");
  React.useEffect(() => {
    if (Platform.OS !== "android") return;
    let changed = false;
    let disposed = false;
    const listener = NativeAppEventEmitter.addListener(
      "onActiveScreen",
      (current: string | null) => {
        changed = true;
        setActive(current === screen);
      }
    );
    ActivityScreen.getActiveScreen().then((current: string | null) => {
      if (!disposed && !changed) setActive(current === screen);
    });
    return () => {
      disposed = true;
      listener.remove();
    };
  }, [screen]);
  return active;
}
