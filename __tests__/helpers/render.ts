import React, { ReactElement } from "react";
import { ReactTestRenderer, act, create } from "react-test-renderer";
import { afterEach, beforeEach, jest } from "@jest/globals";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const mounted = new Set<ReactTestRenderer>();

beforeEach(() => {
  const report = console.error.bind(console);
  jest.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
    // React 19 deprecates this existing test dependency; keep other errors visible.
    if (String(args[0]).startsWith("react-test-renderer is deprecated."))
      return;
    report(...args);
  });
});

afterEach(async () => {
  await act(async () => {
    for (const renderer of mounted) renderer.unmount();
  });
  mounted.clear();
  jest.restoreAllMocks();
});

export async function render(element: ReactElement) {
  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(element);
  });
  mounted.add(renderer);
  return renderer;
}

export async function renderHook<T>(useHook: () => T) {
  let current!: T;
  function Probe() {
    current = useHook();
    return null;
  }
  const renderer = await render(React.createElement(Probe));
  return {
    get current() {
      return current;
    },
    async rerender() {
      await act(async () => renderer.update(React.createElement(Probe)));
    },
  };
}

export function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}
