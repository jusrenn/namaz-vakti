# Namaz Vakti

**Türkçe** · [English](#english)

GNOME Shell için sade bir namaz vakti uzantısı. Vakitleri **Diyanet İşleri Başkanlığı**'ndan alır, üst barda yaklaşan vakti ya da kalan süreyi gösterir ve vakit girince sessiz bir bildirim gönderir.

Radyo, hava durumu ya da ses yok; uzantı yalnızca işine odaklanır.

---

## Özellikler

- **Diyanet verisi**: Vakitler doğrudan [namazvakitleri.diyanet.gov.tr](https://namazvakitleri.diyanet.gov.tr) sitesinden alınır.
- **Dünyanın her yeri**: Diyanet'in listesindeki 209 ülke ve tüm il/ilçeler ayarlardan seçilebilir.
- **Favori şehirler**: Sık kullandığınız şehirler arasında üst bar menüsünden tek tıkla geçebilirsiniz.
- **Esnek üst bar**: Yaklaşan vakit ve kalan süre, yaklaşan vakit ve saati, yalnızca kalan süre, tüm vakitler ya da yalnızca simge.
- **Tek renkli vakit simgeleri**: Her vaktin kendi simgesi var; renkleri temanıza uyar.
- **Sessiz bildirimler**: Vakit girince bildirim. İsterseniz vakitten önce hatırlatma da alabilirsiniz. Tamamen kapatılabilir.
- **İnternetsiz çalışır**: Vakitler yaklaşık bir ay için önbelleğe kaydedilir.
- **Saat dilimine duyarlı**: Başka bir ülkedeki şehri seçtiğinizde vakitler o şehrin yerel saatiyle gösterilir, kalan süre yine doğru hesaplanır.
- **Hicri tarih**: Menüde miladi ve hicri tarih birlikte görünür.
- **Türkçe ve İngilizce**: Varsayılan olarak sistem diliniz Türkçeyse uzantı Türkçe, başka bir dilse İngilizce görünür. İsterseniz ayarlardan dili elle seçebilirsiniz.

## Gereksinimler

- GNOME Shell 46, 47, 48 veya 49
- İnternet bağlantısı (yalnızca vakitleri ilk kez ve yaklaşık ayda bir güncellemek için)

## Kurulum

```bash
git clone https://github.com/jusrenn/namaz-vakti.git ~/.local/share/gnome-shell/extensions/namaz-vakti@jusrenn
glib-compile-schemas ~/.local/share/gnome-shell/extensions/namaz-vakti@jusrenn/schemas
```

Ardından oturumu kapatıp açın (Wayland'de yeni bir uzantı ancak yeni oturumda görünür) ve uzantıyı etkinleştirin:

```bash
gnome-extensions enable namaz-vakti@jusrenn
```

Extension Manager ya da Uzantılar uygulamasından da açabilirsiniz.

## Kullanım

Üst bardaki yazıya tıklayınca menü açılır:

| Bölüm | Ne gösterir |
|---|---|
| Başlık | Şehir, miladi ve hicri tarih |
| Vakitler | Altı vakit. Geçenler soluk, o anki vakit noktayla işaretli, sıradaki kalın ve kalan süresiyle |
| Şehir | Favori şehirler arasında hızlı geçiş |
| Vakitleri güncelle | Diyanet'ten hemen yeniden indirir |
| Ayarlar | Ayarlar penceresini açar |

## Ayarlar

### Şehirler
- **Şehirlerim**: Favori şehirleriniz. Yuvarlak düğmeyle etkin şehri seçin, çöp kutusuyla listeden çıkarın.
- **Şehir ekle**: Ülke → İl → İlçe seçip **Ekle**'ye basın. Listeler Diyanet'ten canlı olarak gelir. ABD, Kanada, Rusya gibi birden fazla saat dilimi olan ülkelerde şehrin saat dilimini de seçmeniz istenir.

### Görünüm
| Ayar | Seçenekler |
|---|---|
| Görünüm | Yaklaşan vakit ve kalan süre · Yaklaşan vakit ve saati · Yalnızca kalan süre · Tüm vakitler · Yalnızca simge |
| Vakit simgesi | Açık / kapalı |
| Kısa süre biçimi | `1 sa 23 dk` yerine `1:23` |
| Konum | Sol · Orta · Sağ |
| Uzantının dili | Otomatik (sistem dili) · Türkçe · English |

### Bildirimler
| Ayar | Açıklama |
|---|---|
| Vakit girince bildir | Her namaz vakti girdiğinde bildirim (varsayılan: açık) |
| Güneş vakti | Güneş doğduğunda da bildir (varsayılan: kapalı) |
| Önceden hatırlat | Vakitten 0–60 dakika önce hatırlatma (0 = kapalı) |

Bildirimler her zaman sessizdir.

## Vakitler nasıl güncellenir?

1. Uzantı açılınca önce bilgisayardaki önbelleğe bakar: `~/.cache/namaz-vakti/<şehir-id>.json`
2. Önbellekte bugünden itibaren **7 günden az** vakit kalmışsa Diyanet'in şehir sayfasını indirir. Sayfadaki 30 günlük tablo okunur ve kaydedilir. Pratikte bu **yaklaşık üç haftada bir tek istek** demektir.
3. Kontrol uzantı açıldığında, her gece gün değişince ve önbelleği olmayan bir şehre geçildiğinde yapılır.
4. İnternet yoksa önbellekteki vakitlerle çalışmaya devam eder. İndirme başarısız olursa 1, 5, 15 ve 30 dakika sonra tekrar dener.
5. Geçmiş günler önbellekten silinir, dosyalar küçük kalır.

Kalan süre ve sıradaki vakit internetten değil, önbellekteki vakitlerden dakikada bir hesaplanır.

## Notlar

- **Kuusamo**: Diyanet'in listesinde yok. Varsayılan listedeki Kuusamo, en yakın şehir olan Posio'nun vakitlerinin 4 dakika erkene alınmış hâlidir. Menüde ve ayarlarda bu belirtilir.
- **Gizlilik**: Uzantı yalnızca Diyanet'in sitesine bağlanır. Konum kullanılmaz, başka bir yere veri gönderilmez.

## Dosya yapısı

```
namaz-vakti@jusrenn/
├── extension.js       # Üst bar, menü, zamanlayıcı ve bildirimler
├── prayerTimes.js     # Diyanet'ten alma, ayrıştırma, önbellek, il/ilçe servisi
├── prefs.js           # Ayarlar penceresi
├── i18n.js            # Türkçe / İngilizce metinler ve tarih biçimleri
├── defaultCities.js   # Varsayılan favori şehirler
├── countries.json     # Diyanet ülke listesi ve saat dilimleri
├── stylesheet.css
├── icons/             # Tek renkli (symbolic) vakit simgeleri
└── schemas/           # GSettings şeması
```

## Lisans

[GPL-2.0-or-later](LICENSE)

## Sorun giderme

Uzantının günlüklerini görmek için:

```bash
journalctl -f -o cat /usr/bin/gnome-shell | grep "Namaz Vakti"
```

Önbelleği temizleyip vakitleri baştan indirtmek için önbellek klasörünü silin ve menüden **Vakitleri güncelle**'ye basın:

```bash
rm -r ~/.cache/namaz-vakti
```

---

<a id="english"></a>

# Namaz Vakti — Prayer Times for GNOME

[Türkçe](#namaz-vakti) · **English**

A clean, focused prayer times extension for GNOME Shell. Times come from **Diyanet** (the Presidency of Religious Affairs of Türkiye). The extension shows the next prayer or the time left in the top bar, and sends a silent notification when a prayer time begins.

No radio, no weather, no sounds: it does one job.

## Features

- **Diyanet data**: Times are taken directly from [namazvakitleri.diyanet.gov.tr](https://namazvakitleri.diyanet.gov.tr).
- **Worldwide**: Pick any of Diyanet's 209 countries and all of its provinces and districts in the settings.
- **Favorite cities**: Switch between your cities with one click from the top bar menu.
- **Flexible top bar**: Next prayer and time left, next prayer and its time, time left only, all prayer times, or icon only.
- **Monochrome icons**: Each prayer has its own icon, and the icons follow your theme's colors.
- **Silent notifications**: A notification when each prayer time begins, plus an optional reminder before it. Can be turned off completely.
- **Works offline**: Times are cached for about a month.
- **Time zone aware**: Choose a city in another country and its times are shown in that city's local time. The time left is still correct.
- **Hijri date**: The menu shows both the Gregorian and the Hijri date.
- **Turkish and English**: By default the extension is in Turkish if your system language is Turkish, and in English otherwise. You can also pick the language yourself in the settings.

Prayer names in English: Fajr (İmsak), Sunrise (Güneş), Dhuhr (Öğle), Asr (İkindi), Maghrib (Akşam), Isha (Yatsı).

## Requirements

- GNOME Shell 46, 47, 48 or 49
- An internet connection (only for the first download and roughly once a month after that)

## Installation

```bash
git clone https://github.com/jusrenn/namaz-vakti.git ~/.local/share/gnome-shell/extensions/namaz-vakti@jusrenn
glib-compile-schemas ~/.local/share/gnome-shell/extensions/namaz-vakti@jusrenn/schemas
```

Log out and back in (on Wayland, a new extension only appears in a new session), then enable it:

```bash
gnome-extensions enable namaz-vakti@jusrenn
```

You can also enable it from Extension Manager or the Extensions app.

## Settings

- **Cities**: Your favorite cities. Use the round button to choose the active city and the trash button to remove one. To add a city, pick a country, province and district, then press **Add**. For countries with several time zones (United States, Canada, Russia, …) you will also be asked for the city's time zone.
- **Appearance**: What the top bar shows, the prayer icon, the short time format (`1:23` instead of `1 h 23 min`), the position (left, center or right), and the extension language (Automatic, Türkçe or English).
- **Notifications**: Notify at prayer time (on by default), also notify at sunrise (off by default), and remind 0–60 minutes in advance (0 = off). Notifications are always silent.

## How are times updated?

1. When the extension starts, it reads the local cache: `~/.cache/namaz-vakti/<city-id>.json`
2. If the cache holds **fewer than 7 days** from today, it downloads the city's Diyanet page and stores its 30-day table. In practice this is **one request roughly every three weeks**.
3. The check runs when the extension starts, every night when the date changes, and when you switch to a city with no cache.
4. Without internet it keeps using the cached times. If a download fails, it retries after 1, 5, 15 and 30 minutes.
5. Past days are removed from the cache, so the files stay small.

The time left and the next prayer are calculated every minute from the cached times, not from the internet.

## Notes

- **Kuusamo**: Not in Diyanet's list. The default Kuusamo entry uses the times of the nearest city, Posio, 4 minutes earlier. The menu and the settings say so.
- **Privacy**: The extension only connects to Diyanet's website. It does not use your location or send data anywhere else.

## Troubleshooting

To see the extension's logs:

```bash
journalctl -f -o cat /usr/bin/gnome-shell | grep "Namaz Vakti"
```

To clear the cache and download the times again, delete the cache folder and choose **Update prayer times** from the menu:

```bash
rm -r ~/.cache/namaz-vakti
```

## License

[GPL-2.0-or-later](LICENSE)
