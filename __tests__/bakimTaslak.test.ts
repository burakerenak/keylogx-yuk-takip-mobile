import {
    ArizaTaslagi,
    KontrolTaslagi,
    Taslak,
    arizaIstegi,
    fotografKimligiYaz,
    gonderilecekTaslaklar,
    hataSinifi,
    istemciAnahtariGecerli,
    istemciAnahtariUret,
    kontrolIstegi,
    kullanicininTaslaklari,
    taslakCikar,
    taslakKoy,
    taslaklariOku,
    taslaklariYaz,
    yuklenecekFotograflar,
} from '../src/utils/bakimTaslak';

const ariza = (anahtar: string, ek: Partial<ArizaTaslagi> = {}): ArizaTaslagi => ({
    tur: 'ariza',
    anahtar,
    kullaniciId: 'u1',
    olusturma: '2026-12-13T10:00:00',
    deneme: 0,
    hata: null,
    plaka: '34ABC123',
    istek: { vehicleId: 'v1', arizaKategorisi: 3, aracYuruyebilir: false, aciklama: 'Fren tutmuyor', cihazZamani: '2026-12-13T10:00:00' },
    fotograflar: [],
    ...ek,
});

const kontrol = (anahtar: string): KontrolTaslagi => ({
    tur: 'kontrol',
    anahtar,
    kullaniciId: 'u1',
    olusturma: '2026-12-13T08:00:00',
    deneme: 0,
    plaka: '34ABC123',
    istek: { vehicleId: 'v1', kontrolListesiSablonuId: 's1', yineDeGonder: false },
    cevaplar: [
        { kontrolListesiMaddesiId: 'm1', sonuc: 1, not: '  ', fotograflar: [] },
        { kontrolListesiMaddesiId: 'm2', sonuc: 2, not: ' aşınmış ', fotograflar: [{ uri: 'file:///b.jpg', ad: 'b.jpg', tur: 'image/jpeg' }] },
    ],
});

describe('istemci anahtari', () => {
    it('UUID v4 bicimi, 36 karakter, gecerli; her cagrida farkli', () => {
        const a = istemciAnahtariUret();
        const b = istemciAnahtariUret();

        expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
        expect(a).not.toBe(b);
        expect(istemciAnahtariGecerli(a)).toBe(true);
    });

    it('cok sayida uretimde cakisma yok', () => {
        const kume = new Set(Array.from({ length: 5000 }, () => istemciAnahtariUret()));
        expect(kume.size).toBe(5000);
    });

    it('sozlesme siniri 8-64 karakter', () => {
        expect(istemciAnahtariGecerli('1234567')).toBe(false);
        expect(istemciAnahtariGecerli('12345678')).toBe(true);
        expect(istemciAnahtariGecerli('x'.repeat(65))).toBe(false);
        expect(istemciAnahtariGecerli(undefined)).toBe(false);
    });
});

describe('taslak kuyrugu', () => {
    it('ayni anahtar ikinci kez konunca yeni taslak acilmaz, yerine yazilir (tek kayit)', () => {
        let liste: Taslak[] = [];
        liste = taslakKoy(liste, ariza('a1'));
        liste = taslakKoy(liste, ariza('a2'));
        liste = taslakKoy(liste, ariza('a1', { deneme: 3 }));

        expect(liste.map(x => x.anahtar)).toEqual(['a1', 'a2']);
        expect(liste[0].deneme).toBe(3);
        expect(taslakCikar(liste, 'a1').map(x => x.anahtar)).toEqual(['a2']);
    });

    it('baska kullanicinin taslagi gonderilmez; kural hatasi alan kendiliginden denenmez', () => {
        const liste: Taslak[] = [ariza('a1'), ariza('a2', { kullaniciId: 'u2' }), ariza('a3', { hata: 'Bu araç sizin firmanıza ait değil.' }), kontrol('k1')];

        expect(kullanicininTaslaklari(liste, 'u1').map(x => x.anahtar)).toEqual(['a1', 'a3', 'k1']);
        expect(gonderilecekTaslaklar(liste, 'u1').map(x => x.anahtar)).toEqual(['a1', 'k1']);
        expect(gonderilecekTaslaklar(liste, undefined)).toEqual([]);
    });

    it('fotograf kimligi yuklenince yazilir, yuklenen yeniden yuklenmez', () => {
        const t = ariza('a1', { fotograflar: [{ uri: 'file:///1.jpg', ad: '1.jpg', tur: 'image/jpeg' }, { uri: 'file:///2.jpg', ad: '2.jpg', tur: 'image/jpeg' }] });
        const t2 = fotografKimligiYaz(t, 'file:///1.jpg', 'd1');

        expect(yuklenecekFotograflar(t2).map(f => f.uri)).toEqual(['file:///2.jpg']);
        expect(arizaIstegi(fotografKimligiYaz(t2, 'file:///2.jpg', 'd2'))).toEqual({
            vehicleId: 'v1', arizaKategorisi: 3, aracYuruyebilir: false, aciklama: 'Fren tutmuyor', cihazZamani: '2026-12-13T10:00:00',
            istemciAnahtari: 'a1', fotografIdleri: ['d1', 'd2'],
        });
        // Fotografsiz bildirimde alan gonderilmez.
        expect(arizaIstegi(ariza('a9')).fotografIdleri).toBeUndefined();
    });

    it('kontrol istegi: butun maddeler, bos not gonderilmez, madde fotograflari kimlikle', () => {
        const t = fotografKimligiYaz(kontrol('k1'), 'file:///b.jpg', 'd7');

        expect(kontrolIstegi(t)).toEqual({
            vehicleId: 'v1', kontrolListesiSablonuId: 's1', yineDeGonder: false, istemciAnahtari: 'k1',
            cevaplar: [
                { kontrolListesiMaddesiId: 'm1', sonuc: 1, not: undefined, fotografIdleri: undefined },
                { kontrolListesiMaddesiId: 'm2', sonuc: 2, not: 'aşınmış', fotografIdleri: ['d7'] },
            ],
        });
    });

    it('kalici kayit: yaz-oku ayni; bozuk ya da eksik kayit sessizce atlanir', () => {
        const liste: Taslak[] = [ariza('a1'), kontrol('k1')];

        expect(taslaklariOku(taslaklariYaz(liste))).toEqual(liste);
        expect(taslaklariOku('{bozuk')).toEqual([]);
        expect(taslaklariOku(null)).toEqual([]);
        expect(taslaklariOku(JSON.stringify({ taslaklar: [{ tur: 'ariza', anahtar: 'x' }, ariza('a2')] })).map(x => x.anahtar)).toEqual(['a2']);
    });
});

describe('hata siniflandirma', () => {
    it('isSuccess=false kural hatasidir (mesajiyla), taslak yeniden denenmez', () => {
        expect(hataSinifi({ isSuccess: false, message: 'Bu araç sizin firmanıza ait değil.' })).toEqual({ tur: 'kural', mesaj: 'Bu araç sizin firmanıza ait değil.' });
    });

    it('yanitsiz ag hatasi, zaman asimi, 401, 5xx baglanti sayilir (taslak bekler)', () => {
        expect(hataSinifi({ message: 'Network Error' })).toEqual({ tur: 'baglanti' });
        expect(hataSinifi({ code: 'ECONNABORTED' })).toEqual({ tur: 'baglanti' });
        expect(hataSinifi({ response: { status: 401 } })).toEqual({ tur: 'baglanti' });
        expect(hataSinifi({ response: { status: 503 } })).toEqual({ tur: 'baglanti' });
        expect(hataSinifi(undefined)).toEqual({ tur: 'baglanti' });
    });

    it('diger HTTP durumlari kural (sunucu mesajiyla)', () => {
        expect(hataSinifi({ response: { status: 403, data: { message: 'Seçili firmada yetkiniz yok.' } } })).toEqual({ tur: 'kural', mesaj: 'Seçili firmada yetkiniz yok.' });
    });
});
