// SPDX-License-Identifier: GPL-2.0-or-later
// Namaz Vakti — https://github.com/jusrenn/namaz-vakti

import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {PrayerTimesProvider, loadFavorites, prettyName} from './prayerTimes.js';
import {_, IS_TURKISH, LANG, cityNote, setLanguage} from './i18n.js';
import {makeSearchable} from './searchableCombo.js';

// Ülkeler ve saat dilimleri (countries.json). Yalnızca ayarlar penceresinde okunur.
function loadCountries(extensionPath) {
    const [, bytes] = GLib.file_get_contents(GLib.build_filenamev([extensionPath, 'countries.json']));
    return JSON.parse(new TextDecoder().decode(bytes));
}

function countryLabel(c) {
    return IS_TURKISH ? prettyName(c.name, c.id) : (c.en ?? prettyName(c.name, c.id));
}

function comboRow(settings, key, title, subtitle, options) {
    const row = new Adw.ComboRow({
        title,
        subtitle: subtitle ?? '',
        model: Gtk.StringList.new(options.map(o => o[1])),
    });
    const sync = () => {
        const idx = options.findIndex(o => o[0] === settings.get_string(key));
        if (idx >= 0 && row.selected !== idx)
            row.selected = idx;
    };
    sync();
    row.connect('notify::selected', () => {
        const value = options[row.selected]?.[0];
        if (value && value !== settings.get_string(key))
            settings.set_string(key, value);
    });
    const id = settings.connect(`changed::${key}`, sync);
    row.connect('destroy', () => settings.disconnect(id));
    return row;
}

function switchRow(settings, key, title, subtitle) {
    const row = new Adw.SwitchRow({title, subtitle: subtitle ?? ''});
    settings.bind(key, row, 'active', Gio.SettingsBindFlags.DEFAULT);
    return row;
}

function disconnectOnDestroy(widget, settings, ...ids) {
    widget.connect('destroy', () => ids.forEach(id => settings.disconnect(id)));
}

export default class NamazVaktiPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        window._settings = settings;
        window.set_default_size(600, 720);
        window.search_enabled = false;

        this._provider = new PrayerTimesProvider();
        this._cancellable = new Gio.Cancellable();
        window.connect('close-request', () => {
            this._cancellable.cancel();
            this._provider.destroy();
            return false;
        });

        setLanguage(settings.get_string('language'));

        let pages = [];
        const buildPages = () => {
            pages.forEach(p => window.remove(p));
            pages = [
                this._buildCitiesPage(window, settings),
                this._buildPanelPage(settings),
                this._buildNotifyPage(settings),
            ];
            pages.forEach(p => window.add(p));
        };
        buildPages();

        // Dil değişince sayfaları yeni dilde yeniden kur; dil seçicinin kendi
        // sinyalinin içinden silinmemesi için bir sonraki boşta yap.
        let rebuildId = 0;
        const languageId = settings.connect('changed::language', () => {
            setLanguage(settings.get_string('language'));
            if (rebuildId)
                return;
            rebuildId = GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
                rebuildId = 0;
                buildPages();
                window.visible_page = pages[1]; // Görünüm sekmesinde kal
                return GLib.SOURCE_REMOVE;
            });
        });
        window.connect('close-request', () => {
            settings.disconnect(languageId);
            if (rebuildId)
                GLib.source_remove(rebuildId);
            return false;
        });
    }

    // ---------------- Şehirler ----------------

    _buildCitiesPage(window, settings) {
        const page = new Adw.PreferencesPage({title: _('Şehirler'), icon_name: 'mark-location-symbolic'});

        // --- Favoriler ---
        const favGroup = new Adw.PreferencesGroup({
            title: _('Şehirlerim'),
            description: _('Üst bar menüsünden tek tıkla geçebileceğiniz şehirler. Seçili olan, vakitleri gösterilen şehirdir.'),
        });
        page.add(favGroup);

        const countryById = new Map(loadCountries(this.path).map(c => [c.id, c]));
        let favRows = [];
        const getFavorites = () => loadFavorites(settings);
        const saveFavorites = list => settings.set_string('favorites', JSON.stringify(list));

        const renderFavorites = () => {
            favRows.forEach(r => favGroup.remove(r));
            favRows = [];
            const list = getFavorites();
            const current = settings.get_string('city-id');
            let group = null;

            for (const city of list) {
                // Ülke adı kayıttaki dilden bağımsız, seçili dilde gösterilsin
                const countryInfo = countryById.get(String(city.countryId));
                const country = countryInfo ? countryLabel(countryInfo) : city.country;
                const parts = [];
                if (city.state && city.state !== city.name && city.state !== city.country &&
                    city.state.toLocaleLowerCase('tr') !== countryInfo?.name.toLocaleLowerCase('tr'))
                    parts.push(city.state);
                if (country)
                    parts.push(country);
                const subtitle = [parts.join(', '), city.tz, cityNote(city) ? _('Yaklaşık vakit') : null]
                    .filter(Boolean).join(' · ');

                const row = new Adw.ActionRow({title: city.name, subtitle, activatable: true});

                const check = new Gtk.CheckButton({active: city.id === current, valign: Gtk.Align.CENTER});
                if (group)
                    check.set_group(group);
                else
                    group = check;
                check.connect('toggled', () => {
                    if (check.active && settings.get_string('city-id') !== city.id)
                        settings.set_string('city-id', city.id);
                });
                row.add_prefix(check);
                row.activatable_widget = check;

                const del = new Gtk.Button({
                    icon_name: 'user-trash-symbolic',
                    valign: Gtk.Align.CENTER,
                    css_classes: ['flat'],
                    tooltip_text: _('Listeden çıkar'),
                    sensitive: list.length > 1,
                });
                del.connect('clicked', () => {
                    const rest = getFavorites().filter(c => c.id !== city.id);
                    if (rest.length === 0)
                        return;
                    if (settings.get_string('city-id') === city.id)
                        settings.set_string('city-id', rest[0].id);
                    saveFavorites(rest);
                    window.add_toast(new Adw.Toast({title: _('{0} listeden çıkarıldı', city.name), timeout: 2}));
                });
                row.add_suffix(del);

                favGroup.add(row);
                favRows.push(row);
            }
        };
        renderFavorites();
        // Satırlar kendi sinyal işleyicilerinin içinden silinmesin diye yeniden çizimi ertele
        let renderId = 0;
        const scheduleRender = () => {
            if (!renderId) {
                renderId = GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
                    renderId = 0;
                    renderFavorites();
                    return GLib.SOURCE_REMOVE;
                });
            }
        };
        disconnectOnDestroy(favGroup, settings,
            settings.connect('changed::favorites', scheduleRender),
            settings.connect('changed::city-id', scheduleRender));
        favGroup.connect('destroy', () => {
            if (renderId)
                GLib.source_remove(renderId);
        });

        // --- Şehir ekle ---
        page.add(this._buildAddGroup(window, settings, getFavorites, saveFavorites));

        const sourceGroup = new Adw.PreferencesGroup({
            description: _('Şehir listesi ve vakitler Diyanet İşleri Başkanlığı’nın namazvakitleri.diyanet.gov.tr sitesinden alınır. Vakitler yaklaşık bir ay için önbelleğe kaydedilir; internet olmadan da çalışır.'),
        });
        page.add(sourceGroup);

        return page;
    }

    _buildAddGroup(window, settings, getFavorites, saveFavorites) {
        const group = new Adw.PreferencesGroup({
            title: _('Şehir ekle'),
            description: _('Ülke, il ve ilçeyi seçip ekleyin.'),
        });

        const countries = loadCountries(this.path)
            .map(c => ({...c, label: countryLabel(c)}))
            .sort((a, b) => a.label.localeCompare(b.label, LANG));

        const countryRow = new Adw.ComboRow({
            title: _('Ülke'),
            model: Gtk.StringList.new(countries.map(c => c.label)),
            enable_search: true,
        });
        const stateRow = new Adw.ComboRow({title: _('İl'), model: Gtk.StringList.new([]), enable_search: true, sensitive: false});
        const districtRow = new Adw.ComboRow({title: _('İlçe'), model: Gtk.StringList.new([]), enable_search: true, sensitive: false});
        const tzRow = new Adw.ComboRow({
            title: _('Saat dilimi'),
            subtitle: _('Bu ülkede birden fazla saat dilimi var; şehrin saat dilimini seçin'),
            model: Gtk.StringList.new([]),
            enable_search: true,
            visible: false,
        });
        [countryRow, stateRow, districtRow, tzRow].forEach(makeSearchable);

        const addButton = new Gtk.Button({
            label: _('Ekle'),
            valign: Gtk.Align.CENTER,
            css_classes: ['suggested-action'],
            sensitive: false,
        });
        const spinner = new Gtk.Spinner({valign: Gtk.Align.CENTER, visible: false});
        const IDLE_TEXT = _('Seçili ilçeyi listeye ekle');
        const addRow = new Adw.ActionRow({title: IDLE_TEXT});
        addRow.add_suffix(spinner);
        addRow.add_suffix(addButton);

        [countryRow, stateRow, districtRow, tzRow, addRow].forEach(r => group.add(r));

        let states = [];
        let districts = [];
        let zones = [];
        let request = 0;
        let silent = false; // model değiştirirken notify::selected'ı yok say

        const setModel = (row, labels, selected = 0) => {
            silent = true;
            row.model = Gtk.StringList.new(labels);
            row.selected = labels.length ? selected : Gtk.INVALID_LIST_POSITION;
            silent = false;
        };

        const setBusy = (busy, message = '') => {
            spinner.visible = busy;
            spinner.spinning = busy;
            addRow.title = message || IDLE_TEXT;
            updateAdd();
        };

        const updateAdd = () => {
            addButton.sensitive = !spinner.visible && districts.length > 0 &&
                districtRow.selected < districts.length &&
                (!tzRow.visible || tzRow.selected < zones.length);
        };

        const country = () => countries[countryRow.selected];

        const showDistricts = list => {
            const c = country();
            districts = list.map(d => ({...d, label: prettyName(d.name, c.id)}));
            const st = states[stateRow.selected];
            // İl merkezi varsa onu öne seç (ör. Eskişehir → Eskişehir)
            let idx = st ? districts.findIndex(d => d.name === st.name) : -1;
            if (idx < 0)
                idx = 0;
            setModel(districtRow, districts.map(d => d.label), idx);
            districtRow.sensitive = districts.length > 0;
        };

        const loadDistricts = async () => {
            const c = country();
            const st = states[stateRow.selected];
            if (!c || !st)
                return;
            const my = ++request;
            districts = [];
            setModel(districtRow, []);
            districtRow.sensitive = false;
            setBusy(true, _('İlçeler yükleniyor…'));
            try {
                const list = await this._provider.fetchDistricts(c.id, st.id, this._cancellable);
                if (my !== request)
                    return;
                showDistricts(list);
                setBusy(false);
            } catch (e) {
                if (my === request && !e.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED))
                    setBusy(false, _('İlçeler alınamadı. İnternet bağlantınızı kontrol edin.'));
            }
        };

        const loadStates = async () => {
            const c = country();
            if (!c)
                return;
            const my = ++request;
            states = [];
            districts = [];
            setModel(stateRow, []);
            setModel(districtRow, []);
            stateRow.sensitive = districtRow.sensitive = false;

            // Saat dilimi
            zones = c.zones ?? [];
            tzRow.visible = !c.tz && zones.length > 0;
            if (tzRow.visible) {
                const local = GLib.TimeZone.new_local().get_identifier();
                const idx = Math.max(0, zones.indexOf(local));
                setModel(tzRow, zones, idx);
            }

            setBusy(true, _('İller yükleniyor…'));
            try {
                const res = await this._provider.fetchStates(c.id, this._cancellable);
                if (my !== request)
                    return;
                // Tek ilin adı ülke adıysa (ör. FINLANDIYA) ülkenin seçili dildeki adını göster
                const sameAsCountry = s => s.name.toLocaleLowerCase('tr') === c.name.toLocaleLowerCase('tr');
                states = res.states.map(s => ({...s, label: sameAsCountry(s) ? c.label : prettyName(s.name, c.id)}));
                setModel(stateRow, states.map(s => s.label), 0);
                stateRow.sensitive = states.length > 1;
                if (res.districts) {
                    showDistricts(res.districts);
                    setBusy(false);
                } else {
                    setBusy(false);
                    await loadDistricts();
                }
            } catch (e) {
                if (my === request && !e.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED))
                    setBusy(false, _('İller alınamadı. İnternet bağlantınızı kontrol edin.'));
            }
        };

        countryRow.connect('notify::selected', () => {
            if (!silent)
                loadStates();
        });
        stateRow.connect('notify::selected', () => {
            if (!silent)
                loadDistricts();
        });
        districtRow.connect('notify::selected', updateAdd);
        tzRow.connect('notify::selected', updateAdd);

        addButton.connect('clicked', () => {
            const c = country();
            const st = states[stateRow.selected];
            const d = districts[districtRow.selected];
            if (!c || !d)
                return;
            const list = getFavorites();
            if (!list.some(f => f.id === d.id)) {
                list.push({
                    id: d.id,
                    name: d.label,
                    state: st?.label,
                    country: c.label,
                    countryId: c.id,
                    tz: tzRow.visible ? zones[tzRow.selected] : c.tz,
                });
                saveFavorites(list);
                window.add_toast(new Adw.Toast({title: _('{0} eklendi ve seçildi', d.label), timeout: 2}));
            }
            settings.set_string('city-id', d.id);
        });

        // Başlangıç: seçili şehrin ülkesi, yoksa Türkiye
        const currentCity = getFavorites().find(f => f.id === settings.get_string('city-id'));
        let start = countries.findIndex(c => c.id === (currentCity?.countryId ?? '2'));
        if (start < 0)
            start = 0;
        setModel(countryRow, countries.map(c => c.label), start);
        loadStates();

        return group;
    }

    // ---------------- Üst bar ----------------

    _buildPanelPage(settings) {
        const page = new Adw.PreferencesPage({title: _('Görünüm'), icon_name: 'preferences-desktop-display-symbolic'});

        const panelGroup = new Adw.PreferencesGroup({title: _('Üst bar')});
        panelGroup.add(comboRow(settings, 'panel-mode', _('Görünüm'), _('Üst barda ne gösterilsin?'), [
            ['next-remaining', _('Yaklaşan vakit ve kalan süre')],
            ['next-time', _('Yaklaşan vakit ve saati')],
            ['remaining', _('Yalnızca kalan süre')],
            ['all', _('Tüm vakitler')],
            ['icon', _('Yalnızca simge')],
        ]));
        const iconRow = switchRow(settings, 'panel-show-icon', _('Vakit simgesi'), _('Vaktin simgesini metnin yanında göster'));
        panelGroup.add(iconRow);
        panelGroup.add(switchRow(settings, 'compact-countdown', _('Kısa süre biçimi'),
            _('Kalan süreyi “1 sa 23 dk” yerine “1:23” olarak göster')));
        panelGroup.add(comboRow(settings, 'panel-position', _('Konum'), null, [
            ['left', _('Sol')],
            ['center', _('Orta')],
            ['right', _('Sağ')],
        ]));
        const syncIconRow = () => {
            iconRow.sensitive = settings.get_string('panel-mode') !== 'icon';
        };
        syncIconRow();
        disconnectOnDestroy(panelGroup, settings, settings.connect('changed::panel-mode', syncIconRow));
        page.add(panelGroup);

        const languageGroup = new Adw.PreferencesGroup({title: _('Dil')});
        // Dil adları her zaman kendi dillerinde yazılır
        languageGroup.add(comboRow(settings, 'language', _('Uzantının dili'), null, [
            ['auto', _('Otomatik (sistem dili)')],
            ['tr', 'Türkçe'],
            ['en', 'English'],
        ]));
        page.add(languageGroup);

        return page;
    }

    // ---------------- Bildirimler ----------------

    _buildNotifyPage(settings) {
        const page = new Adw.PreferencesPage({
            title: _('Bildirimler'),
            icon_name: 'preferences-system-notifications-symbolic',
        });
        const group = new Adw.PreferencesGroup({
            title: _('Bildirimler'),
            description: _('Bildirimler sessizdir; ses çalınmaz.'),
        });
        group.add(switchRow(settings, 'notify-enabled', _('Vakit girince bildir'),
            _('Her namaz vakti girdiğinde bildirim göster')));

        const sunriseRow = switchRow(settings, 'notify-sunrise', _('Güneş vakti'),
            _('Güneş doğduğunda (sabah namazı vakti çıkınca) da bildir'));
        settings.bind('notify-enabled', sunriseRow, 'sensitive', Gio.SettingsBindFlags.GET);
        group.add(sunriseRow);

        const beforeRow = new Adw.SpinRow({
            title: _('Önceden hatırlat'),
            subtitle: _('Vakitten kaç dakika önce hatırlatılsın (0 = kapalı)'),
            adjustment: new Gtk.Adjustment({lower: 0, upper: 60, step_increment: 5, page_increment: 10}),
        });
        settings.bind('notify-before', beforeRow, 'value', Gio.SettingsBindFlags.DEFAULT);
        settings.bind('notify-enabled', beforeRow, 'sensitive', Gio.SettingsBindFlags.GET);
        group.add(beforeRow);

        page.add(group);
        return page;
    }
}
