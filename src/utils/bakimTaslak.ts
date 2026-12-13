/**
 * Bakim Onarim Faz 5A (13.12.2026): cevrimdisi taslak kuyrugu (saf mantik).
 *
 * - Ariza bildirimi ve kontrol listesi once cihazda taslak olarak tutulur, sonra gonderilir. Baglanti yoksa taslak kalir;
 *   uygulama yeniden acilinca / one gelince / belirli araliklarla ayni istemci anahtariyla yeniden gonderilir.
 *   Ayni anahtar ikinci kez gelirse sunucu yeni kayit acmaz, ilk kaydi doner (tek kayit).
 * - Fotograflar telefondaki dosya adresiyle saklanir; gonderimde yuklenir, alinan kimlik taslaga yazilir (yeniden yuklenmez).
 * - Kural hatasi (sunucu isSuccess=false) gelen taslak kendiliginden yeniden denenmez; "Gönderilemedi" olarak ekranda kalir.
 * React / ag bagimliligi yoktur; __tests__/bakimTaslak.test.ts ile sinanir.
 */
import type { ArizaBildirRequest, KontrolListesiGonderRequest, KontrolSonucu } from '../types/bakim.types';

// ---------------------------------------------------------------- Istemci anahtari

/**
 * UUID v4 bicimli istemci anahtari (36 karakter). Hermes'te crypto yok; Math.random + zaman yeterli
 * (anahtar kullanicinin kendi kayitlari icinde tekil olmali).
 */
export const istemciAnahtariUret = (rastgele: () => number = Math.random, simdi: () => number = Date.now): string => {
    let zaman = simdi();

    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, k => {
        const r = (zaman + rastgele() * 16) % 16 | 0;

        zaman = Math.floor(zaman / 16);

        return (k === 'x' ? r : (r & 0x3) | 0x8).toString(16);
    });
};

/** Sozlesme: 8-64 karakter. */
export const istemciAnahtariGecerli = (anahtar: string | null | undefined): boolean =>
    typeof anahtar === 'string' && anahtar.trim().length >= 8 && anahtar.trim().length <= 64;

// ---------------------------------------------------------------- Taslak modeli

export type TaslakFotografi = {
    /** Telefondaki dosya (kamera / galeri ciktisi). */
    uri: string
    ad: string
    tur: string
    /** KorumaliDosya/Yukle'den donen kimlik; yuklenince dolar. */
    id?: string
};

type TaslakOrtak = {
    /** = istemciAnahtari */
    anahtar: string
    /** Taslagi olusturan kullanici; baska kullanicinin oturumunda gonderilmez. */
    kullaniciId: string
    /** cihazZamani ile ayni ("yyyy-MM-ddTHH:mm:ss"). */
    olusturma: string
    /** Basarisiz (baglanti) deneme sayisi; bilgi amacli. */
    deneme: number
    /** Kural hatasi: kendiliginden yeniden denenmez, ekranda mesajla gorunur. */
    hata?: string | null
    /** Listede gosterim icin. */
    plaka?: string | null
};

export type ArizaTaslagi = TaslakOrtak & {
    tur: 'ariza'
    istek: Omit<ArizaBildirRequest, 'istemciAnahtari' | 'fotografIdleri'>
    fotograflar: TaslakFotografi[]
};

export type KontrolTaslakCevabi = {
    kontrolListesiMaddesiId: string
    sonuc: KontrolSonucu
    not?: string
    fotograflar: TaslakFotografi[]
};

export type KontrolTaslagi = TaslakOrtak & {
    tur: 'kontrol'
    istek: Omit<KontrolListesiGonderRequest, 'istemciAnahtari' | 'cevaplar'>
    cevaplar: KontrolTaslakCevabi[]
    sablonAdi?: string | null
};

export type Taslak = ArizaTaslagi | KontrolTaslagi;

// ---------------------------------------------------------------- Kuyruk islemleri (degismez dizi doner)

/** Ayni anahtarli taslak varsa yerine yazilir (sira korunur), yoksa sona eklenir. */
export const taslakKoy = (liste: Taslak[], t: Taslak): Taslak[] =>
    liste.some(x => x.anahtar === t.anahtar) ? liste.map(x => (x.anahtar === t.anahtar ? t : x)) : [...liste, t];

export const taslakCikar = (liste: Taslak[], anahtar: string): Taslak[] => liste.filter(x => x.anahtar !== anahtar);

export const kullanicininTaslaklari = (liste: Taslak[], kullaniciId: string | null | undefined): Taslak[] =>
    kullaniciId ? liste.filter(x => x.kullaniciId === kullaniciId) : [];

/** Kendiliginden gonderilecekler: bu kullanicinin, kural hatasi almamis taslaklari (olusturma sirasiyla). */
export const gonderilecekTaslaklar = (liste: Taslak[], kullaniciId: string | null | undefined): Taslak[] =>
    kullanicininTaslaklari(liste, kullaniciId).filter(x => !x.hata);

/** Taslagin butun fotograflari (ariza: dogrudan, kontrol: madde madde). */
export const taslakFotograflari = (t: Taslak): TaslakFotografi[] =>
    t.tur === 'ariza' ? t.fotograflar : t.cevaplar.flatMap(c => c.fotograflar);

/** Yuklenmemis (kimligi olmayan) fotograflar. */
export const yuklenecekFotograflar = (t: Taslak): TaslakFotografi[] => taslakFotograflari(t).filter(f => !f.id);

/** Yuklenen fotografin kimligini taslaga yazar (ayni uri'li fotograf). */
export const fotografKimligiYaz = <T extends Taslak>(t: T, uri: string, id: string): T => {
    const yaz = (f: TaslakFotografi) => (f.uri === uri && !f.id ? { ...f, id } : f);

    return (t.tur === 'ariza'
        ? { ...t, fotograflar: t.fotograflar.map(yaz) }
        : { ...t, cevaplar: t.cevaplar.map(c => ({ ...c, fotograflar: c.fotograflar.map(yaz) })) }) as T;
};

const kimlikler = (fotolar: TaslakFotografi[]) => fotolar.map(f => f.id).filter((x): x is string => !!x);

/** Butun fotograflar yuklendikten sonra sunucuya gidecek ariza istegi. */
export const arizaIstegi = (t: ArizaTaslagi): ArizaBildirRequest => {
    const ids = kimlikler(t.fotograflar);

    return { ...t.istek, istemciAnahtari: t.anahtar, fotografIdleri: ids.length ? ids : undefined };
};

/** Butun fotograflar yuklendikten sonra sunucuya gidecek kontrol listesi istegi. */
export const kontrolIstegi = (t: KontrolTaslagi): KontrolListesiGonderRequest => ({
    ...t.istek,
    istemciAnahtari: t.anahtar,
    cevaplar: t.cevaplar.map(c => {
        const ids = kimlikler(c.fotograflar);

        return {
            kontrolListesiMaddesiId: c.kontrolListesiMaddesiId,
            sonuc: c.sonuc,
            not: c.not?.trim() ? c.not.trim() : undefined,
            fotografIdleri: ids.length ? ids : undefined,
        };
    }),
});

// ---------------------------------------------------------------- Kalici kayit (JSON)

export const taslaklariYaz = (liste: Taslak[]): string => JSON.stringify({ surum: 1, taslaklar: liste });

/** Bozuk / eski kayit sessizce bos liste olur (uygulama acilisini bozmasin). */
export const taslaklariOku = (metin: string | null | undefined): Taslak[] => {
    if (!metin) return [];

    try {
        const veri = JSON.parse(metin);
        const liste = Array.isArray(veri?.taslaklar) ? veri.taslaklar : [];

        return liste.filter((x: any) =>
            x && typeof x.anahtar === 'string' && typeof x.kullaniciId === 'string' && x.istek && typeof x.istek === 'object'
            && ((x.tur === 'ariza' && Array.isArray(x.fotograflar)) || (x.tur === 'kontrol' && Array.isArray(x.cevaplar))));
    } catch {
        return [];
    }
};

// ---------------------------------------------------------------- Hata siniflandirma

export type HataSinifi =
    /** Baglanti yok / zaman asimi / sunucuya ulasilamadi / oturum yenilenemedi: taslak bekler, sonra yeniden denenir. */
    | { tur: 'baglanti' }
    /** Sunucu kurali (HTTP 200 + isSuccess=false) ya da kalici HTTP hatasi (400/403/404): yeniden denemek ise yaramaz. */
    | { tur: 'kural', mesaj: string };

/**
 * Baglanti katmaninin (api/client.ts) reddettigi hata:
 * - isSuccess=false yanit govdesi -> kural (mesajiyla),
 * - HTTP yaniti yok (ag hatasi, zaman asimi) -> baglanti,
 * - 401 (oturum yenilenemedi), 408, 429, 5xx -> baglanti (gecici; sonra yeniden denenir),
 * - diger HTTP durumlari -> kural (sunucunun mesajiyla).
 */
export const hataSinifi = (hata: any): HataSinifi => {
    if (hata && hata.isSuccess === false)
        return { tur: 'kural', mesaj: String(hata.message || 'İşlem yapılamadı.') };

    const durum: number | undefined = hata?.response?.status;

    if (!durum || durum === 401 || durum === 408 || durum === 429 || durum >= 500)
        return { tur: 'baglanti' };

    return { tur: 'kural', mesaj: String(hata?.response?.data?.message || 'İşlem yapılamadı.') };
};
