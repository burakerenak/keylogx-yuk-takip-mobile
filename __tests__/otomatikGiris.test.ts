// "Beni hatirla" otomatik giris (03.12.2026): kayitli bilgiyle giris; red -> kayit silinir, baglanti hatasi -> kayit korunur.
import { girisReddedildiMi, otomatikGiris, tekSeferlik } from '../src/utils/otomatikGiris';

const KIMLIK = { kullaniciAdi: 'surucu1', sifre: 'Gizli.123' };

const adimlar = (_giris: () => Promise<string>, _kimlik: typeof KIMLIK | null = KIMLIK) => {
    const sira: string[] = [];
    return {
        sira,
        a: {
            kimlikGetir: async () => { sira.push('getir'); return _kimlik; },
            girisYap: async (k: typeof KIMLIK) => { sira.push('giris:' + k.kullaniciAdi + '/' + k.sifre); return _giris(); },
            kimlikSil: async () => { sira.push('sil'); },
        },
    };
};

test('kayit yoksa sunucuya gidilmez', async () => {
    const k = adimlar(async () => 'kullanici', null);
    expect(await otomatikGiris(k.a)).toEqual({ durum: 'kayitYok' });
    expect(k.sira).toEqual(['getir']);
});

test('sifresi bos kayit yok sayilir', async () => {
    const k = adimlar(async () => 'kullanici', { kullaniciAdi: 'surucu1', sifre: '' });
    expect((await otomatikGiris(k.a)).durum).toBe('kayitYok');
});

test('basarili giris kullaniciyi dondurur, kayit silinmez', async () => {
    const k = adimlar(async () => 'kullanici');
    expect(await otomatikGiris(k.a)).toEqual({ durum: 'basarili', kullanici: 'kullanici' });
    expect(k.sira).toEqual(['getir', 'giris:surucu1/Gizli.123']);
});

test('sunucu reddederse (sifre degismis) kayit silinir, mesaj doner', async () => {
    const k = adimlar(() => Promise.reject({ isSuccess: false, message: 'Kullanıcı adınız veya şifreniz yanlış.' }));
    expect(await otomatikGiris(k.a)).toEqual({ durum: 'reddedildi', mesaj: 'Kullanıcı adınız veya şifreniz yanlış.' });
    expect(k.sira).toEqual(['getir', 'giris:surucu1/Gizli.123', 'sil']);
});

test('baglanti hatasinda kayit korunur', async () => {
    const k = adimlar(() => Promise.reject({ message: 'Network Error' }));
    expect(await otomatikGiris(k.a)).toEqual({ durum: 'baglantiYok' });
    expect(k.sira).not.toContain('sil');
});

test('sunucu 500 / zaman asimi red sayilmaz, 401/403 red sayilir', () => {
    expect(girisReddedildiMi({ response: { status: 500 } })).toBe(false);
    expect(girisReddedildiMi({ code: 'ECONNABORTED' })).toBe(false);
    expect(girisReddedildiMi('Bağlantı hatası')).toBe(false);
    expect(girisReddedildiMi({ response: { status: 401 } })).toBe(true);
    expect(girisReddedildiMi({ response: { status: 403 } })).toBe(true);
    expect(girisReddedildiMi({ isSuccess: false })).toBe(true);
});

test('guvenli depo okunamazsa kayit yok sayilir', async () => {
    const k = adimlar(async () => 'kullanici');
    k.a.kimlikGetir = () => Promise.reject(new Error('keystore'));
    expect((await otomatikGiris(k.a)).durum).toBe('kayitYok');
});

test('kayit silinemese de red sonucu doner', async () => {
    const k = adimlar(() => Promise.reject({ isSuccess: false }));
    k.a.kimlikSil = () => Promise.reject(new Error('keystore'));
    expect((await otomatikGiris(k.a)).durum).toBe('reddedildi');
});

test('Cikis Yap denmisse acilista giris yapilmaz, kayit silinmez (kutular dolu kalir)', async () => {
    const k = adimlar(async () => 'kullanici');
    const sonuc = await otomatikGiris({ ...k.a, otomatikKapali: async () => { k.sira.push('kapali?'); return true; } });
    expect(sonuc).toEqual({ durum: 'kapali' });
    expect(k.sira).toEqual(['getir', 'kapali?']);
});

test('isaretli yeni giristen sonra (isaret yok) otomatik giris yine calisir', async () => {
    const k = adimlar(async () => 'kullanici');
    expect(await otomatikGiris({ ...k.a, otomatikKapali: async () => false })).toEqual({ durum: 'basarili', kullanici: 'kullanici' });
});

test('cikis isareti okunamazsa eski davranis: otomatik giris denenir', async () => {
    const k = adimlar(async () => 'kullanici');
    expect((await otomatikGiris({ ...k.a, otomatikKapali: () => Promise.reject(new Error('keystore')) })).durum).toBe('basarili');
});

test('tekSeferlik: ayni anda gelen cagrilar tek islemi paylasir, bitince yeniden calisir', async () => {
    let sayac = 0;
    let bitir: (v: number) => void = () => undefined;
    const is = tekSeferlik(() => new Promise<number>(r => { sayac++; bitir = r; }));

    const p1 = is();
    const p2 = is();
    expect(sayac).toBe(1);
    bitir(7);
    expect(await Promise.all([p1, p2])).toEqual([7, 7]);

    const p3 = is();
    expect(sayac).toBe(2);
    bitir(8);
    expect(await p3).toBe(8);
});
