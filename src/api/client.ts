import axios from 'axios';
import { useAuthStore } from '../store/authStore';
import { Alert } from 'react-native';
import { useLoadingStore } from '../store/loadingStore';
import { API_URL } from '../config';
import { LoginResponse } from '../types/user.types';
import { deleteUser, hatirlananlariSil, kimlikGetir, saveUser } from '../services/userService';
import { otomatikGiris, tekSeferlik } from '../utils/otomatikGiris';

declare module 'axios' {
    interface AxiosRequestConfig {
        /** true: hata olursa uyari penceresi gosterilmez (arka planda yenilenen ozetler icin). */
        sessiz?: boolean;
        /** true: yukleniyor perdesi acilmaz (sohbet gibi arka planda yenilenen istekler, 4.14). */
        arkaPlan?: boolean;
        /** Ic kullanim: 401 sonrasi yeniden giristen sonra tekrarlanan istek (ikinci kez denenmez). */
        yenidenDenendi?: boolean;
        /** Ic kullanim: 401 sonrasi yapilan sessiz yeniden giris istegi. */
        oturumYenileme?: boolean;
    }
}

/** Sunucu adresi src/config.ts'ten gelir (TEST derlemesi icin oradaki tek degeri degistirin). */
export const api = axios.create({
    baseURL: API_URL,
});

/** Otomatik giristeki ile ayni bekleme (api/user.ts OTOMATIK_GIRIS_SURESI; dongusel import olmasin diye burada). */
const YENIDEN_GIRIS_SURESI = 15000;

/**
 * Kayitli kullanici adi + sifreyle sessiz yeniden giris. Ayni anda gelen 401'ler tek girisi paylasir.
 * Bu arada Cikis Yap'a basildiysa (oturum kapali) yeni oturum acilmaz.
 */
const oturumuYenile = tekSeferlik(async (): Promise<LoginResponse | null> => {
    const sonuc = await otomatikGiris<LoginResponse>({
        kimlikGetir,
        girisYap: async (k) => {
            const res = await api.post('/User/Login', { username: k.kullaniciAdi, password: k.sifre, application: 'MOBILE' },
                { sessiz: true, arkaPlan: true, oturumYenileme: true, timeout: YENIDEN_GIRIS_SURESI });
            return res.data.data as LoginResponse;
        },
        kimlikSil: hatirlananlariSil,
    });

    if (sonuc.durum !== 'basarili' || !useAuthStore.getState().user)
        return null;

    useAuthStore.getState().signIn(sonuc.kullanici);
    saveUser(sonuc.kullanici).catch(() => undefined);

    return sonuc.kullanici;
});

/** Oturum kapanir; telefondaki eski oturum da silinir (yoksa her acilista gecersiz anahtarla girip yeniden atilir). */
const oturumuDusur = () => {
    useAuthStore.getState().signOut();
    deleteUser().catch(() => undefined);
};

api.interceptors.request.use((config) => {
    if (!config.arkaPlan)
        useLoadingStore.getState().show();

    const token = useAuthStore.getState().user?.token;
    const companyId = useAuthStore.getState().user?.companyId;

    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
        config.headers.set('SelectedCompanyId', companyId);
    }

    return config;
});

api.interceptors.response.use((response) => {
    if (!response.config?.arkaPlan)
        useLoadingStore.getState().hide();

    const res = response.data;

    // 👉 BUSINESS ERROR HANDLING
    if (res && res.isSuccess === false) {
        if (!response.config?.sessiz)
            Alert.alert('Hata', res.message || 'Bir hata oluştu');

        // reject ederek service layer'a düşmesini engelliyoruz
        return Promise.reject(res);
    }

    return response;
}, (error) => {
    if (!error?.config?.arkaPlan)
        useLoadingStore.getState().hide();

    // HTTP ERROR HANDLING
    const message = error?.response?.data?.message || 'Sunucu hatası oluştu';



    // 401: oturum anahtari gecersiz (12 saat doldu ya da sifre degisti). "Beni hatirla" kaydi varsa sessizce yeniden
    // giris yapilir ve istek bir kez tekrarlanir (03.12.2026); olmazsa oturum kapanir, eski kayitli oturum da silinir.
    if (error?.response?.status === 401) {
        const istek = error?.config;

        if (istek && !istek.yenidenDenendi && !istek.oturumYenileme && useAuthStore.getState().user) {
            return oturumuYenile().then((kullanici) => {
                if (!kullanici) {
                    oturumuDusur();
                    return Promise.reject(error);
                }

                istek.yenidenDenendi = true;
                return api(istek);
            });
        }

        if (!istek?.oturumYenileme)
            oturumuDusur();
    }
    else if (!error?.config?.sessiz) {
        Alert.alert('Hata', message);
    }

    return Promise.reject(error);
});