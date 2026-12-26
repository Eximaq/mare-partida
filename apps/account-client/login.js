/* Public account entry only. Gameplay is hosted at /game, never in this form. */
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  let mode = "login",
    working = false;
  const params = new URL(location.href).searchParams;
  const referralKey = "mare-signup-referral";
  const validReferral = value => /^[a-f0-9]{32}$/.test(value || "");
  const openedReferral = params.get("ref");
  let referral = validReferral(openedReferral) ? openedReferral : null;
  try {
    if (referral) sessionStorage.setItem(referralKey, referral);
    else {
      const saved = sessionStorage.getItem(referralKey);
      if (validReferral(saved)) referral = saved;
    }
  } catch { /* The current URL still works when storage is unavailable. */ }
  const messages = {
    authentication_failed:
      "Não foi possível entrar. Confira a senha e a confirmação do e-mail.",
    rate_limited: "Muitas tentativas. Aguarde antes de tentar novamente.",
    csrf_rejected:
      "A sessão mudou. Atualize a página antes de tentar novamente.",
    character_exists: "A conta já possui um personagem. Entre novamente.",
    invalid_request: "Confira os campos informados.",
  };
  async function api(path, data) {
    const options = { cache: "no-store", signal: AbortSignal.timeout(10000) };
    if (data !== undefined) {
      const csrf = await api("/v1/auth/csrf");
      Object.assign(options, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-csrf-token": csrf.csrfToken,
        },
        body: JSON.stringify(data),
      });
    }
    const r = await fetch(path, options),
      value = r.status === 204 ? {} : await r.json();
    if (!r.ok)
      throw Object.assign(
        new Error(
          messages[value.error] || "Serviço indisponível. Tente novamente.",
        ),
        { code: value.error },
      );
    return value;
  }
  async function enter() {
    await api("/v1/me");
    try { sessionStorage.removeItem(referralKey); } catch {}
    location.replace("/game");
  }
  async function busy(event, operation) {
    event.preventDefault();
    if (working) return;
    working = true;
    const button = event.submitter;
    if (button) button.disabled = true;
    $("status").textContent = "Aguarde…";
    try {
      await operation();
    } catch (error) {
      $("status").textContent =
        error.message ||
        "Conexão interrompida. Confira antes de tentar novamente.";
    } finally {
      working = false;
      if (button) button.disabled = false;
    }
  }
  for (const button of document.querySelectorAll("[data-mode]"))
    button.addEventListener("click", () => {
      if (working) return;
      mode = button.dataset.mode;
      for (const b of document.querySelectorAll("[data-mode]"))
        b.setAttribute("aria-pressed", String(b === button));
      $("password-field").hidden = mode === "recover";
      $("password").required = mode !== "recover";
      $("password").autocomplete =
        mode === "signup" ? "new-password" : "current-password";
      $("panel-title").textContent = {
        login: "Entrar no jogo",
        signup: "Criar conta",
        recover: "Recuperar acesso",
      }[mode];
      $("login-submit").textContent = {
        login: "Entrar no jogo",
        signup: "Criar conta",
        recover: "Enviar instruções",
      }[mode];
      $("status").textContent = "";
    });
  // Separate button so HTML password validation cannot block an OAuth start.
  const google = document.createElement("button");
  google.type = "button";
  google.id = "google-login";
  google.textContent = "Continuar com o Google";
  $("login-view").after(google);
  google.addEventListener("click", (event) => {
    void busy(event, async () => {
      google.disabled = true;
      try {
        const { url } = await api("/v1/auth/google", referral ? { ref: referral } : {});
        const target = new URL(url);
        if (target.protocol !== "https:" || !/^[a-z0-9-]+\.supabase\.co$/.test(target.host) ||
            target.pathname !== "/auth/v1/authorize" || target.searchParams.get("provider") !== "google" ||
            target.searchParams.get("redirect_to") !== location.origin + "/v1/auth/callback")
          throw new Error("Não foi possível abrir o Google. Tente novamente.");
        location.assign(target.href);
      } catch (error) {
        google.disabled = false;
        throw error;
      }
    });
  });
  window.addEventListener("pageshow", (event) => {
    if (event.persisted && google.disabled) {
      google.disabled = false;
      $("status").textContent = "";
    }
  });
  if (params.get("auth_error") === "google") {
    $("status").textContent = "O login com o Google não foi concluído. Tente de novo ou entre com e-mail.";
    history.replaceState(null, "", location.pathname);
  }
  $("login-form").addEventListener(
    "submit",
    (event) =>
      void busy(event, async () => {
        try {
          const result = await api("/v1/auth/" + mode, {
            email: $("email").value.trim(),
            ...(mode === "recover" ? {} : { password: $("password").value }),
            ...(mode === "signup" && referral ? { ref: referral } : {}),
          });
          if (mode === "login") await enter();
          else $("status").textContent = result.message;
        } finally {
          $("password").value = "";
        }
      }),
  );
  $("create-form").addEventListener(
    "submit",
    (event) =>
      void busy(event, async () => {
        await api("/v1/characters", {
          name: $("name").value.trim(),
          classId: $("class").value,
          factionId: $("faction").value,
        });
        location.replace("/game");
      }),
  );
  $("reset-form").addEventListener(
    "submit",
    (event) =>
      void busy(event, async () => {
        let finished = false;
        try {
          await api("/v1/auth/reset", { password: $("new-password").value });
          $("status").textContent = "Senha alterada. Entre novamente.";
          finished = true;
        } catch (error) {
          if (
            error.code === "authentication_required" ||
            error.code === "password_reset_unconfirmed" ||
            !error.code
          ) {
            $("status").textContent =
              "Esta recuperação terminou. Se você salvou uma senha nova, entre com ela; não repita a troca.";
            finished = true;
          } else throw error;
        } finally {
          $("new-password").value = "";
          if (finished) {
            $("reset-form").hidden = true;
            $("login-view").hidden = false;
            history.replaceState(null, "", "/online/");
          }
        }
      }),
  );
  if (params.get("recovery") === "1") {
    $("login-view").hidden = true;
    $("reset-form").hidden = false;
    $("panel-title").textContent = "Definir nova senha";
  } else {
    if (referral) document.querySelector('[data-mode="signup"]')?.click();
    void enter().catch((error) => {
      if (error.code !== "authentication_required")
        $("status").textContent = error.message;
    });
  }
})();
