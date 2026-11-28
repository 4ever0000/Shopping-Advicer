const API_BASE = "http://localhost:8081/api/saved-products";

// Hər 15 dəqiqədən bir endirimləri yoxlayan taymer qur
chrome.runtime.onInstalled.addListener(() => {
    chrome.alarms.create("sa_check_discounts", { periodInMinutes: 15 });
    checkDiscountsAndNotify();
});

chrome.runtime.onStartup.addListener(() => {
    checkDiscountsAndNotify();
});

chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === "sa_check_discounts") {
        checkDiscountsAndNotify();
    }
});

// Notification kliklənəndə birbaşa məhsulun mağaza səhifəsini aç
chrome.notifications.onClicked.addListener((notificationId) => {
    chrome.storage.local.get(["sa_notif_urls"], (res) => {
        const urls = res.sa_notif_urls || {};
        if (urls[notificationId]) {
            chrome.tabs.create({ url: urls[notificationId] });
        }
    });
});

async function checkDiscountsAndNotify() {
    chrome.storage.local.get(["sa_user_token", "sa_notified_map", "sa_notif_urls"], async (storage) => {
        const token = storage.sa_user_token;
        if (!token) return;

        const notifiedMap = storage.sa_notified_map || {};
        const notifUrls = storage.sa_notif_urls || {};

        try {
            const res = await fetch(`${API_BASE}/discounts`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            if (!res.ok) return;

            const items = await res.json();
            if (!Array.isArray(items)) return;

            // Extension ikonunun üzərində say göstər
            chrome.action.setBadgeText({ text: items.length > 0 ? String(items.length) : "" });
            chrome.action.setBadgeBackgroundColor({ color: "#ef4444" });

            let updated = false;
            for (const item of items) {
                const key = `${item.id}_${item.priceDropped ? item.discountPercent : 0}_${item.restocked ? 1 : 0}_${item.currentPrice}`;
                if (notifiedMap[key]) continue;

                const cur = item.currency || "AZN";
                const notifId = `sa_alert_${item.id}_${Date.now()}`;

                let title = "";
                let message = "";
                if (item.restocked && item.priceDropped) {
                    title = `🎉 Stoka Düşdü və -${item.discountPercent}\% Endirim! —${item.customTitle}`;
                    message = `Köhnə: ${item.previousPrice}${cur} ➔ Yeni: ${item.currentPrice}${cur}`;
                } else if (item.restocked) {
                    title = `📦 Yenidən Stokda! — ${item.customTitle}`;
                    message = item.currentPrice ? `Cari qiymət: ${item.currentPrice}${cur}` : "Məhsul yenidən satışdadır!";
                } else {
                    title = `🔥 ${item.discountPercent}\% Endirim! —${item.customTitle}`;
                    message = `Köhnə qiymət: ${item.previousPrice}${cur} ➔ Yeni qiymət: ${item.currentPrice}${cur}`;
                }

                chrome.notifications.create(notifId, {
                    type: "basic",
                    iconUrl: "images/nebula.jpeg",
                    title,
                    message,
                    priority: 2
                });

                notifiedMap[key] = true;
                if (item.sourceUrl) notifUrls[notifId] = item.sourceUrl;
                updated = true;
            }

            if (updated) {
                chrome.storage.local.set({ sa_notified_map: notifiedMap, sa_notif_urls: notifUrls });
            }
        } catch (err) {
            console.error("[SA Background] Endirim yoxlama xətası:", err);
        }
    });
}