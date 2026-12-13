import { api } from './client';
import { ApiResponse } from '../types/api.types';
import {
    AracBulRequest,
    ArizaBildirRequest,
    ArizaBildirSonucu,
    BildirimlerimRequest,
    BildirimlerimResponse,
    KontrolListesiFormu,
    KontrolListesiGonderRequest,
    KontrolListesiGonderSonucu,
    KorumaliDosyaBilgi,
    SurucuArac,
    SurucuArizaBildirimDetay,
    SurucuBakimBaslangic,
} from '../types/bakim.types';

/**
 * Bakim Onarim Faz 5A (13.12.2026): surucu ariza bildirimi ve arac kontrol listesi (/SurucuBakim/*, yalniz oturum;
 * firma ve kisi sunucuda oturumdan bulunur).
 *
 * Gonderim / arac bulma uclari sessizdir (uyari penceresini baglanti katmani acmaz): ekran hatayi siniflandirir
 * (utils/bakimTaslak.ts hataSinifi) — baglanti yoksa taslak saklanir, kural hatasinda mesaj gosterilir.
 * arkaPlan: taslak kuyrugunun kendiliginden gonderimi (yukleniyor perdesi acilmaz).
 */

/** Gonderim zaman asimi: zayif baglantida istek sonsuza dek beklemesin (taslak kalir, sonra yeniden denenir). */
const ZAMAN_ASIMI = 30000;
const YUKLEME_ZAMAN_ASIMI = 90000;

type Secenek = { arkaPlan?: boolean };

export const getBakimBaslangic = async (s: Secenek = {}): Promise<SurucuBakimBaslangic> => {
    const res = await api.post<ApiResponse<SurucuBakimBaslangic>>('/SurucuBakim/Baslangic', {}, { sessiz: true, arkaPlan: s.arkaPlan, timeout: ZAMAN_ASIMI });

    return res.data.data;
};

export const aracBul = async (body: AracBulRequest): Promise<SurucuArac> => {
    const res = await api.post<ApiResponse<SurucuArac>>('/SurucuBakim/AracBul', body, { sessiz: true, timeout: ZAMAN_ASIMI });

    return res.data.data;
};

export const arizaBildir = async (body: ArizaBildirRequest, s: Secenek = {}): Promise<ArizaBildirSonucu> => {
    const res = await api.post<ApiResponse<ArizaBildirSonucu>>('/SurucuBakim/ArizaBildir', body, { sessiz: true, arkaPlan: s.arkaPlan, timeout: ZAMAN_ASIMI });

    return res.data.data;
};

/** Bildirimlerim: hata mesajini baglanti katmani gosterir. */
export const getBildirimlerim = async (body: BildirimlerimRequest, sessiz?: boolean): Promise<BildirimlerimResponse> => {
    const res = await api.post<ApiResponse<BildirimlerimResponse>>('/SurucuBakim/Bildirimlerim', body, { sessiz });

    return res.data.data ?? { list: [], totalRecordCount: 0 };
};

export const getBildirimDetay = async (id: string): Promise<SurucuArizaBildirimDetay> => {
    const res = await api.post<ApiResponse<SurucuArizaBildirimDetay>>('/SurucuBakim/BildirimDetay', { id });

    return res.data.data;
};

export const getKontrolListesi = async (body: AracBulRequest): Promise<KontrolListesiFormu> => {
    const res = await api.post<ApiResponse<KontrolListesiFormu>>('/SurucuBakim/KontrolListesi', body, { sessiz: true, timeout: ZAMAN_ASIMI });

    return res.data.data;
};

export const kontrolListesiGonder = async (body: KontrolListesiGonderRequest, s: Secenek = {}): Promise<KontrolListesiGonderSonucu> => {
    const res = await api.post<ApiResponse<KontrolListesiGonderSonucu>>('/SurucuBakim/KontrolListesiGonder', body, { sessiz: true, arkaPlan: s.arkaPlan, timeout: ZAMAN_ASIMI });

    return res.data.data;
};

/**
 * Fotograf yukleme: korumali dosya ucu (multipart, modul BAKIM) -> data.id. Yuklenen dosya taslaktir (yalniz yukleyen
 * gorur); ariza / kontrol istegindeki fotografIdleri ile kayda baglanir. Gonderim bicimi api/mesaj.ts fotografGonder ile ayni.
 */
export const bakimFotografiYukle = async (f: { uri: string, ad: string, tur: string }, s: Secenek = {}): Promise<string> => {
    const veri = new FormData();
    veri.append('modul', 'BAKIM');
    veri.append('dosya', { uri: f.uri, name: f.ad, type: f.tur } as any);

    const res = await api.post<ApiResponse<KorumaliDosyaBilgi>>('/KorumaliDosya/Yukle', veri, {
        sessiz: true,
        arkaPlan: s.arkaPlan,
        timeout: YUKLEME_ZAMAN_ASIMI,
        headers: { 'Content-Type': 'multipart/form-data' },
        transformRequest: (d) => d,
    });

    return res.data.data.id;
};

/** Fotograf gosterimi: 5 dakikalik akis adresi ("/KorumaliDosya/Akis/{anahtar}", oturumsuz GET). Sessiz: resim acilmazsa kutu bos kalir. */
export const bakimFotografBaglantisi = async (id: string): Promise<string> => {
    const res = await api.post<ApiResponse<{ adres: string }>>('/KorumaliDosya/Baglanti', { id }, { sessiz: true, arkaPlan: true });

    return res.data.data.adres;
};
