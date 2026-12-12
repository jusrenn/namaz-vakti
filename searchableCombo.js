// SPDX-License-Identifier: GPL-2.0-or-later
// Namaz Vakti — https://github.com/jusrenn/namaz-vakti

// Adw.ComboRow içinde çalışan arama.
//
// Adw.ComboRow'un arama kutusu, öğeleri `expression` ile okur; bu ayar yoksa
// arama hiçbir şey süzmez. Ayrıca GTK'nin büyük/küçük harf eşlemesi Türkçe
// "İ/ı" harflerini tanımadığı için "ist" yazınca "İstanbul" bulunmaz.
// Bu yüzden her öğe için bir arama anahtarı üretiyoruz: Türkçe küçük harfli ad
// + Türkçe harfleri sadeleştirilmiş hali ("Eskişehir" -> "eskişehir eskisehir").
// Görünen metin aynı kalsın diye öğeleri kendi fabrikamızla çiziyoruz.

import GObject from 'gi://GObject';
import Gtk from 'gi://Gtk';

const FOLD = {'ç': 'c', 'ğ': 'g', 'ı': 'i', 'ö': 'o', 'ş': 's', 'ü': 'u', 'â': 'a', 'î': 'i', 'û': 'u'};

export function searchKey(text) {
    const lower = text.toLocaleLowerCase('tr');
    const folded = lower
        .replace(/[çğıöşüâîû]/g, ch => FOLD[ch])
        .normalize('NFD').replace(/\p{M}/gu, '');
    // Asıl metni de ekle: GTK aranan metni kendi kuralıyla küçültür ("İst" -> "i̇st"),
    // asıl metin de aynı kuralla küçültüleceği için büyük "İ" ile yazılan aramalar da eşleşir.
    return [...new Set([lower, folded, text])].join(' ');
}

/** ComboRow'u Gtk.StringList modeliyle aranabilir yapar. */
export function makeSearchable(row) {
    const factory = new Gtk.SignalListItemFactory();
    factory.connect('setup', (_f, item) => {
        item.set_child(new Gtk.Label({xalign: 0, ellipsize: 3 /* Pango.EllipsizeMode.END */}));
    });
    factory.connect('bind', (_f, item) => {
        item.get_child().label = item.get_item().string;
    });
    row.factory = factory;
    row.expression = new Gtk.ClosureExpression(GObject.TYPE_STRING,
        obj => searchKey(obj?.string ?? ''), null);
    row.enable_search = true;
    // Varsayılan "baştan eşleşme" yalnızca anahtarın ilk biçimine bakar; metnin
    // her yerinde aransın ki "eskisehir" ya da "İst" de bulunsun (libadwaita 1.6+).
    if ('search_match_mode' in row)
        row.search_match_mode = Gtk.StringFilterMatchMode.SUBSTRING;
    return row;
}
