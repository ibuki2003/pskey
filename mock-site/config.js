export function demoConfig(env = {}) {
  return {
    origin: new URL(env.VITE_DEMO_ORIGIN || "https://pskey-demo.fuwa.dev")
      .origin,
    username: env.VITE_DEMO_USERNAME || "reviewer",
    password: env.VITE_DEMO_PASSWORD || "demo",
    vapidPublicKey:
      env.VITE_DEMO_VAPID_PUBLIC_KEY ||
      "BNvgVwAvwaFfs3QTBrox5b2rpKTjbRa1YL1W4dlL5StJSe6x26EE4ZgWmZgh6OQ1TLqLQc9d2rZbnrDPc1v4lfM",
  };
}

export function serverMetadata(config) {
  return {
    name: "Pskey Demo",
    iconUrl: new URL("/icon.svg", config.origin).href,
    swPublickey: config.vapidPublicKey,
  };
}
