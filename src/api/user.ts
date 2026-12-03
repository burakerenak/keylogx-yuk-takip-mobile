import { api } from './client';
import { ApiResponse } from '../types/api.types';
import { GetMyProfileResponse, LoginRequest, LoginResponse, UpdateFirebaseTokenRequest, UpdateFirebaseTokenResponse } from '../types/user.types';

/** Otomatik giriste sunucu yanitini en cok bu kadar bekle (ms). */
export const OTOMATIK_GIRIS_SURESI = 15000;

/**
 * Giris. otomatik: "Beni hatirla" ile acilista yapilan giris (03.12.2026): hata penceresi gosterilmez
 * (sonucu cagiran degerlendirir) ve sunucu 15 sn'de yanit vermezse baglanti hatasi sayilir.
 */
export const login = async (
    body: LoginRequest,
    otomatik = false
): Promise<LoginResponse> => {
    const res = await api.post<ApiResponse<LoginResponse>>('/User/Login', body, otomatik ? { sessiz: true, timeout: OTOMATIK_GIRIS_SURESI } : undefined);

    return res.data.data; // 👈 burada type-safe
};

/**
 * Bildirim adresi (FCM token) kaydi. #541: sunucu ayni adresi baska kullanicilardan siler; { token: '' } cagiranin adresini siler.
 * sessiz: hata olursa uyari penceresi gosterilmez (arka planda yapilan kayit / silme).
 */
export const updateFirebaseToken = async (
    body: UpdateFirebaseTokenRequest,
    sessiz = false
): Promise<UpdateFirebaseTokenResponse> => {
    const res = await api.post<ApiResponse<UpdateFirebaseTokenResponse>>('/User/UpdateFirebaseToken', body, { sessiz });

    return res.data.data; // 👈 burada type-safe
};
/** 4.3 Profilim: oturumdaki kullanicinin tanim bilgileri. */
export const getMyProfile = async (): Promise<GetMyProfileResponse> => {
    const res = await api.post<ApiResponse<GetMyProfileResponse>>('/User/GetMyProfile', {});

    return res.data.data;
};

/** 4.3 Sifre degistir: basarida sunucu kullanicinin tum oturumlarini dusurur. */
export const changeMyPassword = async (body: { currentPassword: string, newPassword: string }): Promise<string> => {
    const res = await api.post<ApiResponse<boolean>>('/User/ChangeMyPassword', body);

    return res.data.message ?? 'Şifreniz değiştirildi.';
};
