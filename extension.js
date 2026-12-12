// SPDX-License-Identifier: GPL-2.0-or-later
// Namaz Vakti — https://github.com/jusrenn/namaz-vakti

import GObject from 'gi://GObject';
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import St from 'gi://St';
import Clutter from 'gi://Clutter';
import Pango from 'gi://Pango';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import * as MessageTray from 'resource:///org/gnome/shell/ui/messageTray.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

import {PRAYERS, PrayerTimesProvider, dateKey, needsRefresh, loadFavorites} from './prayerTimes.js';
import {_, cityNote, formatGregorian, formatHijri, setLanguage} from './i18n.js';

const RETRY_DELAYS = [60, 300, 900, 1800]; // saniye
const NOTIFY_WINDOW = 180; // vakit girdikten sonra bu kadar saniye içinde bildirim gösterilir
const DIM_OPACITY = 140;
// Süsleme yokken de yer ayır ki simgeler hizalı kalsın (GNOME 46+ HIDDEN)
const NO_ORNAMENT = PopupMenu.Ornament.HIDDEN ?? PopupMenu.Ornament.NONE;

function formatRemaining(minutes, compact) {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    if (compact)
        return `${h}:${String(m).padStart(2, '0')}`;
    if (h === 0)
        return _('{0} dk', m);
    if (m === 0)
        return _('{0} sa', h);
    return _('{0} sa {1} dk', h, m);
}

function makeVBox(props = {}) {
    const box = new St.BoxLayout(props);
    if ('orientation' in box)
        box.orientation = Clutter.Orientation.VERTICAL;
    else
        box.vertical = true;
    return box;
}

const NamazVaktiIndicator = GObject.registerClass(
class NamazVaktiIndicator extends PanelMenu.Button {
    _init(extension) {
        super._init(0.5, _('Namaz Vakti'));

        this._ext = extension;
        this._settings = extension._settings;
        this._provider = new PrayerTimesProvider();
        this._cancellable = new Gio.Cancellable();
        this._cities = loadFavorites(this._settings);
        this._icons = {};
        for (const p of PRAYERS)
            this._icons[p.key] = this._iconFile(`${p.key}-symbolic.svg`);
        this._appIcon = this._iconFile('namaz-vakti-symbolic.svg');

        this._days = {};
        this._refreshing = false;
        this._error = null;
        this._retryIndex = 0;
        this._retryId = 0;
        this._tickId = 0;
        this._lastDayKey = null;

        this._panelBox = new St.BoxLayout({style_class: 'nv-panel', y_align: Clutter.ActorAlign.CENTER});
        this.add_child(this._panelBox);

        this._buildMenu();

        this._settingsId = this._settings.connect('changed', (_s, key) => this._onSettingChanged(key));
        this._menuOpenId = this.menu.connect('open-state-changed', (_m, open) => {
            if (open)
                this._update();
        });

        this._setCity(this._settings.get_string('city-id'));
        this._buildPanel();
        this._scheduleTick();
    }

    _iconFile(name) {
        return Gio.FileIcon.new(Gio.File.new_for_path(
            GLib.build_filenamev([this._ext.path, 'icons', name])));
    }

    // ---------- Şehir ve veri ----------

    _setCity(id) {
        this._city = this._cities.find(c => c.id === id) ?? this._cities[0];
        this._tz = GLib.TimeZone.new_identifier(this._city.tz) ?? GLib.TimeZone.new_local();
        this._days = {};
        this._error = null;
        this._retryIndex = 0;
        this._clearRetry();
        this._updateCityMenu();
        this._loadCity();
    }

    async _loadCity() {
        const city = this._city;
        const days = await this._provider.loadCache(city.id);
        if (this._destroyed || city !== this._city)
            return;
        this._days = days;
        this._update();
        this._maybeRefresh();
    }

    _maybeRefresh(force = false) {
        if (this._refreshing)
            return;
        if (!force && !needsRefresh(this._days, dateKey(this._now())))
            return;
        this._refresh();
    }

    async _refresh() {
        const city = this._city;
        this._refreshing = true;
        this._clearRetry();
        this._update();
        try {
            const keepFrom = dateKey(this._now().add_days(-1));
            const days = await this._provider.refresh(city.id, keepFrom, this._cancellable);
            if (this._destroyed)
                return;
            if (city === this._city) {
                this._days = days;
                this._error = null;
                this._retryIndex = 0;
            }
        } catch (e) {
            if (this._destroyed || e.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED))
                return;
            console.warn(`[Namaz Vakti] ${city.name} vakitleri alınamadı: ${e.message}`);
            if (city === this._city) {
                this._error = e.message;
                this._scheduleRetry();
            }
        } finally {
            this._refreshing = false;
        }
        if (this._destroyed)
            return;
        if (city !== this._city)
            this._maybeRefresh();
        this._update();
    }

    _scheduleRetry() {
        const delay = RETRY_DELAYS[Math.min(this._retryIndex, RETRY_DELAYS.length - 1)];
        this._retryIndex++;
        this._retryId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, delay, () => {
            this._retryId = 0;
            this._maybeRefresh(true);
            return GLib.SOURCE_REMOVE;
        });
    }

    _clearRetry() {
        if (this._retryId) {
            GLib.source_remove(this._retryId);
            this._retryId = 0;
        }
    }

    // ---------- Zaman hesapları ----------

    _now() {
        return GLib.DateTime.new_now(this._tz);
    }

    _entriesFor(dt) {
        const day = this._days[dateKey(dt)];
        if (!day)
            return null;
        const offset = this._city.offset ?? 0;
        const [y, mo, d] = [dt.get_year(), dt.get_month(), dt.get_day_of_month()];
        return PRAYERS.map((p, i) => {
            const [h, mi] = day.times[i].split(':').map(Number);
            let t = GLib.DateTime.new(this._tz, y, mo, d, h, mi, 0);
            if (offset)
                t = t.add_minutes(offset);
            return {...p, index: i, dt: t, time: t.format('%H:%M')};
        });
    }

    _state() {
        const now = this._now();
        const today = this._entriesFor(now);
        if (!today)
            return null;

        const nextIdx = today.findIndex(p => p.dt.compare(now) > 0);
        let next, current;
        if (nextIdx === -1) {
            const tomorrow = this._entriesFor(now.add_days(1));
            next = tomorrow ? tomorrow[0] : {...today[0], dt: today[0].dt.add_days(1)};
            current = today[today.length - 1];
        } else {
            next = today[nextIdx];
            current = nextIdx > 0 ? today[nextIdx - 1] : this._entriesFor(now.add_days(-1))?.at(-1) ?? null;
        }

        const remaining = Math.max(0, Math.ceil(next.dt.difference(now) / 60e6));
        return {now, today, nextIdx, next, current, remaining, info: this._days[dateKey(now)]};
    }

    // ---------- Zamanlayıcı ----------

    _scheduleTick() {
        const now = GLib.DateTime.new_now_local();
        const ms = Math.ceil((60 - now.get_seconds()) * 1000) + 250;
        this._tickId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
            this._tickId = 0;
            this._tick();
            this._scheduleTick();
            return GLib.SOURCE_REMOVE;
        });
    }

    _tick() {
        const todayKey = dateKey(this._now());
        if (todayKey !== this._lastDayKey) {
            this._lastDayKey = todayKey;
            this._maybeRefresh();
        }
        const st = this._update();
        if (st)
            this._checkNotifications(st);
    }

    // ---------- Bildirimler ----------

    _checkNotifications(st) {
        if (!this._settings.get_boolean('notify-enabled'))
            return;
        const withSunrise = this._settings.get_boolean('notify-sunrise');
        const city = this._city.name;

        for (const p of st.today) {
            if (p.key === 'gunes' && !withSunrise)
                continue;
            const since = st.now.difference(p.dt) / 1e6;
            if (since < 0 || since >= NOTIFY_WINDOW)
                continue;

            const next = st.next;
            if (p.key === 'gunes') {
                this._notifyOnce(`${dateKey(p.dt)}:${p.key}`, _('Güneş doğdu'),
                    _('{0} · {1} — sabah namazı vakti çıktı', city, p.time));
            } else {
                this._notifyOnce(`${dateKey(p.dt)}:${p.key}`, _('{0} vakti girdi', p.name),
                    _('{0} · {1} — sonraki: {2} {3}', city, p.time, next.name, next.time));
            }
        }

        const before = this._settings.get_int('notify-before');
        if (before > 0) {
            const next = st.next;
            if (next.key === 'gunes' && !withSunrise)
                return;
            const left = next.dt.difference(st.now) / 1e6;
            if (left > 0 && left <= before * 60 && left > before * 60 - NOTIFY_WINDOW) {
                const title = next.key === 'gunes'
                    ? _('Güneşin doğmasına {0} dk kaldı', before)
                    : _('{0} vaktine {1} dk kaldı', next.name, before);
                this._notifyOnce(`pre:${dateKey(next.dt)}:${next.key}`, title, `${city} · ${next.time}`);
            }
        }
    }

    _notifyOnce(id, title, body) {
        const sent = this._ext._notified;
        if (sent.has(id))
            return;
        sent.add(id);
        if (sent.size > 50)
            sent.delete(sent.values().next().value);

        const source = this._ext.getSource(this._appIcon);
        source.addNotification(new MessageTray.Notification({source, title, body, gicon: this._appIcon}));
    }

    // ---------- Üst bar ----------

    _buildPanel() {
        this._panelBox.destroy_all_children();
        this._panelItems = null;
        this._panelIcon = null;
        this._panelLabel = null;

        const mode = this._settings.get_string('panel-mode');
        const showIcon = this._settings.get_boolean('panel-show-icon');

        if (mode === 'all')
            this._panelBox.add_style_class_name('nv-panel-all');
        else
            this._panelBox.remove_style_class_name('nv-panel-all');

        if (mode === 'all') {
            this._panelItems = PRAYERS.map(p => {
                const box = new St.BoxLayout({style_class: 'nv-panel-item'});
                const icon = showIcon
                    ? new St.Icon({gicon: this._icons[p.key], style_class: 'system-status-icon nv-panel-icon'})
                    : null;
                const label = new St.Label({
                    text: showIcon ? '--:--' : `${p.name} --:--`,
                    style_class: 'nv-panel-label',
                    y_align: Clutter.ActorAlign.CENTER,
                });
                label.clutter_text.ellipsize = Pango.EllipsizeMode.NONE;
                if (icon)
                    box.add_child(icon);
                box.add_child(label);
                this._panelBox.add_child(box);
                return {box, label, showIcon};
            });
        } else {
            this._panelIcon = new St.Icon({
                gicon: this._appIcon,
                style_class: 'system-status-icon nv-panel-icon',
                visible: showIcon || mode === 'icon',
            });
            this._panelBox.add_child(this._panelIcon);
            if (mode !== 'icon') {
                this._panelLabel = new St.Label({
                    text: '…',
                    style_class: 'nv-panel-label',
                    y_align: Clutter.ActorAlign.CENTER,
                });
                this._panelBox.add_child(this._panelLabel);
            }
        }
        this._update();
    }

    _updatePanel(st) {
        const mode = this._settings.get_string('panel-mode');
        const compact = this._settings.get_boolean('compact-countdown');

        if (this._panelItems) {
            this._panelItems.forEach((item, i) => {
                const p = st?.today[i];
                const time = p?.time ?? '--:--';
                item.label.text = item.showIcon ? time : `${PRAYERS[i].name} ${time}`;
                const isNext = st && st.nextIdx === i;
                const isPast = st && (st.nextIdx === -1 || i < st.nextIdx);
                item.box.opacity = isPast ? DIM_OPACITY : 255;
                if (isNext)
                    item.label.add_style_class_name('nv-next');
                else
                    item.label.remove_style_class_name('nv-next');
            });
            return;
        }

        if (this._panelIcon)
            this._panelIcon.gicon = st ? this._icons[st.next.key] : this._appIcon;

        if (!this._panelLabel)
            return;

        if (!st) {
            this._panelLabel.text = this._error && !this._refreshing ? '—' : '…';
            return;
        }

        const remaining = formatRemaining(st.remaining, compact);
        switch (mode) {
        case 'next-time':
            this._panelLabel.text = `${st.next.name} ${st.next.time}`;
            break;
        case 'remaining':
            this._panelLabel.text = remaining;
            break;
        default:
            this._panelLabel.text = `${st.next.name} ${remaining}`;
        }
    }

    // ---------- Menü ----------

    _buildMenu() {
        // Başlık: şehir + tarih
        const header = new PopupMenu.PopupBaseMenuItem({reactive: false, can_focus: false});
        const headerBox = makeVBox({x_expand: true, style_class: 'nv-header'});
        this._headerCity = new St.Label({style_class: 'nv-header-city'});
        this._headerDate = new St.Label({style_class: 'nv-header-date'});
        this._headerNote = new St.Label({style_class: 'nv-header-note', visible: false});
        this._headerDate.opacity = 200;
        this._headerNote.opacity = DIM_OPACITY;
        this._headerNote.clutter_text.line_wrap = true;
        headerBox.add_child(this._headerCity);
        headerBox.add_child(this._headerDate);
        headerBox.add_child(this._headerNote);
        header.add_child(headerBox);
        this.menu.addMenuItem(header);

        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());

        // Vakit satırları
        this._rows = PRAYERS.map(p => {
            const item = new PopupMenu.PopupBaseMenuItem({reactive: false, can_focus: false, style_class: 'nv-row'});
            const icon = new St.Icon({gicon: this._icons[p.key], style_class: 'popup-menu-icon'});
            const name = new St.Label({text: p.name, x_expand: true, y_align: Clutter.ActorAlign.CENTER});
            const remaining = new St.Label({style_class: 'nv-row-remaining', y_align: Clutter.ActorAlign.CENTER});
            const time = new St.Label({text: '--:--', style_class: 'nv-time', y_align: Clutter.ActorAlign.CENTER});
            remaining.opacity = 200;
            item.add_child(icon);
            item.add_child(name);
            item.add_child(remaining);
            item.add_child(time);
            this.menu.addMenuItem(item);
            return {item, name, remaining, time};
        });

        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());

        // Şehir seçimi
        this._cityMenu = new PopupMenu.PopupSubMenuMenuItem('');
        this.menu.addMenuItem(this._cityMenu);
        this._buildCityItems();

        this._refreshItem = new PopupMenu.PopupMenuItem(_('Vakitleri güncelle'));
        this._refreshItem.connect('activate', () => this._maybeRefresh(true));
        this.menu.addMenuItem(this._refreshItem);

        const prefsItem = new PopupMenu.PopupMenuItem(_('Ayarlar'));
        prefsItem.connect('activate', () => this._ext.openPreferences());
        this.menu.addMenuItem(prefsItem);
    }

    _buildCityItems() {
        this._cityMenu.menu.removeAll();
        this._cityItems = this._cities.map(city => {
            const item = new PopupMenu.PopupMenuItem(city.name);
            item.connect('activate', () => this._settings.set_string('city-id', city.id));
            this._cityMenu.menu.addMenuItem(item);
            return {city, item};
        });
        // Tek şehir varsa alt menüye gerek yok
        this._cityMenu.visible = this._cities.length > 1;
    }

    _onFavoritesChanged() {
        this._cities = loadFavorites(this._settings);
        this._buildCityItems();
        const id = this._settings.get_string('city-id');
        const city = this._cities.find(c => c.id === id);
        if (!city)
            this._settings.set_string('city-id', this._cities[0].id); // _setCity tetiklenir
        else if (city.tz !== this._city.tz || city.offset !== this._city.offset || city.name !== this._city.name)
            this._setCity(id);
        else {
            this._city = city;
            this._updateCityMenu();
        }
    }

    _updateCityMenu() {
        this._cityMenu.label.text = _('Şehir: {0}', this._city.name);
        for (const {city, item} of this._cityItems)
            item.setOrnament(city === this._city ? PopupMenu.Ornament.CHECK : NO_ORNAMENT);
    }

    _updateMenu(st) {
        this._headerCity.text = this._city.name;
        this._refreshItem.setSensitive(!this._refreshing);
        this._refreshItem.label.text = this._refreshing ? _('Güncelleniyor…') : _('Vakitleri güncelle');

        const notes = [];
        if (!st) {
            this._headerDate.text = this._refreshing || !this._error
                ? _('Vakitler yükleniyor…')
                : _('Vakitler alınamadı, tekrar denenecek.');
        } else {
            this._headerDate.text = `${formatGregorian(st.now)} · ${formatHijri(st.info.hijri)}`;
            if (st.now.get_utc_offset() !== GLib.DateTime.new_now_local().get_utc_offset())
                notes.push(_('Saatler {0} yerel saatine göredir.', this._city.name));
        }
        if (this._city.offset)
            notes.push(cityNote(this._city));
        this._headerNote.text = notes.join('\n');
        this._headerNote.visible = notes.length > 0;

        const compact = this._settings.get_boolean('compact-countdown');
        this._rows.forEach((row, i) => {
            const p = st?.today[i];
            row.time.text = p?.time ?? '--:--';

            const isNext = st && st.nextIdx === i;
            const isCurrent = st && st.current && st.current.index === i &&
                (st.nextIdx === -1 || i < st.nextIdx);
            const isPast = st && (st.nextIdx === -1 || i < st.nextIdx);

            row.remaining.text = isNext ? formatRemaining(st.remaining, compact) : '';
            row.item.setOrnament(isCurrent ? PopupMenu.Ornament.DOT : NO_ORNAMENT);
            row.item.opacity = isPast && !isCurrent ? DIM_OPACITY : 255;
            for (const label of [row.name, row.time]) {
                if (isNext)
                    label.add_style_class_name('nv-next');
                else
                    label.remove_style_class_name('nv-next');
            }
        });
    }

    _update() {
        if (this._destroyed)
            return null;
        const st = this._state();
        this._updatePanel(st);
        this._updateMenu(st);
        return st;
    }

    // ---------- Ayarlar ----------

    _onSettingChanged(key) {
        switch (key) {
        case 'city-id':
            this._setCity(this._settings.get_string('city-id'));
            break;
        case 'favorites':
            this._onFavoritesChanged();
            break;
        case 'panel-mode':
        case 'panel-show-icon':
            this._buildPanel();
            break;
        case 'compact-countdown':
            this._update();
            break;
        }
    }

    destroy() {
        this._destroyed = true;
        this._cancellable.cancel();
        this._settings.disconnect(this._settingsId);
        this.menu.disconnect(this._menuOpenId);
        if (this._tickId)
            GLib.source_remove(this._tickId);
        this._clearRetry();
        this._provider.destroy();
        super.destroy();
    }
});

export default class NamazVaktiExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._notified = new Set();
        this._source = null;
        setLanguage(this._settings.get_string('language'));
        this._addIndicator();
        this._positionId = this._settings.connect('changed::panel-position', () => this._recreate());
        this._languageId = this._settings.connect('changed::language', () => {
            setLanguage(this._settings.get_string('language'));
            // Bildirim kaynağının başlığı da yeni dilde olsun
            this._destroySource();
            this._recreate();
        });
    }

    getSource(icon) {
        if (!this._source) {
            this._source = new MessageTray.Source({title: _('Namaz Vakti'), icon});
            this._sourceDestroyId = this._source.connect('destroy', () => {
                this._source = null;
                this._sourceDestroyId = 0;
            });
            Main.messageTray.add(this._source);
        }
        return this._source;
    }

    _destroySource() {
        if (this._source) {
            this._source.disconnect(this._sourceDestroyId);
            this._source.destroy();
        }
        this._source = null;
        this._sourceDestroyId = 0;
    }

    _recreate() {
        this._indicator?.destroy();
        this._addIndicator();
    }

    _addIndicator() {
        this._indicator = new NamazVaktiIndicator(this);
        const position = this._settings.get_string('panel-position');
        Main.panel.addToStatusArea(this.uuid, this._indicator, position === 'right' ? 0 : -1, position);
    }

    disable() {
        this._settings.disconnect(this._positionId);
        this._settings.disconnect(this._languageId);
        this._indicator?.destroy();
        this._indicator = null;
        this._destroySource();
        this._notified = null;
        this._settings = null;
    }
}
