/**
 * Bakim Onarim Faz 5A (13.12.2026) saf yardimcilari: ariza kategorileri ve durumlari, arac QR'i, fotograf siniri,
 * kontrol listesi denetimi ve cevrimdisi ariza onerisi. React / ag bagimliligi yoktur; __tests__/bakim.test.ts ile sinanir.
 */
import type { ArizaOnerisi, KontrolListesiMaddesi, KontrolSonucu, SurucuArac } from '../types/bakim.types';
import type { EtiketTonu } from '../ui';

// ---------------------------------------------------------------- Sabit listeler (sozlesme bolum 2)

/** Ariza kategorisi: is emriyle ayni sabit liste (Burak, 13.12.2026). Sunucu listesi gelmezse (cevrimdisi) bu kullanilir. */
export const ARIZA_KATEGORILERI: { deger: string, ad: string }[] = [
    { deger: '1', ad: 'Motor' },
    { deger: '2', ad: 'Şanzıman' },
    { deger: '3', ad: 'Fren' },
    { deger: '4', ad: 'Elektrik' },
    { deger: '5', ad: 'Süspansiyon' },
    { deger: '6', ad: 'Lastik' },
    { deger: '7', ad: 'Kaporta' },
    { deger: '8', ad: 'Soğutma' },
    { deger: '9', ad: 'Klima' },
    { deger: '10', ad: 'Takograf' },
    { deger: '99', ad: 'Diğer' },
];

export const DIGER_KATEGORI = 99;

export const kategoriAdi = (kategori: number | string | null | undefined): string =>
    ARIZA_KATEGORILERI.find(x => x.deger === String(kategori ?? ''))?.ad ?? '';

/** Ariza bildirimi durumu. */
export const ARIZA_ALINDI = 1;
export const ARIZA_IS_EMRINE_BAGLANDI = 2;
export const ARIZA_TAMAMLANDI = 3;
export const ARIZA_IPTAL = 4;

const DURUM_ADLARI: Record<number, string> = {
    [ARIZA_ALINDI]: 'Alındı',
    [ARIZA_IS_EMRINE_BAGLANDI]: 'İş emrine bağlandı',
    [ARIZA_TAMAMLANDI]: 'Tamamlandı',
    [ARIZA_IPTAL]: 'İptal',
};

/** Sunucunun durumAdi'si bossa sabit ad. */
export const arizaDurumAdi = (durum: number | null | undefined, ad?: string | null): string =>
    (ad ?? '').trim() || DURUM_ADLARI[durum ?? 0] || '';

export const arizaDurumTonu = (durum: number | null | undefined): EtiketTonu => {
    switch (durum) {
        case ARIZA_ALINDI: return 'mavi';
        case ARIZA_IS_EMRINE_BAGLANDI: return 'amber';
        case ARIZA_TAMAMLANDI: return 'yesil';
        default: return 'gri';
    }
};

/** Kontrol sonucu. */
export const UYGUN: KontrolSonucu = 1;
export const UYGUN_DEGIL: KontrolSonucu = 2;
export const YOK: KontrolSonucu = 3;

export const KONTROL_SONUCLARI: { deger: KontrolSonucu, ad: string }[] = [
    { deger: UYGUN, ad: 'Uygun' },
    { deger: UYGUN_DEGIL, ad: 'Uygun değil' },
    { deger: YOK, ad: 'Yok' },
];

// ---------------------------------------------------------------- Sinirlar

export const ARIZA_EN_COK_FOTOGRAF = 5;
export const MADDE_EN_COK_FOTOGRAF = 3;
export const ACIKLAMA_EN_UZUN = 2000;

/** Fotograf ekleme dugmesi acik mi: sinira ulasinca pasif (5 fotografta 6. eklenemez). */
export const fotografEklenebilir = (sayi: number, sinir: number): boolean => sayi < sinir;

// ---------------------------------------------------------------- Arac QR'i ve sunucu mesajlari

/** Arac QR'i oneki (mesai QR'iyla ayni etiket: KXQR:A:<kod>). */
export const ARAC_QR_ONEKI = 'KXQR:A:';
export const QR_ONEKI = 'KXQR:';

export const FIRMA_DISI_MESAJI = 'Bu araç sizin firmanıza ait değil.';
export const SABLON_YOK_MESAJI = 'Bu araç için kontrol listesi tanımlı değil.';
export const BUGUN_DOLDURULDU_MESAJI = 'Bu araç için bugün kontrol listesini doldurdunuz. Yine de gönderilsin mi?';

/** Okunan QR degerlerinden ilk arac QR'i (bosluklar kirpilir); yoksa undefined. */
export const aracQrBul = (degerler: (string | null | undefined)[]): string | undefined =>
    degerler.map(x => (x ?? '').trim()).find(x => x.toUpperCase().startsWith(ARAC_QR_ONEKI));

/**
 * Okutulan QR arac QR'i degilse kameranin altinda gosterilecek ipucu (bos okumada null).
 * Depo / ofis mesai QR'i ayri anlatilir; baska QR'lar sunucuya gonderilmez.
 */
export const aracQrIpucu = (degerler: (string | null | undefined)[]): string | null => {
    const dolu = degerler.map(x => (x ?? '').trim()).filter(x => x);

    if (!dolu.length || aracQrBul(dolu)) return null;

    return dolu.some(x => x.toUpperCase().startsWith(QR_ONEKI))
        ? 'Bu bir araç QR kodu değil (depo / ofis QR kodu).'
        : 'Bu bir araç QR kodu değil.';
};

/** Sunucu araci baska firmanin diye reddetti mi (QR ya da vehicleId ile). */
export const firmaDisiMi = (mesaj: string | null | undefined): boolean => (mesaj ?? '').trim() === FIRMA_DISI_MESAJI;

/** Arac kaynagi aciklamasi (Ariza Bildir ekranindaki arac kartinin alt satiri). */
export const aracKaynakMetni = (arac: Pick<SurucuArac, 'kaynak'> | null | undefined): string => {
    switch (arac?.kaynak) {
        case 'MESAI': return 'Açık mesainizdeki araç';
        case 'SABIT': return 'Size tanımlı araç';
        case 'QR': return 'QR kodu ile seçildi';
        case 'SECIM': return 'Seçilen araç';
        default: return '';
    }
};

// ---------------------------------------------------------------- Kontrol listesi denetimi

export type MaddeCevabi = {
    sonuc?: KontrolSonucu
    not?: string
    fotografSayisi: number
};

export type MaddeEksigi = { maddeId: string, sira: number, mesaj: string };

/**
 * Gonderim oncesi denetim (sunucu da ayni kurallari uygular, mesajlar sunucuyla ayni):
 * cevapsiz madde, fotograf zorunlu maddede fotograf yok (sonuc ne olursa olsun), maddede 3'ten fazla fotograf.
 * Dizi sira sirasiyla doner; bossa gonderilebilir.
 */
export const kontrolEksikleri = (maddeler: KontrolListesiMaddesi[], cevaplar: Record<string, MaddeCevabi | undefined>): MaddeEksigi[] => {
    const sonuc: MaddeEksigi[] = [];

    for (const m of [...maddeler].sort((a, b) => a.sira - b.sira)) {
        const c = cevaplar[m.kontrolListesiMaddesiId];

        if (!c?.sonuc)
            sonuc.push({ maddeId: m.kontrolListesiMaddesiId, sira: m.sira, mesaj: `Bütün maddeleri cevaplayın: ${m.sira}. madde.` });
        else if (m.fotografZorunlu && (c.fotografSayisi ?? 0) === 0)
            sonuc.push({ maddeId: m.kontrolListesiMaddesiId, sira: m.sira, mesaj: `Fotoğraf zorunlu maddelerde fotoğraf ekleyin: ${m.sira}. madde (${m.metin}).` });
        else if ((c.fotografSayisi ?? 0) > MADDE_EN_COK_FOTOGRAF)
            sonuc.push({ maddeId: m.kontrolListesiMaddesiId, sira: m.sira, mesaj: `${m.sira}. madde: en çok ${MADDE_EN_COK_FOTOGRAF} fotoğraf eklenebilir.` });
    }

    return sonuc;
};

/**
 * Cevrimdisi gonderimde (kayit taslakta beklerken) ariza onerisi cihazda hesaplanir: "Uygun değil" maddeler kategoriye
 * gore gruplanir (kategorisiz madde = 99 Diğer), aciklama madde metinleri ve notlarindan olusur. Sunucu yanitinda
 * arizaOnerileri geldiyse o kullanilir.
 */
export const yerelArizaOnerileri = (
    maddeler: KontrolListesiMaddesi[],
    cevaplar: Record<string, MaddeCevabi | undefined>,
    vehicleId: string,
): ArizaOnerisi[] => {
    const gruplar = new Map<number, string[]>();

    for (const m of [...maddeler].sort((a, b) => a.sira - b.sira)) {
        const c = cevaplar[m.kontrolListesiMaddesiId];

        if (c?.sonuc !== UYGUN_DEGIL) continue;

        const kategori = m.arizaKategorisi ?? DIGER_KATEGORI;
        const not = (c.not ?? '').trim();
        const satirlar = gruplar.get(kategori) ?? [];

        satirlar.push(not ? `${m.metin}: ${not}` : m.metin);
        gruplar.set(kategori, satirlar);
    }

    return [...gruplar.entries()].map(([kategori, satirlar]) => ({
        arizaKategorisi: kategori,
        arizaKategorisiAdi: kategoriAdi(kategori) || maddeler.find(m => m.arizaKategorisi === kategori)?.arizaKategorisiAdi || '',
        aciklama: `Araç kontrolünde uygun değil: ${satirlar.join('; ')}`,
        vehicleId,
        kontrolKaydiId: null,
    }));
};

// ---------------------------------------------------------------- Tarih

const iki = (n: number) => String(n).padStart(2, '0');

/** Telefon saatiyle "yyyy-MM-ddTHH:mm:ss" (cihazZamani; sunucu kayit zamani olarak kendi saatini kullanir). */
export const yerelZaman = (d: Date): string =>
    `${d.getFullYear()}-${iki(d.getMonth() + 1)}-${iki(d.getDate())}T${iki(d.getHours())}:${iki(d.getMinutes())}:${iki(d.getSeconds())}`;

/** "yyyy-MM-ddTHH:mm:ss" -> "dd.MM.yyyy HH:mm" (taslak listesinde). Bicim tanınmazsa oldugu gibi. */
export const zamanMetni = (iso: string | null | undefined): string => {
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(iso ?? '');

    return m ? `${m[3]}.${m[2]}.${m[1]} ${m[4]}:${m[5]}` : (iso ?? '');
};
