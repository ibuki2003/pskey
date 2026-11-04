export const STATE_KEY = "pskey-demo-state";

export function initialState() {
  return {
    dark: false,
    notes: [
      {
        id: "welcome",
        name: "Koharu",
        username: "koharu",
        avatar: "🌿",
        text: "Hello!",
        time: Date.now() - 180000,
        reactions: {},
        saved: false,
        replies: [],
      },
      {
        id: "photo",
        name: "Sora",
        username: "sora",
        avatar: "☁️",
        text: "Coffee break.",
        image: "/sample.svg",
        time: Date.now() - 900000,
        reactions: {},
        saved: false,
        replies: [],
      },
      {
        id: "hello",
        name: "Pskey",
        username: "pskey",
        avatar: "🗝️",
        text: "Sample note.",
        time: Date.now() - 3600000,
        reactions: {},
        saved: false,
        replies: [],
      },
    ],
  };
}

export function createNote(text, image, account) {
  if (!text.trim() && !image) throw new Error("Add text or an image.");
  return {
    id: crypto.randomUUID(),
    name: account.name,
    username: account.username,
    avatar: "🐣",
    text: text.trim(),
    image,
    time: Date.now(),
    reactions: {},
    saved: false,
    replies: [],
    own: true,
  };
}

export function toggleReaction(note, emoji) {
  note.reactions[emoji] = !note.reactions[emoji];
}

export function escapeHtml(value) {
  return String(value).replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ]
  );
}
