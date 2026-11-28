(function () {
  if (document.getElementById("sa-floating-btn")) return;

  // HTML escape: skreyp olunmuş mətn, URL və istifadəçi girişi innerHTML-ə düşməzdən əvvəl
  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  // Yalnız http/https linklərinə icazə verir (javascript:, data: və s. bloklanır)
  function safeUrl(url, fallback) {
    const fb = fallback === undefined ? "" : fallback;
    if (!url) return fb;
    const u = String(url).trim();
    return /^(https?:\/\/|chrome-extension:\/\/|data:image\/(png|jpeg|webp|gif);base64,)/i.test(u) ? u : fb;
  }

  // Səhifə başlığında sayt adı olan hissələr (məhsul adı deyil)
  const SITE_NAMES = [
    "birmarket", "umico", "alinino", "trendyol", "amazon", "ebay", "aliexpress",
    "kontakt", "kontakthome", "irshad", "irsad", "bakuelectronics", "temu",
  ];

  // "Məhsul ✅ qiymət | Birmarket" -> "Məhsul ✅ qiymət" (sayt adı hissəsini atır)
  function pickTitlePart(text) {
    const parts = String(text || "")
      .split(/\s*[|•·]\s*/)
      .map((p) => p.trim())
      .filter(Boolean);
    for (const p of parts) {
      const letters = p.toLowerCase().replace(/[^a-z0-9]/g, "");
      if (!SITE_NAMES.includes(letters)) return p;
    }
    return String(text || "");
  }

  //       Köhnə davranışı istəyirsənsə UNITS sətrinə "|gb|tb|mah|w|hz" əlavə et.
  const UNITS = "ml|l|g|kg|cm|mm|m|oz";
  const UNITS_RE = new RegExp("\\b\\d+\\s*(" + UNITS + ")\\b", "gi");

  function cleanProductTitle(text) {
    if (!text) return "";
    return pickTitlePart(text)
      .replace(/^ᐈ\s*/, "")
      .replace(/[\u2705\u2662\u2B50\u2714\u2764\uFE0F]/g, "") // ✅ ♢ ⭐ ✔ ❤ və emoji seçicisi
      .replace(/\(.*?\)|\[.*?\]/g, "")
      .replace(UNITS_RE, "")
      .replace(/\b(edt|edp|cologne|parfum|parfüm|eau de|essence|refill|tester)\b/gi, "")
      .replace(/Книга|автор|Fiyatı|Yorumları|Satın al|Qiym[əe]ti|Satış[ıi]|Satisi/gi, "")
      .replace(/\s+/g, " ")
      .replace(/\s+(və|ve|and)\s*$/i, "")
      .replace(/^[\s,\-–—]+|[\s,\-–—]+$/g, "")
      .trim();
  }

  // <PURE-END>

  // Əvvəlki sessiyalardan qalmış (escape olunmamış) tarixçəni təmizləyir
  function sanitizeHistory(html) {
    const tpl = document.createElement("template");
    tpl.innerHTML = html;
    tpl.content
      .querySelectorAll("script, iframe, object, embed, link, style, meta, base, form")
      .forEach((n) => n.remove());
    tpl.content.querySelectorAll("*").forEach((el) => {
      Array.from(el.attributes).forEach((attr) => {
        const name = attr.name.toLowerCase();
        const val = (attr.value || "").trim().toLowerCase();
        if (name.startsWith("on")) {
          el.removeAttribute(attr.name);
        } else if (
          (name === "href" || name === "src" || name === "xlink:href" || name === "action") &&
          !/^https?:\/\//.test(val) &&
          !val.startsWith("chrome-extension://") &&
          val !== "#"
        ) {
          el.removeAttribute(attr.name);
        }
      });
      if (el.tagName === "A") {
        el.setAttribute("rel", "noopener noreferrer");
      }
    });
    const holder = document.createElement("div");
    holder.appendChild(tpl.content.cloneNode(true));
    return holder.innerHTML;
  }

  // ===================================================================
  // 1. Üzən Kelebek Bulutsusu Düyməsi (Draggable)
  // ===================================================================
  const floatBtn = document.createElement("div");
  floatBtn.id = "sa-floating-btn";
  floatBtn.draggable = false;

  const nebulaImg = document.createElement("img");
  nebulaImg.src = chrome.runtime.getURL("images/nebula.jpeg");
  nebulaImg.id = "sa-nebula-img";
  nebulaImg.draggable = false;

  floatBtn.appendChild(nebulaImg);
  const floatBadge = document.createElement("span");
  floatBadge.id = "sa-float-badge";
  floatBadge.style.cssText = "display:none; position:absolute; top:-4px; right:-4px; background:#ef4444; color:#fff; border-radius:999px; padding:2px 6px; font-size:11px; font-weight:700; box-shadow:0 2px 6px rgba(0,0,0,0.4);";
  floatBtn.appendChild(floatBadge);
  document.body.appendChild(floatBtn);

  // Düymənin Sürüşdürülməsi (Drag) və Klik Məntiqi
  let isDraggingBtn = false;
  let startX = 0, startY = 0;
  let initialLeft = 0, initialTop = 0;
  let hasMoved = false;
  let currentStatus = "WISHLIST"; // Defolt olaraq Alacaqlarım rejimi
  let savedViewMode = "CARDS"; // "CARDS" və ya "SHELF"

  // İkonu ekran sərhədləri daxilində saxlayan köməkçi funksiya
  function clampBtnPosition(left, top) {
    const padding = 8; // Ekran kənarından minimum boşluq
    const maxLeft = document.documentElement.clientWidth - floatBtn.offsetWidth - padding;
    const maxTop = document.documentElement.clientHeight - floatBtn.offsetHeight - padding;

    return {
      left: Math.min(Math.max(padding, left), Math.max(padding, maxLeft)),
      top: Math.min(Math.max(padding, top), Math.max(padding, maxTop))
    };
  }

  // Sub-Tab keçid hadisələri (Wishlist <-> Purchased)
  document.addEventListener("click", (e) => {
    if (e.target.classList.contains("sa-subtab-btn")) {
      document.querySelectorAll(".sa-subtab-btn").forEach((btn) => btn.classList.remove("active"));
      e.target.classList.add("active");
      currentStatus = e.target.getAttribute("data-status");
      fetchAndDisplaySavedProducts();
    }
  });

  floatBtn.addEventListener("mousedown", (e) => {
    if (e.button !== 0) return; // Yalnız sol kliklə sürüşdür
    isDraggingBtn = true;
    hasMoved = false;
    startX = e.clientX;
    startY = e.clientY;

    floatBtn.classList.add("sa-dragging");

    const rect = floatBtn.getBoundingClientRect();
    initialLeft = rect.left;
    initialTop = rect.top;

    floatBtn.style.right = "auto";
    floatBtn.style.bottom = "auto";
    floatBtn.style.left = initialLeft + "px";
    floatBtn.style.top = initialTop + "px";

    e.preventDefault();
  });

  document.addEventListener("mousemove", (e) => {
    if (!isDraggingBtn) return;

    const dx = e.clientX - startX;
    const dy = e.clientY - startY;

    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      hasMoved = true;
    }

    const pos = clampBtnPosition(initialLeft + dx, initialTop + dy);
    floatBtn.style.left = pos.left + "px";
    floatBtn.style.top = pos.top + "px";
  });

  function stopDraggingBtn() {
    if (!isDraggingBtn) return;
    isDraggingBtn = false;
    floatBtn.classList.remove("sa-dragging");
  }

  document.addEventListener("mouseup", stopDraggingBtn);
  window.addEventListener("blur", stopDraggingBtn);

  // Brauzer pəncərəsi kiçildiləndə ikon kənarda qalmasın
  window.addEventListener("resize", () => {
    if (floatBtn.style.left && floatBtn.style.top) {
      const pos = clampBtnPosition(parseFloat(floatBtn.style.left), parseFloat(floatBtn.style.top));
      floatBtn.style.left = pos.left + "px";
      floatBtn.style.top = pos.top + "px";
    }
  });

  floatBtn.addEventListener("click", (e) => {
    // Əgər düymə sürüşdürülübsə, çat pəncərəsinin açılmasının qarşısını alırıq
    if (hasMoved) {
      hasMoved = false;
      e.stopPropagation();
      return;
    }
    chatWindow.style.display = chatWindow.style.display === "flex" ? "none" : "flex";
  });

  // 2. Çat Pəncərəsinin Yaradılması (Auth Və UI Goşulan Toly Kod)
  const chatWindow = document.createElement("div");
  chatWindow.id = "sa-chat-window";
  chatWindow.innerHTML = `
    <div id="sa-chat-header">
      <div class="sa-header-tabs">
        <button id="sa-tab-search" class="sa-tab-btn active">🔍 Axtarış</button>
        <button id="sa-tab-saved" class="sa-tab-btn">🔖 Yadda Saxlanılanlar</button>
      </div>
      <div class="sa-header-actions">
      <button id="sa-notif-btn" title="Endirim Bildirişləri" style="display:none; position:relative; background:transparent; border:none; cursor:pointer; font-size:16px;">
          🔔<span id="sa-notif-badge" style="display:none; position:absolute; top:-4px; right:-5px; background:#ef4444; color:#fff; border-radius:999px; padding:1px 5px; font-size:10px; font-weight:700;">0</span>
        </button>
        <button id="sa-logout-btn" title="Çıxış Yap" style="display: none; background: transparent; border: none; cursor: pointer; font-size: 16px;">🚪</button>
        <button id="sa-clear-btn" title="Tarixçəni Təmizlə">
          <span class="sa-trash-icon">🗑️</span>
        </button>
        <button id="sa-close-btn" title="Bağla">&times;</button>
      </div>
    </div>

    <!-- 0. Auth Bölməsi (Giriş / Qeydiyyat) -->
    <div id="sa-auth-view" class="sa-view-container">
      <div class="sa-auth-card">
        <div class="sa-auth-header">
          <button id="sa-auth-tab-login" class="sa-auth-tab-btn active">Giriş Yap</button>
          <button id="sa-auth-tab-register" class="sa-auth-tab-btn">Qeydiyyat</button>
        </div>

        <!-- Login Formu -->
        <form id="sa-login-form" class="sa-auth-form">
          <input type="email" id="sa-login-email" placeholder="E-poçt ünvanı..." required />
          <input type="password" id="sa-login-password" placeholder="Şifrə..." required />
          <button type="submit" class="sa-auth-submit-btn">Giriş Et</button>
        </form>

        <!-- Register Formu -->
        <form id="sa-register-form" class="sa-auth-form" style="display: none;">
          <input type="text" id="sa-reg-fullname" placeholder="Ad Soyad..." required />
          <input type="email" id="sa-reg-email" placeholder="E-poçt ünvanı..." required />
          <input type="password" id="sa-reg-password" placeholder="Şifrə..." required />
          <button type="submit" class="sa-auth-submit-btn">Qeydiyyatdan Keç</button>
        </form>

        <div id="sa-auth-error" class="sa-auth-error-msg" style="display: none;"></div>
      </div>
    </div>

    <!-- 1. Axtarış Bölməsi -->
    <div id="sa-search-view" class="sa-view-container" style="display: none;">
      <div id="sa-chat-box"></div>
      
      <!-- Sürüşdürülən Məhsulun Ön Baxış / Qeydiyyat Sahəsi -->
      <div id="sa-drop-preview" style="display: none;">
        <div class="sa-preview-content">
          <img id="sa-preview-img" src="" alt="Dropped Product" />
          <div class="sa-preview-inputs">
            <input type="text" id="sa-preview-title" placeholder="Məhsul adı..." />
            <div class="sa-category-select-wrapper">
              <select id="sa-preview-category"></select>
              <input type="text" id="sa-preview-new-category" placeholder="Yeni kateqoriya yazın..." style="display: none;" />
            </div>
            <textarea id="sa-preview-note" placeholder="Niyə almaq istəyirsiniz? (Qeyd tutun...)"></textarea>
          </div>
        </div>
        <!-- Düymələr Yan-yana Bərabər Ölçüdə -->
        <div class="sa-preview-actions">
          <button id="sa-drop-search-btn" class="sa-action-btn sa-btn-search">🔍 Axtar</button>
          <button id="sa-drop-save-btn" class="sa-action-btn sa-btn-save">💾 Yadda Saxla</button>
        </div>
      </div>

      <div id="sa-input-area">
        <input type="text" id="sa-productInput" placeholder="Məhsul adı..." />
        <button id="sa-searchBtn">Tap</button>
      </div>
    </div>

    <!-- 2. Yadda Saxlanılanlar Bölməsi (Tab Keçidli Layout) -->
<div id="sa-saved-view" class="sa-view-container" style="display: none;">
  <!-- Yuxarı Sub-Tab (Wishlist vs Purchased) -->
  <div class="sa-saved-tabs">
    <button id="sa-subtab-wishlist" class="sa-subtab-btn active" data-status="WISHLIST">📌 Alacaqlarım</button>
    <button id="sa-subtab-purchased" class="sa-subtab-btn" data-status="PURCHASED">✅ Aldıqlarım & Qeydlərim</button>
  </div>

 <!-- Yalnız "Aldıqlarım" aktiv olanda görünən Kart / Kitab Rəfi keçidi -->
  <div id="sa-shelf-toggle-bar" class="sa-shelf-toggle-bar" style="display: none;">
    <span class="sa-shelf-toggle-label">Görünüş rejimi:</span>
    <div class="sa-view-mode-switch">
      <button id="sa-toggle-decor-drawer" class="sa-mode-btn" style="display: none;">🪴 Dekorlar</button>
      <button id="sa-mode-cards" class="sa-mode-btn active">📋 Kartlar</button>
      <button id="sa-mode-shelf" class="sa-mode-btn">📚 Kitab Rəfi</button>
    </div>
  </div>

  <!-- Açılıb-bağlanan Dekor Vitrin Paneli -->
  <div id="sa-decor-drawer" class="sa-decor-drawer" style="display: none;">
    <div class="sa-decor-drawer-header">
      <span>🪴 Rəf Aksesuarları (Kliklə və ya rəfə sürüşdür)</span>
      <label class="sa-upload-decor-btn" title="Kompüterdən şəffaf PNG/şəkil yüklə">
        ➕ Şəkil Yüklə
        <input type="file" id="sa-decor-file-input" accept="image/png,image/webp,image/jpeg" style="display: none;" />
      </label>
    </div>
    <div id="sa-decor-items-list" class="sa-decor-items-list"></div>
  </div>

  <div id="sa-saved-layout">
    <!-- Sol Tərəf: Kateqoriyalar Sidebar -->
    <div id="sa-categories-sidebar">
      <div class="sa-sidebar-header">Kateqoriyalar</div>
      <ul id="sa-categories-list"></ul>
    </div>
    <!-- Sağ Tərəf: Məhsul Kartları Grid -->
    <div id="sa-saved-products-grid">
      <div class="sa-empty-state">Hələ ki, yadda saxlanılan məhsul yoxdur.</div>
    </div>
  </div>
</div>

<!-- Kitab Rəfi Qiymətləndirmə Modalı -->
<div id="sa-book-modal-overlay">
  <div class="sa-book-modal">
    <div class="sa-book-modal-header">
      <img id="sa-modal-book-img" src="" alt="Book" />
      <div id="sa-modal-book-title" class="sa-book-modal-title"></div>
    </div>
    <div id="sa-modal-star-rating" class="sa-star-rating">
      <span class="sa-star" data-value="1">★</span>
      <span class="sa-star" data-value="2">★</span>
      <span class="sa-star" data-value="3">★</span>
      <span class="sa-star" data-value="4">★</span>
      <span class="sa-star" data-value="5">★</span>
    </div>
    <textarea id="sa-modal-review-input" class="sa-card-review-input" placeholder="Kitab haqqında qeydiniz və ya sevdiyiniz sitat..."></textarea>
    <input type="text" id="sa-modal-tags-input" class="sa-card-tags-input" placeholder="#ElmiFantastika, #Sevimli" />
    <div class="sa-book-modal-actions">
      <button id="sa-modal-save-btn" class="sa-save-review-btn" style="flex:1;">💾 Yadda Saxla</button>
      <button id="sa-modal-remove-shelf-btn" class="sa-modal-remove-shelf-btn">Rəfdən çıxar</button>
      <button id="sa-modal-close-btn" class="sa-modal-close-btn">Bağla</button>
</div>
  </div>
</div>
    <div id="sa-resize-handle"></div>
  `;
  document.body.appendChild(chatWindow);


  // --- Auth Element Referansları ---
  const authView = document.getElementById("sa-auth-view");
  const authTabLogin = document.getElementById("sa-auth-tab-login");
  const authTabRegister = document.getElementById("sa-auth-tab-register");
  const loginForm = document.getElementById("sa-login-form");
  const registerForm = document.getElementById("sa-register-form");
  const authError = document.getElementById("sa-auth-error");
  const logoutBtn = document.getElementById("sa-logout-btn");

  let authToken = null;

  // Tab Keçidləri (Giriş vs Qeydiyyat)
  authTabLogin.addEventListener("click", () => {
    authTabLogin.classList.add("active");
    authTabRegister.classList.remove("active");
    loginForm.style.display = "flex";
    registerForm.style.display = "none";
    authError.style.display = "none";
  });

  authTabRegister.addEventListener("click", () => {
    authTabRegister.classList.add("active");
    authTabLogin.classList.remove("active");
    registerForm.style.display = "flex";
    loginForm.style.display = "none";
    authError.style.display = "none";
  });

  // Token Yoxlanışı Və Arayüzün Açılması
  function checkAuthAndInit() {
    chrome.storage.local.get(["sa_user_token"], (result) => {
      if (result.sa_user_token) {
        authToken = result.sa_user_token; // <--- ÇATISHAN HISSƏ: Token dəyişənini yeniləyirik
        authView.style.display = "none";
        searchView.style.display = "flex";
        savedView.style.display = "none";

        // Tab düymələrini görünür et
        document.querySelector(".sa-header-tabs").style.display = "flex";
        logoutBtn.style.display = "inline-block";
        const notifBtn = document.getElementById("sa-notif-btn");
        if (notifBtn) notifBtn.style.display = "inline-block";
        checkDiscountNotifications(false);
        clearBtn.style.display = "flex";
      } else {
        authToken = null;
        authView.style.display = "flex";
        searchView.style.display = "none";
        savedView.style.display = "none";

        // Giriş edilməyibsə tabları və təmizləmə düyməsini gizlət
        document.querySelector(".sa-header-tabs").style.display = "none";
        logoutBtn.style.display = "none";
        const nb = document.getElementById("sa-notif-btn"); if (nb) nb.style.display = "none";
        clearBtn.style.display = "none";
      }
    });
  }

  const announcedDiscountKeys = new Set();

  async function checkDiscountNotifications(forceShowInChat = false) {
    if (!authToken) return;
    try {
      const res = await fetch("http://localhost:8081/api/saved-products/discounts", {
        headers: { Authorization: `Bearer ${authToken}` }
      });
      if (!res.ok) return;

      const drops = await res.json();
      const count = Array.isArray(drops) ? drops.length : 0;

      const fBadge = document.getElementById("sa-float-badge");
      const nBadge = document.getElementById("sa-notif-badge");
      if (fBadge) {
        fBadge.textContent = count;
        fBadge.style.display = count > 0 ? "inline-block" : "none";
      }
      if (nBadge) {
        nBadge.textContent = count;
        nBadge.style.display = count > 0 ? "inline-block" : "none";
      }

      if (count === 0) {
        if (forceShowInChat) {
          appendMessage("🔔 Hazırda <b>Alacaqlarım</b> siyahısında yeni bildiriş yoxdur.", "bot");
        }
        return;
      }

      for (const item of drops) {
        const key = `${item.id}_${item.priceDropped ? item.discountPercent : 0}_${item.restocked ? 1 : 0}_${item.currentPrice}`;
        if (!forceShowInChat && announcedDiscountKeys.has(key)) continue;
        announcedDiscountKeys.add(key);

        const cur = esc(item.currency || "AZN");
        const link = esc(safeUrl(item.sourceUrl, "#"));
        let alertHtml = "";

        if (item.restocked) {
          alertHtml += `📦 <b>Stok Bildirişi!</b> <b>"${esc(item.customTitle)}"</b> məhsulu yenidən satışa çıxdı!<br/>`;
        }
        if (item.priceDropped) {
          alertHtml +=
            `🎉 <b>Endirim Bildirişi!</b> <b>"${esc(item.customTitle)}"</b> məhsulu ` +
            `<span style="color:#22c55e; font-weight:bold;">-${esc(item.discountPercent)}% endirimə</span> düşdü!<br/>` +
            `💰 <s>${esc(item.previousPrice)} ${cur}</s> ➔ <b>${esc(item.currentPrice)} ${cur}</b><br/>`;
        } else if (item.currentPrice) {
          alertHtml += `🏷️ Cari qiymət: <b>${esc(item.currentPrice)} ${cur}</b><br/>`;
        }

        alertHtml +=
          `<div style="display:flex; gap:6px; margin-top:6px;">` +
          `<a href="${link}" target="_blank" rel="noopener noreferrer" class="sa-card-link" style="margin-top:0;">Mağazada Bax ➔</a>` +
          `<button class="sa-dismiss-alert-btn" data-id="${item.id}" style="background:#334155; color:#e2e8f0; border:none; border-radius:6px; padding:4px 8px; cursor:pointer; font-size:11px;">✓ Oxundu</button>` +
          `</div>`;

        const msgEl = appendMessage(alertHtml, "bot");
        msgEl.querySelector(".sa-dismiss-alert-btn")?.addEventListener("click", async (e) => {
          const id = e.target.getAttribute("data-id");
          await fetch(`http://localhost:8081/api/saved-products/${id}/dismiss-alert`, {
            method: "PATCH",
            headers: { Authorization: `Bearer ${authToken}` }
          });
          e.target.textContent = "Oxundu ✓";
          e.target.disabled = true;
          checkDiscountNotifications(false);
        });
      }
    } catch (err) {
      console.error("Endirim bildirişləri oxunarkən xəta:", err);
    }
  }

  document.getElementById("sa-notif-btn")?.addEventListener("click", () => {
    tabSearch.click();
    checkDiscountNotifications(true);
  });

  // Giriş (Login) Sorğusu
  // Giriş (Login) Sorğusu
  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    authError.style.display = "none";

    const email = document.getElementById("sa-login-email").value.trim();
    const password = document.getElementById("sa-login-password").value.trim();

    try {
      const res = await fetch("http://localhost:8081/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "E-poçt və ya şifrə yanlışdır!");

      authToken = data.token; // <--- ÇATISHAN HISSƏ: Tokeni dərhal yaddaşa yazırıq
      chrome.storage.local.set({ sa_user_token: data.token }, () => {
        checkAuthAndInit();
      });
    } catch (err) {
      authError.textContent = err.message;
      authError.style.display = "block";
    }
  });

  // Qeydiyyat (Register) Sorğusu
  registerForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    authError.style.display = "none";

    const fullName = document.getElementById("sa-reg-fullname").value.trim();
    const email = document.getElementById("sa-reg-email").value.trim();
    const password = document.getElementById("sa-reg-password").value.trim();

    try {
      const res = await fetch("http://localhost:8081/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName, email, password }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Qeydiyyat zamanı xəta yarandı!");

      chrome.storage.local.set({ sa_user_token: data.token }, () => {
        checkAuthAndInit();
      });
    } catch (err) {
      authError.textContent = err.message;
      authError.style.display = "block";
    }
  });


  // Form alanlarını sıfırlama və tarixçəni təmizləmə funksiyası
  function resetAuthForms() {
    loginForm.reset();
    registerForm.reset();
    authError.style.display = "none";
    authError.textContent = "";

    // Varsayılan olaraq Giriş Yap tabını aktiv et
    authTabLogin.click();
  }

  // Çıxış Yap (Logout)
  logoutBtn.addEventListener("click", () => {
    if (confirm("Hesabınızdan çıxış etmək istəyirsiniz?")) {
      // Token və çat tarixçəsini yaddaşdan silirik
      chrome.storage.local.remove(["sa_user_token", "sa_chat_history"], () => {
        authToken = null;
        resetAuthForms(); // Form inputlarını təmizlə
        showWelcomeMessage(); // Çatı ilkin vəziyyətə gətir
        checkAuthAndInit(); // Auth ekranına yönləndir
      });
    }
  });
  // İlk açılışda tokeni yoxla
  checkAuthAndInit();

  const chatBox = document.getElementById("sa-chat-box");
  const productInput = document.getElementById("sa-productInput");
  const searchBtn = document.getElementById("sa-searchBtn");
  const closeBtn = document.getElementById("sa-close-btn");
  const clearBtn = document.getElementById("sa-clear-btn");

  // --- Element Referansları ---
  const tabSearch = document.getElementById("sa-tab-search");
  const tabSaved = document.getElementById("sa-tab-saved");
  const searchView = document.getElementById("sa-search-view");
  const savedView = document.getElementById("sa-saved-view");

  const previewCategorySelect = document.getElementById("sa-preview-category");
  const previewNewCategoryInput = document.getElementById("sa-preview-new-category");
  const previewNoteInput = document.getElementById("sa-preview-note");
  const dropSaveBtn = document.getElementById("sa-drop-save-btn");

  const categoriesList = document.getElementById("sa-categories-list");
  const savedProductsGrid = document.getElementById("sa-saved-products-grid");
  const shelfToggleBar = document.getElementById("sa-shelf-toggle-bar");
  const modeCardsBtn = document.getElementById("sa-mode-cards");
  const modeShelfBtn = document.getElementById("sa-mode-shelf");
  const toggleDecorDrawerBtn = document.getElementById("sa-toggle-decor-drawer");
  const decorDrawer = document.getElementById("sa-decor-drawer");
  const decorItemsList = document.getElementById("sa-decor-items-list");
  const decorFileInput = document.getElementById("sa-decor-file-input");
  let currentSelectedCategoryId = null;



  toggleDecorDrawerBtn.addEventListener("click", () => {
    const isOpen = decorDrawer.style.display === "flex";
    decorDrawer.style.display = isOpen ? "none" : "flex";
    toggleDecorDrawerBtn.classList.toggle("active", !isOpen);
    if (!isOpen) loadDecorCatalog();
  });

  async function loadDecorCatalog() {
    try {
      const res = await fetch("http://localhost:8081/api/saved-products/decor/catalog", {
        headers: { "Authorization": `Bearer ${authToken}` }
      });
      const items = await res.json();

      decorItemsList.innerHTML = items.map((item) => {
        const imgSrc = item.assetPath
          ? chrome.runtime.getURL(item.assetPath)
          : safeUrl(item.imageUrl, "");
        return `
          <div class="sa-decor-vitrine-item" draggable="true" data-title="${esc(item.title)}" data-img="${esc(imgSrc)}" title="${esc(item.title)} — Rəfə qoymaq üçün kliklə və ya sürüşdür">
            ${item.custom ? `<button class="sa-decor-template-del" data-id="${item.id}" title="Vitrindən sil">&times;</button>` : ""}
            <img src="${esc(imgSrc)}" alt="${esc(item.title)}" />
            <span>${esc(item.title)}</span>
          </div>
        `;
      }).join("");

      // Vitrindəki aksesuara klikləyəndə birbaşa rəfə qoy
      decorItemsList.querySelectorAll(".sa-decor-vitrine-item").forEach((el) => {
        el.addEventListener("click", async (e) => {
          if (e.target.classList.contains("sa-decor-template-del")) return;
          await placeDecorOnShelf(el.getAttribute("data-title"), el.getAttribute("data-img"));
        });

        // Vitrindən birbaşa rəfə sürüşdürmə (Drag)
        el.addEventListener("dragstart", (e) => {
          e.dataTransfer.setData("application/x-sa-decor", JSON.stringify({
            title: el.getAttribute("data-title"),
            imageUrl: el.getAttribute("data-img")
          }));
        });
      });

      // İstifadəçinin yüklədiyi şablonu vitrindən silmək
      decorItemsList.querySelectorAll(".sa-decor-template-del").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
          e.stopPropagation();
          const id = btn.getAttribute("data-id");
          await fetch(`http://localhost:8081/api/saved-products/${id}`, {
            method: "DELETE",
            headers: { "Authorization": `Bearer ${authToken}` }
          });
          loadDecorCatalog();
        });
      });
    } catch (err) {
      console.error("Dekor vitrini yüklənərkən xəta:", err);
    }
  }

  async function placeDecorOnShelf(title, imageUrl) {
    await fetch("http://localhost:8081/api/saved-products/decor/place", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${authToken}`
      },
      body: JSON.stringify({
        title,
        imageUrl,
        categoryId: currentSelectedCategoryId
      })
    });
    fetchAndDisplaySavedProducts();
  }

  // İstifadəçinin öz kompüterindən PNG/şəkil yükləməsi (Canvas ilə 160x160 optimallaşdırılır)
  decorFileInput.addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const customName = prompt("Bu aksesuarın adını yazın (məs: Batman Funko, Kaktus):", file.name.replace(/\.[^/.]+$/, "")) || "Xüsusi Dekor";
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = async () => {
        const maxSide = 160;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const compressedPng = canvas.toDataURL("image/png");

        await fetch("http://localhost:8081/api/saved-products/decor/custom", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${authToken}`
          },
          body: JSON.stringify({ title: customName, imageUrl: compressedPng })
        });
        decorFileInput.value = "";
        loadDecorCatalog();
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });

  modeCardsBtn.addEventListener("click", () => {
    savedViewMode = "CARDS";
    modeCardsBtn.classList.add("active");
    modeShelfBtn.classList.remove("active");
    fetchAndDisplaySavedProducts();
  });

  modeShelfBtn.addEventListener("click", () => {
    savedViewMode = "SHELF";
    modeShelfBtn.classList.add("active");
    modeCardsBtn.classList.remove("active");
    fetchAndDisplaySavedProducts();
  });
  // Tab Keçid Məntiqi
  tabSearch.addEventListener("click", () => {
    tabSearch.classList.add("active");
    tabSaved.classList.remove("active");
    searchView.style.display = "flex";
    savedView.style.display = "none";
  });

  tabSaved.addEventListener("click", () => {
    tabSaved.classList.add("active");
    tabSearch.classList.remove("active");
    searchView.style.display = "none";
    savedView.style.display = "flex";
    loadCategoriesAndProducts();
  });

  // Kateqoriya Seçimi Dəyişdikdə ("+ Yeni Kateqoriya" seçilərsə)
  previewCategorySelect.addEventListener("change", () => {
    if (previewCategorySelect.value === "__NEW__") {
      previewNewCategoryInput.style.display = "block";
      previewNewCategoryInput.focus();
    } else {
      previewNewCategoryInput.style.display = "none";
    }
  });

  // Kateqoriyaları Dropdown-a Yükləmək Funksiyası
  async function loadCategoryOptions() {
    try {
      const res = await fetch("http://localhost:8081/api/saved-products/categories", {
        headers: { "Authorization": `Bearer ${authToken}` }
      });
      const categories = await res.json();

      previewCategorySelect.innerHTML = `<option value="">-- Kateqoriya Seçin --</option>`;
      categories.forEach((cat) => {
        previewCategorySelect.innerHTML += `<option value="${esc(cat.name)}">${esc(cat.name)}</option>`;
      });
      previewCategorySelect.innerHTML += `<option value="__NEW__">➕ Yeni Kateqoriya Yarat...</option>`;
    } catch (err) {
      console.error("Kateqoriyaları yükləyərkən xəta:", err);
    }
  }

  // Baku Electronics Stilində: Kateqoriya və Məhsulları Yükləyən Funksiya
  async function loadCategoriesAndProducts() {
    try {
      const resCat = await fetch("http://localhost:8081/api/saved-products/categories", {
        headers: { "Authorization": `Bearer ${authToken}` }
      });
      const categories = await resCat.json();

      categoriesList.innerHTML = `<li class="sa-cat-item ${!currentSelectedCategoryId ? "active" : ""}" data-id="ALL">Bütün Məhsullar</li>`;

      categories.forEach((cat) => {
        const isActive = currentSelectedCategoryId === cat.id ? "active" : "";
        categoriesList.innerHTML += `<li class="sa-cat-item ${isActive}" data-id="${cat.id}">${esc(cat.name)}</li>`;
      });

      // Sidebar klik hadisəsi
      document.querySelectorAll(".sa-cat-item").forEach((item) => {
        item.addEventListener("click", (e) => {
          document.querySelectorAll(".sa-cat-item").forEach((el) => el.classList.remove("active"));
          e.target.classList.add("active");

          const catId = e.target.getAttribute("data-id");
          currentSelectedCategoryId = catId === "ALL" ? null : catId;
          fetchAndDisplaySavedProducts();
        });
      });

      fetchAndDisplaySavedProducts();
    } catch (err) {
      console.error("Bazar məlumatları yüklənərkən xəta:", err);
    }
  }



  // Yadda Saxlanılan Məhsulları Status və Kateqoriyaya Uyğun Gətirmək
  async function fetchAndDisplaySavedProducts() {
    // Rəf keçid çubuğunu yalnız "Aldıqlarım" bölməsində göstər
    if (currentStatus === "PURCHASED") {
      shelfToggleBar.style.display = "flex";
      if (savedViewMode === "SHELF") {
        toggleDecorDrawerBtn.style.display = "inline-block";
      } else {
        toggleDecorDrawerBtn.style.display = "none";
        decorDrawer.style.display = "none";
        toggleDecorDrawerBtn.classList.remove("active");
      }
    } else {
      shelfToggleBar.style.display = "none";
      toggleDecorDrawerBtn.style.display = "none";
      decorDrawer.style.display = "none";
      toggleDecorDrawerBtn.classList.remove("active");
      savedViewMode = "CARDS";
      modeCardsBtn.classList.add("active");
      modeShelfBtn.classList.remove("active");
    }

    let url = (currentStatus === "PURCHASED" && savedViewMode === "SHELF")
      ? `http://localhost:8081/api/saved-products/shelf`
      : `http://localhost:8081/api/saved-products?status=${currentStatus}`;

    if (currentSelectedCategoryId) {
      url += (url.includes("?") ? "&" : "?") + `categoryId=${currentSelectedCategoryId}`;
    }

    try {
      const res = await fetch(url, {
        headers: { "Authorization": `Bearer ${authToken}` }
      });

      if (res.status === 401) {
        console.warn("Sessiya müddəti bitib. Yenidən giriş tələb olunur.");
        chrome.storage.local.remove(["sa_user_token"], () => {
          authToken = null;
          checkAuthAndInit();
        });
        return;
      }

      if (!res.ok) {
        savedProductsGrid.innerHTML = `<div class="sa-empty-state">Məhsulları yükləyərkən server xətası baş verdi (HTTP ${res.status}).</div>`;
        return;
      }

      const text = await res.text();
      if (!text || !text.trim()) {
        savedProductsGrid.innerHTML = `<div class="sa-empty-state">Bu bölmədə məhsul tapılmadı.</div>`;
        return;
      }

      const products = JSON.parse(text);

      if (!products || !Array.isArray(products) || products.length === 0) {
        savedProductsGrid.innerHTML = (currentStatus === "PURCHASED" && savedViewMode === "SHELF")
          ? `<div class="sa-empty-state">Kitab rəfiniz boşdur. "📋 Kartlar" görünüşündə istədiyiniz kitabın altındakı <b>"📚 Rəfə qoy"</b> düyməsinə basın.</div>`
          : `<div class="sa-empty-state">Bu bölmədə məhsul tapılmadı.</div>`;
        return;
      }

      if (currentStatus === "PURCHASED" && savedViewMode === "SHELF") {
        savedProductsGrid.classList.add("sa-shelf-mode-active");
        renderBookshelf(products);
      } else {
        savedProductsGrid.classList.remove("sa-shelf-mode-active");
        savedProductsGrid.innerHTML = products.map((prod) => renderProductCard(prod)).join("");
        attachProductCardEvents();
        if (currentStatus === "WISHLIST") loadPriceHistoryForCards();
      }
    } catch (err) {
      console.error("Yadda saxlanılan məhsullar yüklənərkən xəta:", err);
      savedProductsGrid.innerHTML = `<div class="sa-empty-state">Məhsullar yüklənərkən xəta baş verdi.</div>`;
    }
  }

  function buildShelfBookHtml(item, isHorizontal = false) {
    // Əgər element Dekor / Aksesuardırsa:
    if (item.isDecor) {
      const decorUrl = esc(safeUrl(item.imageUrl, ""));
      return `
        <div class="sa-shelf-book sa-shelf-decor-item" draggable="true" data-id="${item.id}" title="${esc(item.customTitle)} — Yerini dəyişmək üçün sürüşdürün">
          <button class="sa-remove-decor-btn" data-id="${item.id}" title="Rəfdən götür">&times;</button>
          <img class="sa-shelf-decor-img" src="${decorUrl}" alt="${esc(item.customTitle)}" />
        </div>
      `;
    }

    const ratingBadge = item.rating ? `<span class="sa-shelf-book-rating">★ ${item.rating}</span>` : "";
    const coverUrl = esc(safeUrl(item.imageUrl, chrome.runtime.getURL("images/nebula.jpeg")));
    const titleAttr = `${esc(item.customTitle)}${item.rating ? ` (★ ${item.rating})` : ""} — Sıralamaq üçün sürüşdürün, rəy üçün klikləyin`;

    if (isHorizontal) {
      return `
        <div class="sa-shelf-book sa-book-horizontal" draggable="true" data-id="${item.id}" title="${titleAttr}">
          <img class="sa-shelf-book-cover" src="${coverUrl}" alt="${esc(item.customTitle)}" referrerpolicy="no-referrer" />
          <span class="sa-hbook-spine-title">${esc(item.customTitle)}</span>
          ${ratingBadge}
        </div>
      `;
    }

    return `
      <div class="sa-shelf-book sa-book-upright" draggable="true" data-id="${item.id}" title="${titleAttr}">
        ${ratingBadge}
        <img class="sa-shelf-book-cover" src="${coverUrl}" alt="${esc(item.customTitle)}" referrerpolicy="no-referrer" />
      </div>
    `;
  }

  function renderBookshelf(items) {
    const chunkSize = 5;
    let rowsHtml = `<div class="sa-bookshelf-wrapper">`;

    for (let i = 0; i < items.length; i += chunkSize) {
      const rowItems = items.slice(i, i + chunkSize);
      rowsHtml += `<div class="sa-shelf-row"><div class="sa-shelf-items">`;

      // Yalnız ardıcıl 2 kitab varsa üfüqi stack düzəlt, dekorları həmişə dik qoy
      let idx = 0;
      let stackedOnce = false;
      while (idx < rowItems.length) {
        const curr = rowItems[idx];
        const next = rowItems[idx + 1];
        if (!stackedOnce && idx > 0 && !curr.isDecor && next && !next.isDecor) {
          rowsHtml += `<div class="sa-shelf-stack">`;
          rowsHtml += buildShelfBookHtml(curr, true);
          rowsHtml += buildShelfBookHtml(next, true);
          rowsHtml += `</div>`;
          stackedOnce = true;
          idx += 2;
        } else {
          rowsHtml += buildShelfBookHtml(curr, false);
          idx += 1;
        }
      }

      rowsHtml += `</div><div class="sa-wooden-plank"></div></div>`;
    }

    rowsHtml += `</div>`;
    savedProductsGrid.innerHTML = rowsHtml;

    // Rəfə vitrindən birbaşa sürüşdürüb atma (Drop) dəstəyi
    savedProductsGrid.ondragover = (e) => e.preventDefault();
    savedProductsGrid.ondrop = async (e) => {
      const rawDecor = e.dataTransfer.getData("application/x-sa-decor");
      if (rawDecor) {
        e.preventDefault();
        const parsed = JSON.parse(rawDecor);
        await placeDecorOnShelf(parsed.title, parsed.imageUrl);
      }
    };

    // Rəfdəki dekorun üzərindəki "×" düyməsi
    document.querySelectorAll(".sa-remove-decor-btn").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const id = btn.getAttribute("data-id");
        await fetch(`http://localhost:8081/api/saved-products/${id}`, {
          method: "DELETE",
          headers: { "Authorization": `Bearer ${authToken}` }
        });
        fetchAndDisplaySavedProducts();
      });
    });

    attachShelfEvents(items);
  }

  // Rəfdəki kitabların Drag & Drop sıralaması və Kliklə Modal açılması
  function attachShelfEvents(books) {
    let draggedBookId = null;

    document.querySelectorAll(".sa-shelf-book").forEach((bookEl) => {
      // Sürüşdürmə başladı
      bookEl.addEventListener("dragstart", (e) => {
        draggedBookId = bookEl.getAttribute("data-id");
        bookEl.classList.add("sa-book-dragging");
        e.dataTransfer.effectAllowed = "move";
      });

      bookEl.addEventListener("dragend", () => {
        bookEl.classList.remove("sa-book-dragging");
        document.querySelectorAll(".sa-shelf-book").forEach((el) => el.classList.remove("sa-book-drag-over"));
      });

      bookEl.addEventListener("dragover", (e) => {
        e.preventDefault();
        bookEl.classList.add("sa-book-drag-over");
      });

      bookEl.addEventListener("dragleave", () => {
        bookEl.classList.remove("sa-book-drag-over");
      });

      // Kitabı başqa kitabın üzərinə buraxanda yerlərini dəyiş və bazaya yaz
      bookEl.addEventListener("drop", async (e) => {
        e.preventDefault();
        bookEl.classList.remove("sa-book-drag-over");
        const targetBookId = bookEl.getAttribute("data-id");
        if (!draggedBookId || draggedBookId === targetBookId) return;

        const currentIds = Array.from(document.querySelectorAll(".sa-shelf-book"))
          .map((el) => Number(el.getAttribute("data-id")));

        const fromIdx = currentIds.indexOf(Number(draggedBookId));
        const toIdx = currentIds.indexOf(Number(targetBookId));
        if (fromIdx === -1 || toIdx === -1) return;

        currentIds.splice(fromIdx, 1);
        currentIds.splice(toIdx, 0, Number(draggedBookId));

        await fetch("http://localhost:8081/api/saved-products/shelf/reorder", {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${authToken}`
          },
          body: JSON.stringify(currentIds)
        });

        fetchAndDisplaySavedProducts();
      });

      // Kitabın üzərinə kliklədikdə Qiymətləndirmə Modalını aç (dekorlar üçün açılmasın)
      bookEl.addEventListener("click", () => {
        const id = Number(bookEl.getAttribute("data-id"));
        const book = books.find((b) => b.id === id);
        if (book && !book.isDecor) openBookModal(book);
      });
    });
  }

  // Kitab Qiymətləndirmə Modalı Məntiqi
  const bookModalOverlay = document.getElementById("sa-book-modal-overlay");
  const modalBookImg = document.getElementById("sa-modal-book-img");
  const modalBookTitle = document.getElementById("sa-modal-book-title");
  const modalStarRating = document.getElementById("sa-modal-star-rating");
  const modalReviewInput = document.getElementById("sa-modal-review-input");
  const modalTagsInput = document.getElementById("sa-modal-tags-input");
  const modalSaveBtn = document.getElementById("sa-modal-save-btn");
  const modalRemoveShelfBtn = document.getElementById("sa-modal-remove-shelf-btn");
  const modalCloseBtn = document.getElementById("sa-modal-close-btn");
  let activeModalBookId = null;

  function openBookModal(book) {
    activeModalBookId = book.id;
    modalBookImg.src = safeUrl(book.imageUrl, chrome.runtime.getURL("images/nebula.jpeg"));
    modalBookTitle.textContent = book.customTitle;
    modalReviewInput.value = book.userReview || "";
    modalTagsInput.value = book.tags || "";

    const rating = book.rating || 0;
    modalStarRating.setAttribute("data-selected-rating", rating);
    modalStarRating.querySelectorAll(".sa-star").forEach((s, idx) => {
      if (idx < rating) s.classList.add("active");
      else s.classList.remove("active");
    });

    bookModalOverlay.style.display = "flex";
  }

  modalCloseBtn.addEventListener("click", () => {
    bookModalOverlay.style.display = "none";
  });
  modalStarRating.querySelectorAll(".sa-star").forEach((star) => {
    star.addEventListener("click", (e) => {
      const val = parseInt(e.target.getAttribute("data-value"));
      modalStarRating.querySelectorAll(".sa-star").forEach((s, idx) => {
        if (idx < val) s.classList.add("active");
        else s.classList.remove("active");
      });
      modalStarRating.setAttribute("data-selected-rating", val);
    });
  });

  modalSaveBtn.addEventListener("click", async () => {
    if (!activeModalBookId) return;
    const ratingVal = modalStarRating.getAttribute("data-selected-rating");
    const reviewText = modalReviewInput.value.trim();
    const tagsText = modalTagsInput.value.trim();

    let queryParams = [];
    if (ratingVal && Number(ratingVal) > 0) queryParams.push(`rating=${ratingVal}`);
    queryParams.push(`userReview=${encodeURIComponent(reviewText)}`);
    queryParams.push(`tags=${encodeURIComponent(tagsText)}`);

    await fetch(`http://localhost:8081/api/saved-products/${activeModalBookId}/review?${queryParams.join("&")}`, {
      method: "PUT",
      headers: { "Authorization": `Bearer ${authToken}` }
    });

    bookModalOverlay.style.display = "none";
    fetchAndDisplaySavedProducts();
  });

  modalRemoveShelfBtn.addEventListener("click", async () => {
    if (!activeModalBookId) return;
    await fetch(`http://localhost:8081/api/saved-products/${activeModalBookId}/shelf?onShelf=false`, {
      method: "PATCH",
      headers: { "Authorization": `Bearer ${authToken}` }
    });
    bookModalOverlay.style.display = "none";
    fetchAndDisplaySavedProducts();
  });

  // Kart İnterfeysinin Dinamik Hazırlanması (WISHLIST və PURCHASED üçün fərqli görünüş)
  function renderProductCard(prod) {
    const isPurchased = prod.status === "PURCHASED";
    const isOnShelf = Boolean(prod.onShelf);

    let starsHtml = "";
    if (isPurchased) {
      const rating = prod.rating || 0;
      starsHtml = `<div class="sa-star-rating" data-id="${prod.id}">`;
      for (let i = 1; i <= 5; i++) {
        starsHtml += `<span class="sa-star ${i <= rating ? "active" : ""}" data-value="${i}">★</span>`;
      }
      starsHtml += `</div>`;
    }

    return `
      <div class="sa-saved-card" data-id="${prod.id}">
        <button class="sa-delete-saved-btn" data-id="${prod.id}" title="Sil">&times;</button>
        <img src="${esc(safeUrl(prod.imageUrl, ""))}" alt="${esc(prod.customTitle)}" referrerpolicy="no-referrer"/>
        <div class="sa-saved-card-body">
          <div class="sa-saved-card-title">${esc(prod.customTitle)}</div>
          ${(prod.currentPrice || prod.price) ? `
            <div class="sa-saved-card-price">
              ${prod.discountPercent && prod.discountPercent > 0 && !isPurchased
          ? `<span style="background:#ef4444; color:#fff; padding:2px 6px; border-radius:6px; font-size:11px; margin-right:5px;">🔥 -${esc(prod.discountPercent)}%</span>
                   <s style="opacity:0.65; font-size:12px;">${esc(prod.previousPrice)}</s> <b>${esc(prod.currentPrice)} ${esc(prod.currency || "AZN")}</b>`
          : `🏷️ ${esc(prod.currentPrice || prod.price)} ${esc(prod.currency || "AZN")}`
        }
            </div>
          ` : ""}
          <span class="sa-saved-card-badge">${esc(prod.categoryName || "Ümumi")}</span>
          
          ${!isPurchased ? `
            <div style="display:flex; flex-wrap:wrap; gap:4px; margin:4px 0;">
              ${prod.restocked ? `<span style="background:#16a34a; color:#fff; padding:2px 6px; border-radius:6px; font-size:11px;">📦 Yenidən Stokda!</span>` : ""}
              ${prod.inStock === false ? `<span style="background:#dc2626; color:#fff; padding:2px 6px; border-radius:6px; font-size:11px;">⚠️ Stokda yoxdur</span>` : ""}
            </div>
            <div class="sa-price-history-box" data-id="${prod.id}" style="margin:6px 0; padding:6px; background:rgba(15,23,42,0.55); border-radius:8px; font-size:11px;"></div>
            <div style="display:flex; gap:4px; align-items:center; margin:6px 0;">
              <input type="number" step="0.01" min="0" class="sa-target-price-input" data-id="${prod.id}"
                placeholder="Hədəf qiymət (${esc(prod.currency || "AZN")})"
                value="${prod.targetPrice != null ? esc(prod.targetPrice) : ""}"
                style="flex:1; min-width:0; padding:4px 6px; border-radius:6px; border:1px solid #334155; background:#0f172a; color:#f8fafc; font-size:11px;" />
              <button class="sa-save-alert-btn" data-id="${prod.id}" title="Hədəf qiyməti yadda saxla"
                style="padding:4px 8px; border-radius:6px; border:none; background:#6366f1; color:#fff; cursor:pointer; font-size:11px;">🎯 Saxla</button>
            </div>
            <label style="display:flex; align-items:center; gap:5px; font-size:11px; color:#cbd5e1; margin-bottom:6px; cursor:pointer;">
              <input type="checkbox" class="sa-stock-notify-chk" data-id="${prod.id}" ${prod.notifyWhenInStock ? "checked" : ""} />
              Stoka düşəndə xəbər ver
            </label>
            ${prod.note ? `<div class="sa-saved-card-note"><b>Niyə almaq istəyirəm:</b> ${esc(prod.note)}</div>` : ""}
            <button class="sa-mark-purchased-btn" data-id="${prod.id}">✅ Aldım (Qeydlərə keçir)</button>
          ` : `
            <button class="sa-shelf-toggle-btn ${isOnShelf ? "in-shelf" : ""}" data-id="${prod.id}" data-onshelf="${isOnShelf}">
              ${isOnShelf ? "✅ Kitab Rəfindədir (Çıxar)" : "📚 Kitab Rəfinə Qoy"}
            </button>
            ${starsHtml}${prod.tags ? `<div class="sa-tags-wrapper"><span class="sa-tag-badge">${esc(prod.tags)}</span></div>` : ""}
            <textarea class="sa-card-review-input" placeholder="Məhsul haqqında şəxsi rəyiniz...">${esc(prod.userReview || "")}</textarea>
            <input type="text" class="sa-card-tags-input" placeholder="#Bəyəndiklərim, #TövsiyəEdirəm" value="${esc(prod.tags || "")}" />
            <div class="sa-card-review-actions">
              <button class="sa-save-review-btn" data-id="${prod.id}">💾 Qeydi Yadda Saxla</button>
            </div>
          `}
          <a href="${esc(safeUrl(prod.sourceUrl, "#"))}" target="_blank" rel="noopener noreferrer" class="sa-card-link">Səhifəyə Keç ➔</a>
        </div>
      </div>
    `;

  }

  // Kart üzərindəki düymələrin hadisələri
  function attachProductCardEvents() {
    // Silmə
    document.querySelectorAll(".sa-delete-saved-btn").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        const id = e.target.getAttribute("data-id");
        if (confirm("Bu məhsulu silmək istəyirsiniz?")) {
          await fetch(`http://localhost:8081/api/saved-products/${id}`, {
            method: "DELETE",
            headers: { "Authorization": `Bearer ${authToken}` }
          });
          fetchAndDisplaySavedProducts();
        }
      });
    });

    // "Aldım" düyməsinə kliklədikdə (WISHLIST -> PURCHASED)
    document.querySelectorAll(".sa-mark-purchased-btn").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        const id = e.target.getAttribute("data-id");
        await fetch(`http://localhost:8081/api/saved-products/${id}/status?status=PURCHASED`, {
          method: "PATCH",
          headers: { "Authorization": `Bearer ${authToken}` }
        });
        fetchAndDisplaySavedProducts();
      });
    });

    // "Kitab Rəfinə Qoy / Çıxar" düyməsi
    document.querySelectorAll(".sa-shelf-toggle-btn").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        const id = e.target.getAttribute("data-id");
        const currentOnShelf = e.target.getAttribute("data-onshelf") === "true";
        await fetch(`http://localhost:8081/api/saved-products/${id}/shelf?onShelf=${!currentOnShelf}`, {
          method: "PATCH",
          headers: { "Authorization": `Bearer ${authToken}` }
        });
        fetchAndDisplaySavedProducts();
      });
    });

    // Ulduz seçimi (1-5) — həm kartlarda, həm də modalda işləyir
    document.querySelectorAll(".sa-star").forEach((star) => {
      star.addEventListener("click", (e) => {
        const parent = e.target.closest(".sa-star-rating");
        const val = parseInt(e.target.getAttribute("data-value"));
        parent.querySelectorAll(".sa-star").forEach((s, idx) => {
          if (idx < val) s.classList.add("active");
          else s.classList.remove("active");
        });
        parent.setAttribute("data-selected-rating", val);
      });
    });

    // Rəy və Təqləri Saxlamaq
    document.querySelectorAll(".sa-save-review-btn").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        const card = e.target.closest(".sa-saved-card");
        const id = e.target.getAttribute("data-id");
        const reviewText = card.querySelector(".sa-card-review-input").value.trim();
        const tagsText = card.querySelector(".sa-card-tags-input").value.trim();
        const ratingEl = card.querySelector(".sa-star-rating");
        const ratingVal = ratingEl ? ratingEl.getAttribute("data-selected-rating") : null;

        let queryParams = [];
        if (ratingVal) queryParams.push(`rating=${ratingVal}`);
        if (reviewText) queryParams.push(`userReview=${encodeURIComponent(reviewText)}`);
        if (tagsText) queryParams.push(`tags=${encodeURIComponent(tagsText)}`);

        await fetch(`http://localhost:8081/api/saved-products/${id}/review?${queryParams.join("&")}`, {
          method: "PUT",
          headers: { "Authorization": `Bearer ${authToken}` }
        });
        alert("Şəxsi qeydiniz uğurla yadda saxlanıldı!");
        fetchAndDisplaySavedProducts();
      });
    });
    async function saveAlertSettings(card, id) {
      const targetInput = card.querySelector(".sa-target-price-input");
      const stockChk = card.querySelector(".sa-stock-notify-chk");
      const rawTarget = targetInput ? targetInput.value.trim() : "";
      const targetPrice = rawTarget !== "" ? parseFloat(rawTarget) : null;
      const notifyWhenInStock = stockChk ? stockChk.checked : false;

      const res = await fetch(`http://localhost:8081/api/saved-products/${id}/alert-settings`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${authToken}`
        },
        body: JSON.stringify({ targetPrice, notifyWhenInStock })
      });
      if (res.ok) {
        const btn = card.querySelector(".sa-save-alert-btn");
        if (btn) {
          const old = btn.textContent;
          btn.textContent = "✓";
          setTimeout(() => { btn.textContent = old; }, 1200);
        }
      }
    }

    document.querySelectorAll(".sa-save-alert-btn").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        const card = e.target.closest(".sa-saved-card");
        saveAlertSettings(card, e.target.getAttribute("data-id"));
      });
    });

    document.querySelectorAll(".sa-stock-notify-chk").forEach((chk) => {
      chk.addEventListener("change", (e) => {
        const card = e.target.closest(".sa-saved-card");
        saveAlertSettings(card, e.target.getAttribute("data-id"));
      });
    });
  }

  async function loadPriceHistoryForCards() {
    const boxes = document.querySelectorAll(".sa-price-history-box");
    for (const box of boxes) {
      const id = box.getAttribute("data-id");
      try {
        const res = await fetch(`http://localhost:8081/api/saved-products/${id}/price-history`, {
          headers: { Authorization: `Bearer ${authToken}` }
        });
        if (!res.ok) continue;
        const history = await res.json();
        if (!Array.isArray(history) || history.length === 0) {
          box.innerHTML = `<span style="color:#94a3b8;">📊 Qiymət tarixçəsi toplanır...</span>`;
          continue;
        }
        const prices = history.map((h) => Number(h.price)).filter((n) => !Number.isNaN(n) && n > 0);
        if (prices.length === 0) continue;

        const cur = esc(history[history.length - 1].currency || "AZN");
        const latest = prices[prices.length - 1];
        const minP = Math.min(...prices);
        const maxP = Math.max(...prices);

        if (prices.length === 1) {
          box.innerHTML = `<span style="color:#94a3b8;">📊 İlk qeyd: <b>${latest} ${cur}</b> (4 saatdan bir izlənilir)</span>`;
          continue;
        }

        const w = 180, h = 34, pad = 4;
        const range = maxP - minP || 1;
        const points = prices.map((p, idx) => {
          const x = pad + (idx / (prices.length - 1)) * (w - pad * 2);
          const y = h - pad - ((p - minP) / range) * (h - pad * 2);
          return `${x.toFixed(1)},${y.toFixed(1)}`;
        }).join(" ");

        const isLowest = latest <= minP;
        const verdict = isLowest
          ? `<span style="color:#22c55e;">✅ Tarixçədəki ən aşağı qiymətdir!</span>`
          : `<span style="color:#f59e0b;">⚠️ Ən ucuz: ${minP} ${cur} (Max: ${maxP} ${cur})</span>`;

        box.innerHTML = `
          <svg width="100%" height="${h}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" style="display:block; margin-bottom:3px;">
            <polyline fill="none" stroke="#38bdf8" stroke-width="2" points="${points}" />
          </svg>
          <div>${verdict}</div>
        `;
      } catch (e) {
        box.style.display = "none";
      }
    }
  }

  // Məhsulu Bazaya (Java Spring Boot-a) Saxlayan "Yadda Saxla" Klik Hadisəsi
  dropSaveBtn.addEventListener("click", async () => {
    const title = previewTitle.value.trim();
    if (!title) {
      alert("Xahiş olunur məhsul adını daxil edin!");
      return;
    }

    // Token kontrolü
    if (!authToken) {
      alert("Sessiya müddəti bitib. Xahiş olunur yenidən giriş edin!");
      checkAuthAndInit();
      return;
    }

    let finalCategory = previewCategorySelect.value;
    if (finalCategory === "__NEW__") {
      finalCategory = previewNewCategoryInput.value.trim();
    }

    // Sayfadan fiyatı otomatik çekme denemesi (örn: "11.00 AZN" -> 11.00)
    let priceVal = null;
    const priceEl = document.querySelector(".product-price, .price, [data-price]");
    if (priceEl) {
      const rawPrice = priceEl.textContent.replace(/[^0-9.,]/g, "").replace(",", ".");
      priceVal = parseFloat(rawPrice) || null;
    }

    const payload = {
      customTitle: title,
      imageUrl: previewImg.src,
      sourceUrl: window.location.href,
      price: priceVal,
      note: previewNoteInput.value.trim(),
      categoryName: finalCategory || "Ümumi",
      status: "WISHLIST"
    };

    try {
      const res = await fetch("http://localhost:8081/api/saved-products", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${authToken}`
        },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        dropPreview.style.display = "none";
        previewNoteInput.value = "";
        previewNewCategoryInput.value = "";
        previewNewCategoryInput.style.display = "none";
        appendMessage(`✅ <b>"${esc(title)}"</b> uğurla Yadda Saxlanılanlara əlavə edildi!`, "bot");
      } else if (res.status === 401) {
        // Yalnız token həqiqətən etibarsızdırsa girişə qaytar
        alert("Sessiya müddəti bitib. Xahiş olunur yenidən giriş edin.");
        chrome.storage.local.remove(["sa_user_token"], () => {
          authToken = null;
          checkAuthAndInit();
        });
      } else {
        // 403, 500 və s.: tokeni silmə, real xətanı göstər
        const errText = await res.text().catch(() => "");
        console.error("Yadda saxlama xətası:", res.status, errText);
        alert(`Server xətası (HTTP ${res.status}). Detallar üçün brauzer konsoluna baxın.`);
      }
    } catch (err) {
      console.error("Saxlama zamanı xəta:", err);
      alert("Serverlə əlaqə qurularkən xəta yarandı.");
    }
  });
  let isSearching = false;

  function saveHistory() {
    try {
      chrome.storage.local.set({ sa_chat_history: chatBox.innerHTML });
    } catch (e) {
      console.error(e);
    }
  }

  // text: HTML kimi qəbul olunur. İstifadəçi/skreyp mətnini çağıran tərəf esc() ilə keçirməlidir.
  function appendMessage(text, sender = "bot") {
    const msgDiv = document.createElement("div");
    msgDiv.className = `sa-msg sa-${sender}-msg`;
    msgDiv.innerHTML = text;
    chatBox.appendChild(msgDiv);
    chatBox.scrollTop = chatBox.scrollHeight;
    saveHistory();
    return msgDiv;
  }

  function removeMessage(el) {
    if (el && el.parentNode) {
      el.parentNode.removeChild(el);
      saveHistory();
    }
  }

  // İlk Başlanğıc Mesajını Yazan Funksiya
  function showWelcomeMessage() {
    chatBox.innerHTML = "";
    appendMessage(
      "Salam! Axtarmaq istədiyiniz məhsulu yazın və ya aktiv səhifədən avtomatik aşkar edin.",
      "bot"
    );
  }

  // Tarixçəni yüklə (köhnə tarixçə təmizlənərək)
  chrome.storage.local.get(["sa_chat_history"], (result) => {
    if (result.sa_chat_history && result.sa_chat_history.trim().length > 0) {
      chatBox.innerHTML = sanitizeHistory(result.sa_chat_history);
      chatBox.scrollTop = chatBox.scrollHeight;
    } else {
      showWelcomeMessage();
    }
  });



  closeBtn.addEventListener("click", () => {
    chatWindow.style.display = "none";
  });


  // Tarixçəni Təmizləmə Düyməsinin Animasiyalı Məntiqi
  clearBtn.addEventListener("click", () => {
    clearBtn.classList.add("sa-trash-shake");
    setTimeout(() => clearBtn.classList.remove("sa-trash-shake"), 500);

    if (confirm("Çat tarixçəsini təmizləmək istədiyinizdən əminsiniz?")) {
      chrome.storage.local.remove("sa_chat_history", () => {
        showWelcomeMessage();
      });
    }
  });

  // Səhifə Başlığından (Title) Axtarış Sözünün Avtomatik Təmizlənib Inputa Yazılması
  const rawTitle = document.title || "";
  if (rawTitle) {
    const cleanedTitle = cleanProductTitle(rawTitle);
    if (cleanedTitle) {
      productInput.value = cleanedTitle;
    }
  }

  function setBusy(busy) {
    isSearching = busy;
    searchBtn.disabled = busy;
    productInput.disabled = busy;
    searchBtn.textContent = busy ? "..." : "Tap";
  }

  function buildCard(item) {
    let commentsHtml = "";
    if (Array.isArray(item.comments) && item.comments.length > 0) {
      const list = item.comments
        .slice(0, 3)
        .map((c) => `<li>${esc(c)}</li>`)
        .join("");
      commentsHtml = `
      <div class="sa-comments-box">
        <div class="sa-comments-title">💬 Məhsul Rəyləri:</div>
        <ul style="margin:0; padding-left:14px;">${list}</ul>
      </div>
    `;
    }

    // Sahə adlarının həm CamelCase həm də snake_case oxunmasını təmin edirik:
    const platform = item.platformName || item.platform_name || "Unknown";
    const imgUrl = safeUrl(item.imageUrl || item.image_url, "");
    const compUrl = safeUrl(item.competitorUrl || item.competitor_url, "#");
    const price = item.price;
    const currency = item.currency || "AZN";

    const imgHtml = imgUrl
      ? `<img src="${esc(imgUrl)}" alt="Product" referrerpolicy="no-referrer" />`
      : "";

    return `
    <div class="sa-card">
      ${imgHtml}
      <div class="sa-card-title">📦 ${esc(platform)}</div>
      <div class="sa-card-price">🏷️ ${esc(price)} ${esc(currency)}</div>
      <a href="${esc(compUrl)}" target="_blank" rel="noopener noreferrer" class="sa-card-link">Mağazaya Keçid ➔</a>
      ${commentsHtml}
    </div>
  `;
  }

  async function performSearch() {
    if (isSearching) return;

    const rawKeyword = productInput.value.trim();
    if (!rawKeyword) return;

    const keyword = cleanProductTitle(rawKeyword) || rawKeyword;
    appendMessage(esc(keyword), "user");
    productInput.value = "";

    setBusy(true);
    const loadingMsg = appendMessage(
      "🔍 <i>Məhsul üzrə rəqib qiymətləri və rəylər axtarılır... (30 saniyəyə qədər çəkə bilər)</i>",
      "bot"
    );

    // Python (~30s) + Java ehtiyatı; sonsuz gözləməyin qarşısını alır
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 90000);

    try {
      const response = await fetch("http://localhost:8081/api/products/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productName: keyword,
          current_url: window.location.href,
        }),
        signal: controller.signal,
      });

      if (!response.ok) throw new Error("Status: " + response.status);

      const data = await response.json();
      removeMessage(loadingMsg);

      if (data && Array.isArray(data.competitorPrices) && data.competitorPrices.length > 0) {
        appendMessage(`<b>"${esc(keyword)}"</b> üçün tapılan rəqib təklifləri:`, "bot");
        data.competitorPrices.forEach((item) => {
          appendMessage(buildCard(item), "bot");
        });
      } else {
        appendMessage("Təəssüf ki, rəqib mağazalarda bu məhsul üzrə qiymət tapılmadı.", "bot");
      }
    } catch (err) {
      removeMessage(loadingMsg);
      if (err && err.name === "AbortError") {
        appendMessage("⏱️ Axtarış çox uzun çəkdi. Bir az sonra yenidən cəhd edin.", "bot");
      } else {
        appendMessage("❌ Xəta: Serverlə əlaqə qurularkən problem baş verdi.", "bot");
      }
      console.error(err);
    } finally {
      clearTimeout(timer);
      setBusy(false);
      productInput.focus();
    }
  }

  searchBtn.addEventListener("click", performSearch);

  productInput.addEventListener("keypress", (e) => {
    if (e.key === "Enter") {
      performSearch();
    }
  });

  // ===================================================================
  // Drag & Drop Məntiqi (Sürüşdürüb Çat-a Atmaq)
  // ===================================================================
  const dropPreview = document.getElementById("sa-drop-preview");
  const previewImg = document.getElementById("sa-preview-img");
  const previewTitle = document.getElementById("sa-preview-title");
  const dropSearchBtn = document.getElementById("sa-drop-search-btn");

  // Tarayıcının resmi açmasını engellemek ve bırakmaya izin vermek için preventDefault şarttır
  function handleDragOver(e) {
    e.preventDefault();
    e.stopPropagation();
    chatWindow.classList.add("sa-drag-over");
  }

  chatWindow.addEventListener("dragenter", handleDragOver);
  chatWindow.addEventListener("dragover", handleDragOver);

  chatWindow.addEventListener("dragleave", (e) => {
    e.preventDefault();
    chatWindow.classList.remove("sa-drag-over");
  });

  chatWindow.addEventListener("drop", (e) => {
    if (e.dataTransfer.types.includes("application/x-sa-decor")) return;
    e.preventDefault();
    e.preventDefault();
    e.stopPropagation();
    chatWindow.classList.remove("sa-drag-over");

    console.log("Dropped items:", e.dataTransfer.types);

    const htmlData = e.dataTransfer.getData("text/html");
    const textData = e.dataTransfer.getData("text/plain");
    const uriData = e.dataTransfer.getData("text/uri-list");

    let imgSrc = "";
    let imgAlt = "";

    if (htmlData) {
      const tempDiv = document.createElement("div");
      tempDiv.innerHTML = htmlData;
      const imgEl = tempDiv.querySelector("img");
      if (imgEl) {
        imgSrc = imgEl.src;
        imgAlt = imgEl.alt || imgEl.title || "";
      }
    }

    if (!imgSrc && uriData) {
      imgSrc = uriData;
    }

    if (!imgSrc && /^https?:\/\/.*?\.(png|jpg|jpeg|webp|gif)/i.test(textData)) {
      imgSrc = textData;
    }

    // Yalnız metin və ya link sürüşdürülübsə:
    if (!imgSrc && textData) {
      previewTitle.value = cleanProductTitle(textData);

      // Sürüşdürülən obyektin şəkli yoxdursa, səhifədən avtomatik çək:
      const fallbackImg = getPageProductImage();
      previewImg.src = fallbackImg || chrome.runtime.getURL("images/nebula.jpeg");

      loadCategoryOptions();
      dropPreview.style.display = "flex";
      chatBox.scrollTop = chatBox.scrollHeight;
      return;
    }

    // Şəkil sürüşdürülübsə:
    if (imgSrc) {
      previewImg.src = imgSrc;
      const cleanTitle = cleanProductTitle(imgAlt || document.title || "");
      previewTitle.value = cleanTitle;

      loadCategoryOptions();
      dropPreview.style.display = "flex";
      chatBox.scrollTop = chatBox.scrollHeight;
    } else {
      console.warn("Sürüşdürülən elementdən şəkil və ya mətn alınamadı.");
    }
  });

  // Ön baxış kartındakı "Axtar" düyməsinə kliklədikdə
  dropSearchBtn.addEventListener("click", () => {
    const titleToSearch = previewTitle.value.trim();
    if (titleToSearch) {
      // 1. Məhsulun adını əsas inputa yazırıq
      productInput.value = titleToSearch;

      // 2. Ön baxış kartını gizlədirik
      dropPreview.style.display = "none";

      // 3. Əsas axtarış funksiyasını çağıraraq API-yə (Java backend-ə) sorğunu atırıq
      performSearch();
    }
  });

  // Ön baxış kartındakı xanada Enter basıldıqda da axtarış getsin
  previewTitle.addEventListener("keypress", (e) => {
    if (e.key === "Enter") {
      dropSearchBtn.click();
    }
  });


  function getPageProductImage() {

    const ogImage = document.querySelector('meta[property="og:image"], meta[name="og:image"]');
    if (ogImage && ogImage.content) {
      return ogImage.content;
    }


    const jsonLdScripts = document.querySelectorAll('script[type="application/ld+json"]');
    for (const script of jsonLdScripts) {
      try {
        const data = JSON.parse(script.textContent);
        if (data.image) {
          return Array.isArray(data.image) ? data.image[0] : data.image;
        }
      } catch (e) { }
    }


    const images = Array.from(document.querySelectorAll("img"));
    const mainImg = images.find((img) => img.width > 200 && img.height > 200);
    if (mainImg && mainImg.src) {
      return mainImg.src;
    }

    return "";
  }

  // ===================================================================
  // Pəncərə Ölçüsünün Sürüşdürülərək Dəyişdirilməsi (Resize Handle)
  // ===================================================================
  const resizeHandle = document.getElementById("sa-resize-handle");
  let isResizing = false;
  let lastX = 0, lastY = 0;
  let startW = 0, startH = 0;

  resizeHandle.addEventListener("mousedown", (e) => {
    isResizing = true;
    lastX = e.clientX;
    lastY = e.clientY;
    startW = chatWindow.offsetWidth;
    startH = chatWindow.offsetHeight;
    e.preventDefault();
    e.stopPropagation();
  });

  document.addEventListener("mousemove", (e) => {
    if (!isResizing) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;

    // Minimum və Maksimum hündürlük/en məhdudiyyəti
    const newW = Math.max(320, Math.min(600, startW - dx));
    const newH = Math.max(400, Math.min(800, startH + dy));

    chatWindow.style.width = newW + "px";
    chatWindow.style.height = newH + "px";
  });

  document.addEventListener("mouseup", () => {
    isResizing = false;
  });
})();