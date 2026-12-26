(() => {
  const key = "blstats-theme";
  const media = matchMedia("(prefers-color-scheme: dark)");
  const allowed = ["light", "dark", "system"];
  const settings = document.querySelector(".theme-settings");
  const buttons = settings ? [...settings.querySelectorAll("[data-theme-option]")] : [];
  function read() {
    try { const saved = localStorage.getItem(key); return allowed.includes(saved) ? saved : "system"; }
    catch { return "system"; }
  }
  let preference = read();
  function apply() {
    document.documentElement.dataset.theme = preference === "system" ? (media.matches ? "dark" : "light") : preference;
    for (const button of buttons) button.setAttribute("aria-pressed", String(button.dataset.themeOption === preference));
  }
  apply();
  if (settings) {
    settings.hidden = false;
    for (const button of buttons) button.addEventListener("click", () => {
      preference = button.dataset.themeOption;
      try { localStorage.setItem(key, preference); } catch {}
      apply();
      settings.open = false;
      settings.querySelector("summary").focus();
    });
    document.addEventListener("click", event => {
      if (settings.open && !settings.contains(event.target)) settings.open = false;
    });
    settings.addEventListener("keydown", event => {
      if (event.key === "Escape" && settings.open) {
        event.preventDefault();
        settings.open = false;
        settings.querySelector("summary").focus();
      }
    });
  }
  media.addEventListener("change", () => { if (preference === "system") apply(); });
  window.addEventListener("storage", event => { if (event.key === key || event.key === null) { preference = read(); apply(); } });
})();
