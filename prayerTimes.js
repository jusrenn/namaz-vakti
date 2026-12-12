// SPDX-License-Identifier: GPL-2.0-or-later
// Namaz Vakti — https://github.com/jusrenn/namaz-vakti

// Diyanet'ten namaz vakitlerini alma, ayrıştırma ve önbellekleme.
// GNOME Shell'e bağımlı değildir; prefs.js ve testlerden de kullanılabilir.

import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import Soup from 'gi://Soup?version=3.0';

import {_} from './i18n.js';

Gio._promisify(Soup.Session.prototype, 'send_and_read_async');
Gio._promisify(Gio.File.prototype, 'load_contents_async');
Gio._promisify(Gio.File.prototype, 'replace_contents_bytes_async', 'replace_contents_finish');

export const PRAYERS = [
    {key: 'imsak',  tr: 'İmsak',  get name() { return _(this.tr); }},
    {key: 'gunes',  tr: 'Güneş',  get name() { return _(this.tr); }},
    {key: 'ogle',   tr: 'Öğle',   get name() { return _(this.tr); }},
    {key: 'ikindi', tr: 'İkindi', get name() { return _(this.tr); }},
    {key: 'aksam',  tr: 'Akşam',  get name() { return _(this.tr); }},
    {key: 'yatsi',  tr: 'Yatsı',  get name() { return _(this.tr); }},
];

// Şehir sayfası: /tr-TR/<id> -> /tr-TR/<id>/<şehir>-icin-namaz-vakti adresine yönlenir.
// Sayfada haftalık, aylık (bugünden itibaren 30 gün) ve yıllık vakit tabloları bulunur.
const BASE_URL = 'https://namazvakitleri.diyanet.gov.tr/tr-TR/';

// Önbellekte bugünden itibaren bu kadar günden az kalırsa sayfa yeniden indirilir.
const MIN_DAYS_AHEAD = 7;

const MONTHS = {
    'Ocak': 1, 'Şubat': 2, 'Mart': 3, 'Nisan': 4, 'Mayıs': 5, 'Haziran': 6,
    'Temmuz': 7, 'Ağustos': 8, 'Eylül': 9, 'Ekim': 10, 'Kasım': 11, 'Aralık': 12,
};

function cleanCell(html) {
    return html
        .replace(/<[^>]*>/g, '')
        .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
        .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/\s+/g, ' ')
        .trim();
}

/**
 * Diyanet şehir sayfasındaki tüm vakit tablolarını okur.
 * Satır biçimi: Miladi tarih | Hicri tarih | İmsak | Güneş | Öğle | İkindi | Akşam | Yatsı
 *
 * @param {string} html
 * @returns {Object<string, {date: string, hijri: string, times: string[]}>} 'YYYY-MM-DD' anahtarlı
 */
export function parseDiyanetHtml(html) {
    const days = {};
    for (const [, row] of html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
        const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map(m => cleanCell(m[1]));
        if (cells.length < 8)
            continue;

        const dm = cells[0].match(/^(\d{1,2})\s+(\S+)\s+(\d{4})/);
        if (!dm || !MONTHS[dm[2]])
            continue;

        const times = cells.slice(2, 8);
        if (!times.every(t => /^\d{2}:\d{2}$/.test(t)))
            continue;

        const key = `${dm[3]}-${String(MONTHS[dm[2]]).padStart(2, '0')}-${dm[1].padStart(2, '0')}`;
        days[key] = {date: cells[0], hijri: cells[1], times};
    }
    return days;
}

export function dateKey(dateTime) {
    return dateTime.format('%Y-%m-%d');
}

export function needsRefresh(days, todayKey) {
    return Object.keys(days).filter(k => k >= todayKey).length < MIN_DAYS_AHEAD;
}

function readJson(extensionPath, name) {
    const [, bytes] = GLib.file_get_contents(GLib.build_filenamev([extensionPath, name]));
    return JSON.parse(new TextDecoder().decode(bytes));
}

/** Varsayılan şehir listesi (cities.json) — favoriler hiç düzenlenmemişse kullanılır. */
export function loadDefaultCities(extensionPath) {
    return readJson(extensionPath, 'cities.json');
}

/** Ülkeler ve saat dilimleri (countries.json). */
export function loadCountries(extensionPath) {
    return readJson(extensionPath, 'countries.json');
}

/** Ayarlardaki favori şehirler; boş ya da bozuksa varsayılan liste. */
export function loadFavorites(settings, extensionPath) {
    try {
        const list = JSON.parse(settings.get_string('favorites') || '[]');
        if (Array.isArray(list) && list.length > 0)
            return list;
    } catch {}
    return loadDefaultCities(extensionPath);
}

// Türkçe büyük/küçük harf kuralları yalnızca Türkçe adlara uygulanır
// (yoksa "HELSINKI" -> "Helsınkı" olur).
const TURKISH_COUNTRIES = new Set(['2', '1']); // Türkiye, Kuzey Kıbrıs

/** Diyanet'in BÜYÜK HARF adlarını "Baş Harfi Büyük" yapar. */
export function prettyName(name, countryId) {
    const lang = TURKISH_COUNTRIES.has(String(countryId)) ? 'tr' : 'en';
    return name.trim().toLocaleLowerCase(lang)
        .replace(/(?<=^|[\s(\-/])\p{L}/gu, ch => ch.toLocaleUpperCase(lang));
}

const REGION_URL = 'https://namazvakitleri.diyanet.gov.tr/tr-TR/home/GetRegList';

export class PrayerTimesProvider {
    constructor() {
        this._session = new Soup.Session({
            timeout: 20,
            user_agent: 'Mozilla/5.0 (X11; Linux x86_64) NamazVakti-GNOME/1',
        });
        this._cacheDir = GLib.build_filenamev([GLib.get_user_cache_dir(), 'namaz-vakti']);
    }

    destroy() {
        this._session?.abort();
        this._session = null;
    }

    _cacheFile(id) {
        return Gio.File.new_for_path(GLib.build_filenamev([this._cacheDir, `${id}.json`]));
    }

    async loadCache(id) {
        try {
            const [bytes] = await this._cacheFile(id).load_contents_async(null);
            return JSON.parse(new TextDecoder().decode(bytes)).days ?? {};
        } catch {
            return {};
        }
    }

    async _saveCache(id, days) {
        GLib.mkdir_with_parents(this._cacheDir, 0o755);
        const json = JSON.stringify({updated: GLib.DateTime.new_now_utc().format_iso8601(), days});
        const bytes = new GLib.Bytes(new TextEncoder().encode(json));
        await this._cacheFile(id).replace_contents_bytes_async(
            bytes, null, false, Gio.FileCreateFlags.REPLACE_DESTINATION, null);
    }

    async fetch(id, cancellable = null) {
        const message = Soup.Message.new('GET', `${BASE_URL}${id}`);
        message.request_headers.append('Accept', 'text/html');
        message.request_headers.append('Accept-Language', 'tr-TR,tr;q=0.9');

        const bytes = await this._session.send_and_read_async(message, GLib.PRIORITY_DEFAULT, cancellable);
        const status = message.get_status();
        if (status !== Soup.Status.OK)
            throw new Error(`Diyanet HTTP ${status}`);

        const days = parseDiyanetHtml(new TextDecoder().decode(bytes.get_data()));
        if (Object.keys(days).length === 0)
            throw new Error('Diyanet sayfasında vakit tablosu bulunamadı');
        return days;
    }

    async _getJson(url, cancellable) {
        const message = Soup.Message.new('GET', url);
        message.request_headers.append('Accept', 'application/json');
        const bytes = await this._session.send_and_read_async(message, GLib.PRIORITY_DEFAULT, cancellable);
        if (message.get_status() !== Soup.Status.OK)
            throw new Error(`Diyanet HTTP ${message.get_status()}`);
        return JSON.parse(new TextDecoder().decode(bytes.get_data()));
    }

    /**
     * Bir ülkenin illeri. Bazı ülkelerde (ör. Finlandiya) il tek olur ve
     * ilçeler de aynı yanıtta gelir.
     * @returns {{states: {id, name}[], districts: {id, name}[]|null}}
     */
    async fetchStates(countryId, cancellable = null) {
        const d = await this._getJson(
            `${REGION_URL}?ChangeType=country&CountryId=${countryId}&Culture=tr-TR`, cancellable);
        return {
            states: (d.StateList ?? []).map(s => ({id: s.SehirID, name: s.SehirAdi})),
            districts: d.StateRegionList?.length
                ? d.StateRegionList.map(r => ({id: r.IlceID, name: r.IlceAdi}))
                : null,
        };
    }

    /** Bir ilin ilçeleri. */
    async fetchDistricts(countryId, stateId, cancellable = null) {
        const d = await this._getJson(
            `${REGION_URL}?ChangeType=state&CountryId=${countryId}&StateId=${stateId}&Culture=tr-TR`, cancellable);
        return (d.StateRegionList ?? []).map(r => ({id: r.IlceID, name: r.IlceAdi}));
    }

    /**
     * Sayfayı indirir, önbellekle birleştirir, `keepFromKey` öncesini atar ve kaydeder.
     */
    async refresh(id, keepFromKey, cancellable = null) {
        const fresh = await this.fetch(id, cancellable);
        const merged = {...await this.loadCache(id), ...fresh};
        const days = {};
        for (const key of Object.keys(merged).sort()) {
            if (key >= keepFromKey)
                days[key] = merged[key];
        }
        await this._saveCache(id, days);
        return days;
    }
}
