import { eksikMesaiHedefi } from './eksikMesai';

/**
 * Ek mesai daveti (30.10.2026, #515). Yeni talepte (gecmis tarihli de, 02.11.2026) kisi sayisi kadar personel secilir; secilene davet bildirimi gider.
 * Kurallari sunucu da denetler; burasi ekrani ve bildirime tiklaninca acilacak yeri belirler.
 */

export const DAVET_BEKLIYOR = 1;
export const DAVET_KALIYOR = 2;
export const DAVET_KALAMIYOR = 3;

/** Ek mesai talebi onayi (02.11.2026). */
export const ONAY_BEKLIYOR = 1;
export const ONAY_REVIZE = 3;
export const onayAkisinda = (durum: number | null | undefined): boolean => durum === ONAY_BEKLIYOR || durum === ONAY_REVIZE;

export const davetDurumMetni = (durum: number | null | undefined): string => {
    switch (durum) {
        case DAVET_KALIYOR: return 'Kalıyor';
        case DAVET_KALAMIYOR: return 'Kalamıyor';
        case DAVET_BEKLIYOR: return 'Bekliyor';
        default: return 'Davetsiz';
    }
};

export const davetDurumTonu = (durum: number | null | undefined): 'yesil' | 'kirmizi' | 'mavi' | 'gri' => {
    switch (durum) {
        case DAVET_KALIYOR: return 'yesil';
        case DAVET_KALAMIYOR: return 'kirmizi';
        case DAVET_BEKLIYOR: return 'mavi';
        default: return 'gri';
    }
};

export type BildirimHedefi =
    | { ekran: 'EkMesaiDavet', parametre: { mesaiTalebiId?: string } }
    | { ekran: 'EkMesaiDavetYonetim', parametre: { mesaiTalebiId: string } }
    | { ekran: 'MesaiPlanlama', parametre: { sekme?: 'onay' } }
    | { ekran: 'MesaiTalebiYeni', parametre: { mesaiTalebiId: string } }
    | { ekran: 'Vardiyam', parametre: {} }
    | { ekran: 'IzinOnaylari', parametre: {} }
    | { ekran: 'Sohbet', parametre: { konusmaId: string } }
    | { ekran: 'Mesajlar', parametre: {} }
    | { ekran: 'MesaiGecmisiGun', parametre: { yil: number, ay: number, donemAdi: string, yalnizEksik?: boolean } }
    | { ekran: 'ArizaBildirimlerim', parametre: { arizaBildirimiId?: string } };

/** Bildirim verisinden acilacak ekran; iptal ve mesai hatirlatmada ekran acilmaz (uygulama acilir). */
export const bildirimHedefi = (veri: Record<string, unknown> | undefined | null): BildirimHedefi | undefined => {
    const talepId = typeof veri?.talepId === 'string' && veri.talepId ? veri.talepId : undefined;

    switch (veri?.tur) {
        case 'ek_mesai_davet':
            return { ekran: 'EkMesaiDavet', parametre: { mesaiTalebiId: talepId } };
        case 'ek_mesai_red':
        case 'ek_mesai_yanit_yok':
            return talepId ? { ekran: 'EkMesaiDavetYonetim', parametre: { mesaiTalebiId: talepId } } : undefined;
        case 'ek_mesai_onay':
            return { ekran: 'MesaiPlanlama', parametre: { sekme: 'onay' } };
        case 'ek_mesai_onaylandi':
            return { ekran: 'MesaiPlanlama', parametre: {} };
        case 'ek_mesai_revize':
            return talepId ? { ekran: 'MesaiTalebiYeni', parametre: { mesaiTalebiId: talepId } } : { ekran: 'MesaiPlanlama', parametre: {} };
        // IK Faz 3 (03.11.2026): izin / gun degisimi istegi onaylayiciya, karar istegin sahibine.
        case 'izin_istek':
        case 'takas_istek':
            return { ekran: 'IzinOnaylari', parametre: {} };
        case 'izin_karar':
        case 'takas_karar':
            return { ekran: 'Vardiyam', parametre: {} };
        // 4.14 (#615): yeni mesaj bildirimi sohbeti acar.
        case 'mesaj':
            return typeof veri?.konusmaId === 'string' && veri.konusmaId ? { ekran: 'Sohbet', parametre: { konusmaId: veri.konusmaId } } : { ekran: 'Mesajlar', parametre: {} };
        // 4.15 Eksik Mesai (21.11.2026): Mesai Gecmisim'in o ayi, yalniz eksik kayitlar.
        case 'eksik_mesai':
            return eksikMesaiHedefi(veri);
        // Bakim Onarim Faz 5A (13.12.2026): ariza bildirimi durum bildirimi -> Bildirimlerim, kaydin ayrintisi acilir.
        case 'ariza_bildirimi':
            return {
                ekran: 'ArizaBildirimlerim',
                parametre: typeof veri?.arizaBildirimiId === 'string' && veri.arizaBildirimiId ? { arizaBildirimiId: veri.arizaBildirimiId } : {},
            };
        default:
            return undefined;
    }
};

/**
 * Davet yonetimi: mevcut + eklenen - cikarilan kisi sayisi kisi sayisina esit olmali.
 * Hata metni ya da uygunsa null.
 */
export const davetSayiHatasi = (secilen: number, kisi: number): string | null => {
    if (secilen === kisi)
        return null;
    return secilen < kisi ? `${kisi - secilen} kişi daha seçiniz.` : `${secilen - kisi} kişiyi çıkarınız ya da kişi sayısını artırınız.`;
};
