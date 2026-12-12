// SPDX-License-Identifier: GPL-2.0-or-later
// Namaz Vakti — https://github.com/jusrenn/namaz-vakti

// Dil desteği: ayarlardaki seçim (Otomatik / Türkçe / English).
// Otomatik: sistem dili Türkçe ise Türkçe, değilse İngilizce.
// Metinler Türkçe yazılır; _() İngilizce karşılığını döndürür.
// {0}, {1} … yer tutucuları verilen değerlerle doldurulur.

import GLib from 'gi://GLib';

const firstLanguage = GLib.get_language_names().find(l => l !== 'C' && l !== 'POSIX') ?? 'en';
export const SYSTEM_LANG = firstLanguage.toLowerCase().startsWith('tr') ? 'tr' : 'en';

export let LANG = SYSTEM_LANG;
export let IS_TURKISH = LANG === 'tr';

/** 'auto' | 'tr' | 'en' */
export function setLanguage(choice) {
    LANG = choice === 'tr' || choice === 'en' ? choice : SYSTEM_LANG;
    IS_TURKISH = LANG === 'tr';
}

const EN = {
    // Vakitler
    'İmsak': 'Fajr',
    'Güneş': 'Sunrise',
    'Öğle': 'Dhuhr',
    'İkindi': 'Asr',
    'Akşam': 'Maghrib',
    'Yatsı': 'Isha',

    // Süre
    '{0} sa {1} dk': '{0} h {1} min',
    '{0} sa': '{0} h',
    '{0} dk': '{0} min',

    // Uzantı adı
    'Namaz Vakti': 'Prayer Times',

    // Menü
    'Şehir: {0}': 'City: {0}',
    'Vakitleri güncelle': 'Update prayer times',
    'Güncelleniyor…': 'Updating…',
    'Ayarlar': 'Settings',
    'Vakitler yükleniyor…': 'Loading prayer times…',
    'Vakitler alınamadı, tekrar denenecek.': 'Could not get prayer times; will retry.',
    'Saatler {0} yerel saatine göredir.': 'Times are shown in {0} local time.',

    // Bildirimler
    'Güneş doğdu': 'Sunrise',
    '{0} · {1} — sabah namazı vakti çıktı': '{0} · {1} — Fajr time has ended',
    '{0} vakti girdi': 'It is time for {0}',
    '{0} · {1} — sonraki: {2} {3}': '{0} · {1} — next: {2} {3}',
    'Güneşin doğmasına {0} dk kaldı': '{0} min until sunrise',
    '{0} vaktine {1} dk kaldı': '{1} min until {0}',

    // Ayarlar: sekmeler
    'Şehirler': 'Cities',
    'Görünüm': 'Appearance',
    'Bildirimler': 'Notifications',

    // Ayarlar: şehirler
    'Şehirlerim': 'My cities',
    'Üst bar menüsünden tek tıkla geçebileceğiniz şehirler. Seçili olan, vakitleri gösterilen şehirdir.':
        'Cities you can switch between from the top bar menu. The selected one is the city whose times are shown.',
    'Yaklaşık vakit': 'Approximate times',
    'Listeden çıkar': 'Remove from list',
    '{0} listeden çıkarıldı': '{0} removed',
    'Şehir ekle': 'Add a city',
    'Ülke, il ve ilçeyi seçip ekleyin.': 'Choose a country, province and district, then add it.',
    'Ülke': 'Country',
    'İl': 'Province',
    'İlçe': 'District',
    'Saat dilimi': 'Time zone',
    'Bu ülkede birden fazla saat dilimi var; şehrin saat dilimini seçin':
        'This country has several time zones; choose the one for this city',
    'Ekle': 'Add',
    'Seçili ilçeyi listeye ekle': 'Add the selected district to your list',
    'İller yükleniyor…': 'Loading provinces…',
    'İlçeler yükleniyor…': 'Loading districts…',
    'İller alınamadı. İnternet bağlantınızı kontrol edin.': 'Could not load provinces. Check your internet connection.',
    'İlçeler alınamadı. İnternet bağlantınızı kontrol edin.': 'Could not load districts. Check your internet connection.',
    '{0} eklendi ve seçildi': '{0} added and selected',
    'Şehir listesi ve vakitler Diyanet İşleri Başkanlığı’nın namazvakitleri.diyanet.gov.tr sitesinden alınır. Vakitler yaklaşık bir ay için önbelleğe kaydedilir; internet olmadan da çalışır.':
        'The city list and prayer times come from namazvakitleri.diyanet.gov.tr, the site of the Presidency of Religious Affairs of Türkiye (Diyanet). Times are cached for about a month, so the extension also works offline.',

    // Ayarlar: görünüm
    'Üst bar': 'Top bar',
    'Üst barda ne gösterilsin?': 'What should the top bar show?',
    'Yaklaşan vakit ve kalan süre': 'Next prayer and time left',
    'Yaklaşan vakit ve saati': 'Next prayer and its time',
    'Yalnızca kalan süre': 'Time left only',
    'Tüm vakitler': 'All prayer times',
    'Yalnızca simge': 'Icon only',
    'Vakit simgesi': 'Prayer icon',
    'Vaktin simgesini metnin yanında göster': 'Show the prayer icon next to the text',
    'Kısa süre biçimi': 'Short time format',
    'Kalan süreyi “1 sa 23 dk” yerine “1:23” olarak göster': 'Show time left as “1:23” instead of “1 h 23 min”',
    'Konum': 'Position',
    'Dil': 'Language',
    'Uzantının dili': 'Extension language',
    'Otomatik (sistem dili)': 'Automatic (system language)',
    'Sol': 'Left',
    'Orta': 'Center',
    'Sağ': 'Right',

    // Ayarlar: bildirimler
    'Bildirimler sessizdir; ses çalınmaz.': 'Notifications are silent; no sound is played.',
    'Vakit girince bildir': 'Notify at prayer time',
    'Her namaz vakti girdiğinde bildirim göster': 'Show a notification when each prayer time begins',
    'Güneş vakti': 'Sunrise',
    'Güneş doğduğunda (sabah namazı vakti çıkınca) da bildir': 'Also notify at sunrise (when Fajr time ends)',
    'Önceden hatırlat': 'Remind in advance',
    'Vakitten kaç dakika önce hatırlatılsın (0 = kapalı)': 'Minutes before the prayer time (0 = off)',
};

/** Türkçe metni seçili dile çevirir ve {0}, {1} … yer tutucularını doldurur. */
export function _(text, ...args) {
    const t = IS_TURKISH ? text : (EN[text] ?? text);
    return args.length ? t.replace(/\{(\d+)\}/g, (m, i) => (i < args.length ? String(args[i]) : m)) : t;
}

/** Şehre ait açıklama (ör. Kuusamo'nun yaklaşık vakit notu), seçili dilde. */
export function cityNote(city) {
    return (IS_TURKISH ? city.note : city.noteEn ?? city.note) ?? '';
}

// ---- Tarihler ----

const MONTHS_TR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
    'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS_TR = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
const DAYS_EN = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

// Diyanet'in yazımıyla Hicri aylar
const HIJRI_EN = {
    'Muharrem': 'Muharram',
    'Safer': 'Safar',
    'Rebiulevvel': 'Rabi al-Awwal',
    'Rebiulahir': 'Rabi al-Thani',
    'Cemaziyelevvel': 'Jumada al-Awwal',
    'Cemaziyelahir': 'Jumada al-Thani',
    'Recep': 'Rajab',
    'Şaban': 'Shaban',
    'Ramazan': 'Ramadan',
    'Şevval': 'Shawwal',
    'Zilkade': 'Dhu al-Qadah',
    'Zilhicce': 'Dhu al-Hijjah',
};

/** GLib.DateTime -> "12 Aralık 2026 Cumartesi" / "Saturday, 12 December 2026" */
export function formatGregorian(dt) {
    const d = dt.get_day_of_month();
    const m = dt.get_month() - 1;
    const w = dt.get_day_of_week() - 1;
    const y = dt.get_year();
    return IS_TURKISH
        ? `${d} ${MONTHS_TR[m]} ${y} ${DAYS_TR[w]}`
        : `${DAYS_EN[w]}, ${d} ${MONTHS_EN[m]} ${y}`;
}

/** Diyanet'in "3 Recep 1448" metnini seçili dile çevirir. */
export function formatHijri(text) {
    if (IS_TURKISH || !text)
        return text;
    return text.replace(/\p{L}+/u, w => HIJRI_EN[w] ?? w);
}
