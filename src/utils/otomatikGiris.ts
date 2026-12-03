/**
 * "Beni hatirla" otomatik giris (03.12.2026) saf hali: test edilebilsin diye adimlar disaridan verilir.
 *
 * Isaretli giriste kullanici adi + sifre telefonun guvenli deposuna (Keychain / Keystore) yazilir. Uygulama
 * acilinca bu bilgiyle sunucuya yeniden giris yapilir; boylece 12 saatlik oturum anahtari dolsa da kullanici
 * giris ekranini gormez.
 *  - Sunucu girisi reddederse (sifre degismis, kullanici pasif): kayitli bilgi silinir, giris ekrani acilir.
 *  - Baglanti / sunucu hatasinda kayit korunur (bir sonraki acilista yeniden denenir).
 */

export type Kimlik = { kullaniciAdi: string; sifre: string };

export type OtomatikGirisSonucu<U> =
    | { durum: 'kayitYok' }
    | { durum: 'basarili'; kullanici: U }
    | { durum: 'reddedildi'; mesaj?: string }
    | { durum: 'baglantiYok' };

export type OtomatikGirisAdimlari<U> = {
    /** Guvenli depodaki kullanici adi + sifre (yoksa null). */
    kimlikGetir: () => Promise<Kimlik | null>
    /** Sunucuya giris; red ya da hata durumunda hata firlatir. */
    girisYap: (_kimlik: Kimlik) => Promise<U>
    /** Kayitli bilgiyi sil (yalniz sunucu reddedince). */
    kimlikSil: () => Promise<unknown>
};

/** Sunucu girisi kabul etmedi mi (isSuccess false ya da 401/403)? Ag hatasi, zaman asimi, 5xx red sayilmaz. */
export const girisReddedildiMi = (_hata: any) =>
    _hata?.isSuccess === false || _hata?.response?.status === 401 || _hata?.response?.status === 403;

export const otomatikGiris = async <U>(_adimlar: OtomatikGirisAdimlari<U>): Promise<OtomatikGirisSonucu<U>> => {
    let kimlik: Kimlik | null = null;

    try {
        kimlik = await _adimlar.kimlikGetir();
    } catch {
        kimlik = null;
    }

    if (!kimlik || !kimlik.kullaniciAdi || !kimlik.sifre)
        return { durum: 'kayitYok' };

    try {
        const kullanici = await _adimlar.girisYap(kimlik);
        return { durum: 'basarili', kullanici };
    } catch (hata: any) {
        if (!girisReddedildiMi(hata))
            return { durum: 'baglantiYok' };

        try {
            await _adimlar.kimlikSil();
        } catch {
            // Silinemese de giris ekranina donulur.
        }

        return { durum: 'reddedildi', mesaj: typeof hata?.message === 'string' ? hata.message : undefined };
    }
};

/** Ayni anda gelen istekler (ornegin birden cok 401) tek bir islemi paylasir; islem bitince yeniden calistirilabilir. */
export const tekSeferlik = <T>(_is: () => Promise<T>) => {
    let suren: Promise<T> | null = null;

    return () => {
        if (!suren)
            suren = _is().finally(() => { suren = null; });

        return suren;
    };
};
