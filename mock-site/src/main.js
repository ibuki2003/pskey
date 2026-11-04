import {
  STATE_KEY,
  createNote,
  escapeHtml as h,
  initialState,
  toggleReaction,
} from "./model.js";
import "./style.css";

const app = document.querySelector("#app");
const config = __DEMO_CONFIG__;
function loadStored(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || "null");
  } catch {
    localStorage.removeItem(key);
    return null;
  }
}
let state = loadStored(STATE_KEY) || initialState();
for (const sample of initialState().notes) {
  const stored = state.notes.find((note) => note.id === sample.id && !note.own);
  if (stored) {
    stored.name = sample.name;
    stored.text = sample.text;
  }
}
let account = loadStored("account");
let attachment = null;
let replyTo = null;
let filter = "home";
let toastTimer;

function toast(text) {
  document.querySelector(".toast")?.remove();
  const el = document.createElement("div");
  el.className = "toast";
  el.role = "status";
  el.textContent = text;
  document.body.append(el);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.remove(), 4000);
}

function persist() {
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(state));
    return true;
  } catch {
    toast("Storage full. Remove some images or notes.");
    return false;
  }
}

function applyTheme() {
  document.documentElement.dataset.theme = state.dark ? "dark" : "light";
  document.querySelector('meta[name="theme-color"]').content = state.dark
    ? "#1d241e"
    : "#f4f6f0";
}

const customStyle = document.createElement("style");
customStyle.textContent = localStorage.getItem("customCss") || "";
document.head.append(customStyle);
// Pskeyの絵文字キャッシュ更新操作と同じストアを用意する。
const db = indexedDB.open("keyval-store", 1);
db.onupgradeneeded = () => db.result.createObjectStore("keyval");
db.onsuccess = () => db.result.close();

function noteMarkup(note) {
  return `<article class="note" data-id="${h(note.id)}">
    <div class="avatar">${h(note.avatar)}</div>
    <div class="note-content">
      <div class="note-heading"><strong>${h(note.name)}</strong><span>@${h(note.username)}</span><time>${new Date(note.time).toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit" })}</time></div>
      <p>${h(note.text)}</p>
      ${note.image ? `<button class="image-button" data-action="image" aria-label="Expand image"><img class="pswp__img note-image" src="${h(note.image)}" alt="Attached image" /></button>` : ""}
      <div class="reactions">${["💚", "👍", "🎉"].map((emoji) => `<button data-action="react" data-emoji="${emoji}" class="reaction ${note.reactions[emoji] ? "active" : ""}" aria-pressed="${!!note.reactions[emoji]}">${emoji}${note.reactions[emoji] ? " 1" : ""}</button>`).join("")}</div>
      <div class="note-actions">
        <button data-action="reply">Reply${note.replies.length ? ` ${note.replies.length}` : ""}</button>
        <button data-action="save" aria-pressed="${note.saved}">${note.saved ? "★ Saved" : "☆ Save"}</button>
        <button data-action="share">Share</button>
        ${note.own ? '<button data-action="delete" class="danger">Delete</button>' : ""}
      </div>
      ${note.replies.map((reply) => `<div class="reply"><strong>🐣 ${h(reply.name)}</strong><p>${h(reply.text)}</p>${reply.image ? `<button class="image-button" data-action="image" aria-label="Expand image"><img class="pswp__img note-image" src="${h(reply.image)}" alt="Attached image" /></button>` : ""}</div>`).join("")}
    </div>
  </article>`;
}

function render() {
  applyTheme();
  if (!account) {
    app.innerHTML = `<main class="login">
      <div class="brand"><img src="/icon.svg" alt="" /><span>Pskey Demo</span></div>
      <section class="login-card">
        <h1>Log in</h1>
        <form id="login-form">
          <label>Username<input name="username" value="${h(config.username)}" required maxlength="32" pattern="[a-zA-Z0-9_]+" autocomplete="username" autocapitalize="none" /></label>
          <label>Password<input name="password" value="${h(config.password)}" type="password" required autocomplete="current-password" /></label>
          <p class="hint">Any credentials work. Do not use your real password.</p>
          <button class="primary" type="submit">Log in</button>
        </form>
      </section>
      <p class="login-footer">Posts are stored on this device only.</p>
    </main>`;
    document.querySelector("#login-form").onsubmit = (event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      account = {
        username: data.get("username"),
        name: data.get("username"),
        token: "pskey-demo-token",
      };
      localStorage.setItem("account", JSON.stringify(account));
      if (location.pathname !== "/share") history.replaceState(null, "", "/");
      render();
    };
    return;
  }

  const notifications = location.pathname === "/my/notifications";
  const sharing = location.pathname === "/share";
  const notes = state.notes.filter((note) => filter !== "saved" || note.saved);
  app.innerHTML = `<div class="shell">
    <header class="site-header"><a class="brand" href="/"><img src="/icon.svg" alt="" /><span>Pskey Demo</span></a><button id="theme" class="round" aria-label="Toggle theme">${state.dark ? "☀️" : "🌙"}</button></header>
    <div class="workspace">
      <aside class="sidebar">
        <div class="profile"><div class="avatar large">🐣</div><strong>${h(account.name)}</strong><span>@${h(account.username)}</span></div>
        <nav>
          <button data-nav="home" class="${!sharing && !notifications && filter === "home" ? "selected" : ""}"><span>Home</span></button>
          <button data-nav="notifications" class="${notifications ? "selected" : ""}"><span>Notifications</span></button>
          <button data-nav="saved" class="${!sharing && !notifications && filter === "saved" ? "selected" : ""}"><span>Saved</span></button>
        </nav>
        <button id="logout" class="logout">Log out</button>
      </aside>
      <main class="timeline">
        <header class="timeline-heading"><h1>${sharing ? "Share" : notifications ? "Notifications" : filter === "saved" ? "Saved" : "Home"}</h1></header>
        ${
          notifications
            ? `<section class="empty"><p>No notifications. This mock does not send push notifications.</p></section>`
            : `
        <form id="compose" class="composer">
          <div class="compose-top"><span class="avatar">🐣</span><label class="sr-only" for="note-text">Note</label><textarea id="note-text" data-testid="post-form-text" placeholder="What's happening?" maxlength="3000">${sharing ? h(new URLSearchParams(location.search).get("text") || "") : ""}</textarea></div>
          <div id="reply-target" hidden><span></span><button type="button" id="cancel-reply" aria-label="Cancel reply">×</button></div>
          <div id="attachment" hidden></div>
          <div class="compose-bottom"><label class="attach" title="Attach image">Attach image<input type="file" id="file" accept="image/*" hidden /></label><button class="primary" type="submit">Post</button></div>
        </form>
        ${sharing ? "" : `<section aria-label="Notes">${notes.length ? notes.map(noteMarkup).join("") : '<div class="empty">No notes.</div>'}</section>`}`
        }
      </main>
    </div>
  </div>`;
  document.querySelector("#theme").onclick = () => {
    state.dark = !state.dark;
    persist();
    applyTheme();
    document.querySelector("#theme").textContent = state.dark ? "☀️" : "🌙";
  };
  document.querySelector("#logout").onclick = () => {
    localStorage.removeItem("account");
    account = null;
    attachment = null;
    replyTo = null;
    render();
  };
  document.querySelectorAll("[data-nav]").forEach((button) => {
    button.onclick = () => {
      filter = button.dataset.nav === "saved" ? "saved" : "home";
      attachment = null;
      replyTo = null;
      history.pushState(
        null,
        "",
        button.dataset.nav === "notifications" ? "/my/notifications" : "/"
      );
      render();
    };
  });
  if (notifications) return;
  function attachImage(file) {
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast("Select an image.");
    if (file.size > 2 * 1024 * 1024)
      return toast("Select an image under 2 MB.");
    const reader = new FileReader();
    reader.onload = () => {
      attachment = reader.result;
      const container = document.querySelector("#attachment");
      container.hidden = false;
      container.innerHTML = `<img src="${h(attachment)}" alt="Attachment preview" /><button type="button" id="remove-image">Remove image</button>`;
      document.querySelector("#remove-image").onclick = () => {
        attachment = null;
        container.hidden = true;
        document.querySelector("#file").value = "";
      };
    };
    reader.readAsDataURL(file);
  }
  document.querySelector("#file").onchange = (event) =>
    attachImage(event.target.files[0]);
  document.querySelector("#note-text").onpaste = (event) => {
    const file = Array.from(event.clipboardData?.files || []).find((file) =>
      file.type.startsWith("image/")
    );
    if (!file) return;
    event.preventDefault();
    attachImage(file);
  };
  document.querySelector("#cancel-reply").onclick = () => {
    replyTo = null;
    document.querySelector("#reply-target").hidden = true;
  };
  document.querySelector("#compose").onsubmit = (event) => {
    event.preventDefault();
    try {
      const note = createNote(
        document.querySelector("#note-text").value,
        attachment,
        account
      );
      const previous = structuredClone(state);
      if (replyTo)
        state.notes.find((item) => item.id === replyTo).replies.push(note);
      else state.notes.unshift(note);
      if (!persist()) {
        state = previous;
        return;
      }
      attachment = null;
      replyTo = null;
      if (sharing) history.replaceState(null, "", "/");
      render();
      toast("Posted.");
    } catch (error) {
      toast(error.message);
    }
  };
}

app.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const article = button.closest("[data-id]");
  const note = state.notes.find((item) => item.id === article.dataset.id);
  switch (button.dataset.action) {
    case "react":
      toggleReaction(note, button.dataset.emoji);
      button.classList.toggle("active", !!note.reactions[button.dataset.emoji]);
      button.setAttribute(
        "aria-pressed",
        !!note.reactions[button.dataset.emoji]
      );
      button.textContent =
        button.dataset.emoji +
        (note.reactions[button.dataset.emoji] ? " 1" : "");
      persist();
      break;
    case "save":
      note.saved = !note.saved;
      button.textContent = note.saved ? "★ Saved" : "☆ Save";
      button.setAttribute("aria-pressed", note.saved);
      persist();
      if (filter === "saved") article.remove();
      break;
    case "reply":
      replyTo = note.id;
      document.querySelector("#reply-target").hidden = false;
      document.querySelector("#reply-target span").textContent =
        `Replying to @${note.username}`;
      document
        .querySelector("#compose")
        .scrollIntoView({ behavior: "smooth", block: "center" });
      document.querySelector("#note-text").focus();
      break;
    case "delete":
      if (!confirm("Delete this note?")) return;
      state.notes = state.notes.filter((item) => item.id !== note.id);
      if (replyTo === note.id) {
        replyTo = null;
        document.querySelector("#reply-target").hidden = true;
      }
      persist();
      article.remove();
      break;
    case "share":
      try {
        if (navigator.share)
          await navigator.share({
            title: "Pskey Demo",
            text: note.text,
            url: `${config.origin}/notes/${encodeURIComponent(note.id)}`,
          });
        else {
          await navigator.clipboard.writeText(note.text);
          toast("Copied.");
        }
      } catch (error) {
        if (error.name !== "AbortError") toast("Could not share.");
      }
      break;
    case "image": {
      const dialog = document.createElement("dialog");
      dialog.className = "image-dialog";
      dialog.innerHTML = `<button aria-label="Close" autofocus>Close ×</button><img class="pswp__img" src="${h(button.querySelector("img").getAttribute("src"))}" alt="Expanded image" />`;
      document.body.append(dialog);
      dialog.querySelector("button").onclick = () => dialog.close();
      dialog.onclose = () => dialog.remove();
      dialog.showModal();
      break;
    }
  }
});
window.addEventListener("popstate", () => {
  replyTo = null;
  attachment = null;
  render();
});
render();
