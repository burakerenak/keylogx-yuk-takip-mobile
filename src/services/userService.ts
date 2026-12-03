import * as Keychain from 'react-native-keychain';
import { LoginResponse } from '../types/user.types';
import { Kimlik } from '../utils/otomatikGiris';

const USER_KEY = 'user';

/** "Beni hatirla" kullanici adi + sifre (03.12.2026): ayri guvenli kayit (Keychain / Android Keystore), duz depoya yazilmaz. */
const KIMLIK_KEY = 'kimlik';

export const saveUser = async (user: LoginResponse): Promise<void> => {
    await Keychain.setInternetCredentials(
        USER_KEY,
        USER_KEY,
        JSON.stringify(user)
    );
};

export const getUser = async (): Promise<LoginResponse | null> => {
    const credentials = await Keychain.getInternetCredentials(USER_KEY);

    if (credentials === false) {
        return null;
    }

    return JSON.parse(credentials.password) as LoginResponse;
};

/**
 * Hatirlanan kullaniciyi siler (Cikis Yap, "Beni hatirla" kapali giris, sifre degisimi).
 * Kayit setInternetCredentials(server = USER_KEY) ile yapildigi icin silme de server ile olmali; eskiden
 * { service } veriliyordu, kayit silinmiyor ve uygulama yeniden acilinca cikis yapilan kullaniciyla giriyordu (21.10.2026).
 */
export const deleteUser = async (): Promise<void> => {
    await Keychain.resetInternetCredentials({
        server: USER_KEY,
    });
};

export const kimlikKaydet = async (_kimlik: Kimlik): Promise<void> => {
    await Keychain.setInternetCredentials(KIMLIK_KEY, _kimlik.kullaniciAdi, _kimlik.sifre);
};

export const kimlikGetir = async (): Promise<Kimlik | null> => {
    const kayit = await Keychain.getInternetCredentials(KIMLIK_KEY);

    if (kayit === false || !kayit.username || !kayit.password)
        return null;

    return { kullaniciAdi: kayit.username, sifre: kayit.password };
};

export const kimlikSil = async (): Promise<void> => {
    await Keychain.resetInternetCredentials({
        server: KIMLIK_KEY,
    });
};

/** Hatirlanan oturum + kullanici adi / sifre birlikte silinir: otomatik giris durur. Biri silinemese digeri yine silinir. */
export const hatirlananlariSil = async (): Promise<void> => {
    await Promise.allSettled([deleteUser(), kimlikSil()]);
};
