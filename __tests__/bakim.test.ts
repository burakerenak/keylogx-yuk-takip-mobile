import {
    ARIZA_EN_COK_FOTOGRAF,
    ARIZA_KATEGORILERI,
    FIRMA_DISI_MESAJI,
    MADDE_EN_COK_FOTOGRAF,
    aracKaynakMetni,
    aracQrBul,
    aracQrIpucu,
    arizaDurumAdi,
    arizaDurumTonu,
    firmaDisiMi,
    fotografEklenebilir,
    kategoriAdi,
    kontrolEksikleri,
    yerelArizaOnerileri,
    yerelZaman,
    zamanMetni,
} from '../src/utils/bakim';
import { anaSayfaKartlari, bakimKartlari } from '../src/utils/mesaiPlanlama';
import { bildirimHedefi } from '../src/utils/mesaiDavet';
import { KontrolListesiMaddesi } from '../src/types/bakim.types';

const madde = (sira: number, metin: string, ek: Partial<KontrolListesiMaddesi> = {}): KontrolListesiMaddesi => ({
    kontrolListesiMaddesiId: `m${sira}`, sira, metin, fotografZorunlu: false, arizaKategorisi: null, arizaKategorisiAdi: null, ...ek,
});

describe('ariza kategorileri ve durumlari', () => {
    it('sabit liste sozlesmedeki kodlar ve adlarla (11 kalem, Diğer = 99)', () => {
        expect(ARIZA_KATEGORILERI.map(x => x.deger)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '99']);
        expect(ARIZA_KATEGORILERI.map(x => x.ad)).toEqual(['Motor', 'Şanzıman', 'Fren', 'Elektrik', 'Süspansiyon', 'Lastik', 'Kaporta', 'Soğutma', 'Klima', 'Takograf', 'Diğer']);
        expect(kategoriAdi(3)).toBe('Fren');
        expect(kategoriAdi('99')).toBe('Diğer');
        expect(kategoriAdi(42)).toBe('');
    });

    it('durum adi sunucudan, yoksa sabitten; tonlar', () => {
        expect(arizaDurumAdi(2, null)).toBe('İş emrine bağlandı');
        expect(arizaDurumAdi(1, 'Alındı')).toBe('Alındı');
        expect(arizaDurumAdi(3, '')).toBe('Tamamlandı');
        expect(arizaDurumTonu(1)).toBe('mavi');
        expect(arizaDurumTonu(2)).toBe('amber');
        expect(arizaDurumTonu(3)).toBe('yesil');
        expect(arizaDurumTonu(4)).toBe('gri');
    });
});

describe('fotograf siniri', () => {
    it('ariza bildiriminde 5 fotografta ekleme pasif (6. eklenemez)', () => {
        expect(ARIZA_EN_COK_FOTOGRAF).toBe(5);
        expect(fotografEklenebilir(0, ARIZA_EN_COK_FOTOGRAF)).toBe(true);
        expect(fotografEklenebilir(4, ARIZA_EN_COK_FOTOGRAF)).toBe(true);
        expect(fotografEklenebilir(5, ARIZA_EN_COK_FOTOGRAF)).toBe(false);
        expect(fotografEklenebilir(6, ARIZA_EN_COK_FOTOGRAF)).toBe(false);
    });

    it('kontrol maddesinde en cok 3', () => {
        expect(fotografEklenebilir(2, MADDE_EN_COK_FOTOGRAF)).toBe(true);
        expect(fotografEklenebilir(3, MADDE_EN_COK_FOTOGRAF)).toBe(false);
    });
});

describe('arac QR ve firma kontrolu', () => {
    it('yalniz KXQR:A: arac QR i kabul edilir (bosluk kirpilir, buyuk/kucuk harf fark etmez)', () => {
        expect(aracQrBul(['  KXQR:A:ABC123 '])).toBe('KXQR:A:ABC123');
        expect(aracQrBul(['https://ornek', 'kxqr:a:x1'])).toBe('kxqr:a:x1');
        expect(aracQrBul(['KXQR:N:DEPO1'])).toBeUndefined();
        expect(aracQrBul([null, undefined, ''])).toBeUndefined();
    });

    it('arac QR i olmayan okumada ipucu, bos okumada yok', () => {
        expect(aracQrIpucu(['KXQR:N:DEPO1'])).toBe('Bu bir araç QR kodu değil (depo / ofis QR kodu).');
        expect(aracQrIpucu(['https://ornek'])).toBe('Bu bir araç QR kodu değil.');
        expect(aracQrIpucu([''])).toBeNull();
        expect(aracQrIpucu(['KXQR:A:1'])).toBeNull();
    });

    it('baska firmanin araci sunucu mesajiyla taninir (talepteki metin birebir)', () => {
        expect(FIRMA_DISI_MESAJI).toBe('Bu araç sizin firmanıza ait değil.');
        expect(firmaDisiMi('Bu araç sizin firmanıza ait değil.')).toBe(true);
        expect(firmaDisiMi('QR tanınmadı.')).toBe(false);
        expect(firmaDisiMi(undefined)).toBe(false);
    });

    it('arac kaynagi metni', () => {
        expect(aracKaynakMetni({ kaynak: 'SABIT' })).toBe('Size tanımlı araç');
        expect(aracKaynakMetni({ kaynak: 'MESAI' })).toBe('Açık mesainizdeki araç');
        expect(aracKaynakMetni(null)).toBe('');
    });
});

describe('ana sayfa kartlari (Faz 5A)', () => {
    it('sunucu listesinde olan kart gorunur, olmayan (karti kapatilmis surucu) gorunmez', () => {
        expect(bakimKartlari({ kartlar: ['Gorevlerim', 'ArizaBildir', 'AracKontrolu'], surucu: true })).toEqual({ arizaBildir: true, aracKontrolu: true });
        expect(bakimKartlari({ kartlar: ['Gorevlerim'], surucu: true })).toEqual({ arizaBildir: false, aracKontrolu: false });
        expect(bakimKartlari({ kartlar: [], surucu: true })).toEqual({ arizaBildir: false, aracKontrolu: false });
    });

    it('kart listesi gelmezse (baglanti yok / eski sunucu) Gorevlerim gibi surucu kaydina gore', () => {
        expect(bakimKartlari({ kartlar: undefined, surucu: true })).toEqual({ arizaBildir: true, aracKontrolu: true });
        expect(bakimKartlari({ kartlar: null, surucu: false })).toEqual({ arizaBildir: false, aracKontrolu: false });
    });

    it('mesaiye bagli degil: "mesainiz başlayınca açılır" ipucunda sayilmaz', () => {
        expect(anaSayfaKartlari({ kartlar: ['ArizaBildir', 'AracKontrolu'], acikKayitVar: false, surucu: false, personel: true }).ipucu).toBeNull();
        expect(anaSayfaKartlari({ kartlar: ['Gorevlerim', 'ArizaBildir', 'AracKontrolu'], acikKayitVar: false, surucu: true, personel: true }).ipucu)
            .toBe('Görevlerim mesainiz başlayınca açılır.');
    });
});

describe('bildirime dokununca', () => {
    it('ariza bildirimi Bildirimlerim de kaydi acar', () => {
        expect(bildirimHedefi({ tur: 'ariza_bildirimi', arizaBildirimiId: 'g1', durum: '2' }))
            .toEqual({ ekran: 'ArizaBildirimlerim', parametre: { arizaBildirimiId: 'g1' } });
        expect(bildirimHedefi({ tur: 'ariza_bildirimi' })).toEqual({ ekran: 'ArizaBildirimlerim', parametre: {} });
    });
});

describe('kontrol listesi denetimi', () => {
    const maddeler = [madde(1, 'Lastikler'), madde(2, 'Fren balataları', { fotografZorunlu: true, arizaKategorisi: 3 }), madde(3, 'Farlar')];

    it('cevapsiz madde ve fotografsiz zorunlu madde (sonuc ne olursa olsun) isaretlenir', () => {
        const eksik = kontrolEksikleri(maddeler, {
            m1: { sonuc: 1, fotografSayisi: 0 },
            m2: { sonuc: 1, fotografSayisi: 0 },
        });

        expect(eksik.map(x => x.maddeId)).toEqual(['m2', 'm3']);
        expect(eksik[0].mesaj).toBe('Fotoğraf zorunlu maddelerde fotoğraf ekleyin: 2. madde (Fren balataları).');
        expect(eksik[1].mesaj).toBe('Bütün maddeleri cevaplayın: 3. madde.');
    });

    it('tamami cevapli ve zorunlu fotograf varsa eksik yok; 4+ fotograf reddedilir', () => {
        expect(kontrolEksikleri(maddeler, {
            m1: { sonuc: 1, fotografSayisi: 0 },
            m2: { sonuc: 2, fotografSayisi: 1 },
            m3: { sonuc: 3, fotografSayisi: 0 },
        })).toEqual([]);
        expect(kontrolEksikleri([madde(1, 'A')], { m1: { sonuc: 1, fotografSayisi: 4 } })[0].mesaj).toBe('1. madde: en çok 3 fotoğraf eklenebilir.');
    });

    it('cevrimdisi ariza onerisi: uygun degil maddeler kategoriye gore, kategorisiz = Diğer', () => {
        const liste = [...maddeler, madde(4, 'Fren hortumu', { arizaKategorisi: 3 })];
        const oneri = yerelArizaOnerileri(liste, {
            m1: { sonuc: 2, not: 'sol ön aşınmış', fotografSayisi: 0 },
            m2: { sonuc: 2, fotografSayisi: 1 },
            m3: { sonuc: 1, fotografSayisi: 0 },
            m4: { sonuc: 2, fotografSayisi: 0 },
        }, 'v1');

        expect(oneri).toEqual([
            { arizaKategorisi: 99, arizaKategorisiAdi: 'Diğer', aciklama: 'Araç kontrolünde uygun değil: Lastikler: sol ön aşınmış', vehicleId: 'v1', kontrolKaydiId: null },
            { arizaKategorisi: 3, arizaKategorisiAdi: 'Fren', aciklama: 'Araç kontrolünde uygun değil: Fren balataları; Fren hortumu', vehicleId: 'v1', kontrolKaydiId: null },
        ]);
        expect(yerelArizaOnerileri(maddeler, { m1: { sonuc: 1, fotografSayisi: 0 } }, 'v1')).toEqual([]);
    });
});

describe('zaman', () => {
    it('cihaz zamani ve okunur metin', () => {
        expect(yerelZaman(new Date(2026, 11, 13, 9, 5, 7))).toBe('2026-12-13T09:05:07');
        expect(zamanMetni('2026-12-13T09:05:07')).toBe('13.12.2026 09:05');
        expect(zamanMetni('bozuk')).toBe('bozuk');
    });
});
