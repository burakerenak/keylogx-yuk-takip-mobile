import { AppState } from 'react-native';
import * as Keychain from 'react-native-keychain';
import { create } from 'zustand';
import { useAuthStore } from '../store/authStore';
import { arizaBildir, bakimFotografiYukle, kontrolListesiGonder } from '../api/surucuBakim';
import { ArizaBildirSonucu, KontrolListesiGonderSonucu } from '../types/bakim.types';
import {
    Taslak,
    arizaIstegi,
    fotografKimligiYaz,
    gonderilecekTaslaklar,
    hataSinifi,
    kontrolIstegi,
    taslakCikar,
    taslakKoy,
    taslaklariOku,
    taslaklariYaz,
    yuklenecekFotograflar,
} from '../utils/bakimTaslak';

/**
 * Bakim Onarim Faz 5A (13.12.2026): cevrimdisi ariza bildirimi / kontrol listesi taslaklari.
 *
 * - Taslaklar telefonda guvenli depoda (react-native-keychain; uygulamanin mevcut kalici deposu, ek paket yok) JSON olarak
 *   saklanir; fotograflar dosya adresiyle durur, gonderimde yuklenir.
 * - Gonderim her zaman ayni istemci anahtariyla: ayni taslak iki kez gitse de sunucuda tek kayit olur.
 * - Kendiliginden gonderim: oturum acilinca, uygulama one gelince ve taslak varken dakikada bir (baglanti degisimini
 *   dinleyen paket yok; basarisiz deneme sessizdir).
 */

const DEPO_ANAHTARI = 'bakim-taslaklari';
const YENIDEN_DENEME_ARALIGI = 60000;

type TaslakDurumu = {
    yuklendi: boolean
    taslaklar: Taslak[]
};

export const useBakimTaslakStore = create<TaslakDurumu>(() => ({ yuklendi: false, taslaklar: [] }));

// ---------------------------------------------------------------- Kalici depo

let yuklemeIsi: Promise<void> | null = null;

/** Ilk kullanimda depodan okunur (bir kez). */
export const taslaklariYukle = (): Promise<void> => {
    if (!yuklemeIsi)
        yuklemeIsi = (async () => {
            try {
                const kayit = await Keychain.getInternetCredentials(DEPO_ANAHTARI);
                const okunan = kayit === false ? [] : taslaklariOku(kayit.password);
                // Okuma surerken eklenen taslak kaybolmasin.
                const bellekte = useBakimTaslakStore.getState().taslaklar;
                const birlesik = bellekte.reduce(taslakKoy, okunan);

                useBakimTaslakStore.setState({ taslaklar: birlesik, yuklendi: true });
            } catch {
                useBakimTaslakStore.setState({ yuklendi: true });
            }
        })();

    return yuklemeIsi;
};

/** Yazmalar sirayla (son durum en son yazilir). */
let yazmaZinciri: Promise<void> = Promise.resolve();

const kaydet = (liste: Taslak[]) => {
    useBakimTaslakStore.setState({ taslaklar: liste });

    const metin = taslaklariYaz(liste);

    yazmaZinciri = yazmaZinciri
        .then(async () => {
            if (liste.length)
                await Keychain.setInternetCredentials(DEPO_ANAHTARI, DEPO_ANAHTARI, metin);
            else
                await Keychain.resetInternetCredentials({ server: DEPO_ANAHTARI });
        })
        .catch(() => undefined);

    return yazmaZinciri;
};

export const taslakSakla = async (t: Taslak) => {
    await taslaklariYukle();
    await kaydet(taslakKoy(useBakimTaslakStore.getState().taslaklar, t));
};

export const taslakSil = async (anahtar: string) => {
    await taslaklariYukle();
    await kaydet(taslakCikar(useBakimTaslakStore.getState().taslaklar, anahtar));
};

const guncelTaslak = (anahtar: string) => useBakimTaslakStore.getState().taslaklar.find(x => x.anahtar === anahtar);

// ---------------------------------------------------------------- Gonderim

export type GonderimSonucu =
    | { durum: 'gonderildi', ariza?: ArizaBildirSonucu, kontrol?: KontrolListesiGonderSonucu }
    /** Baglanti yok: taslak saklandi, sonra kendiliginden gonderilecek. */
    | { durum: 'bekliyor' }
    /** Sunucu kurali reddetti (mesaj). Kontrol listesinde ayni gun ikinci doldurma uyarisi da buradan doner (uyari dolu). */
    | { durum: 'hata', mesaj: string, uyari?: string };

/** Ayni taslak ayni anda iki kez islenmesin (ekrandaki gonderim + arka plan dongusu). */
const islemde = new Set<string>();

/**
 * Taslagi gonderir: once yuklenmemis fotograflar (alinan kimlik hemen taslaga yazilir), sonra kayit istegi.
 * - gonderildi: taslak silinir.
 * - bekliyor (baglanti): taslak kalir, deneme sayisi artar.
 * - hata (kural): taslak "Gönderilemedi" olarak kalir (kendiliginden yeniden denenmez); ekran isterse siler.
 */
export const taslakGonder = async (anahtar: string, s: { arkaPlan?: boolean } = {}): Promise<GonderimSonucu> => {
    await taslaklariYukle();

    if (islemde.has(anahtar))
        return { durum: 'bekliyor' };

    islemde.add(anahtar);

    try {
        let t = guncelTaslak(anahtar);

        if (!t)
            return { durum: 'hata', mesaj: 'Taslak bulunamadı.' };

        for (const f of yuklenecekFotograflar(t)) {
            const id = await bakimFotografiYukle(f, s);
            t = fotografKimligiYaz(guncelTaslak(anahtar) ?? t, f.uri, id);
            await kaydet(taslakKoy(useBakimTaslakStore.getState().taslaklar, t));
        }

        if (t.tur === 'ariza') {
            const sonuc = await arizaBildir(arizaIstegi(t), s);
            await taslakSil(anahtar);
            return { durum: 'gonderildi', ariza: sonuc };
        }

        const sonuc = await kontrolListesiGonder(kontrolIstegi(t), s);

        if (!sonuc?.kaydedildi) {
            // Ayni gun ikinci doldurma: kullanici "yine de gönder" demeden gonderilmez.
            const mesaj = sonuc?.uyari || sonuc?.mesaj || 'Kontrol listesi kaydedilmedi.';
            const son = guncelTaslak(anahtar);
            if (son) await kaydet(taslakKoy(useBakimTaslakStore.getState().taslaklar, { ...son, hata: mesaj }));
            return { durum: 'hata', mesaj, uyari: sonuc?.uyari ?? undefined };
        }

        await taslakSil(anahtar);
        return { durum: 'gonderildi', kontrol: sonuc };
    } catch (hata) {
        const sinif = hataSinifi(hata);
        const son = guncelTaslak(anahtar);

        if (sinif.tur === 'baglanti') {
            if (son) await kaydet(taslakKoy(useBakimTaslakStore.getState().taslaklar, { ...son, deneme: (son.deneme ?? 0) + 1 }));
            return { durum: 'bekliyor' };
        }

        if (son) await kaydet(taslakKoy(useBakimTaslakStore.getState().taslaklar, { ...son, hata: sinif.mesaj }));
        return { durum: 'hata', mesaj: sinif.mesaj };
    } finally {
        islemde.delete(anahtar);
    }
};

/** Kural hatasi almis taslagi yeniden kuyruga alir (kontrolde istenirse "yine de gönder" ile). */
export const taslagiYenidenDene = async (anahtar: string, yineDeGonder?: boolean): Promise<GonderimSonucu> => {
    await taslaklariYukle();
    const t = guncelTaslak(anahtar);

    if (!t)
        return { durum: 'hata', mesaj: 'Taslak bulunamadı.' };

    const yeni: Taslak = t.tur === 'kontrol' && yineDeGonder
        ? { ...t, hata: null, istek: { ...t.istek, yineDeGonder: true } }
        : { ...t, hata: null };

    await kaydet(taslakKoy(useBakimTaslakStore.getState().taslaklar, yeni));

    return taslakGonder(anahtar);
};

let donguSuruyor = false;

/** Oturumdaki kullanicinin bekleyen taslaklarini sirayla gonderir; ilk baglanti hatasinda durur (sonra yeniden denenir). */
export const bekleyenleriGonder = async (): Promise<void> => {
    if (donguSuruyor)
        return;

    donguSuruyor = true;

    try {
        await taslaklariYukle();

        const kullanici = useAuthStore.getState().user?.id;

        for (const t of gonderilecekTaslaklar(useBakimTaslakStore.getState().taslaklar, kullanici)) {
            const sonuc = await taslakGonder(t.anahtar, { arkaPlan: true });

            if (sonuc.durum === 'bekliyor')
                break;
        }
    } catch {
        // Sessiz: sonraki denemede yeniden.
    } finally {
        donguSuruyor = false;
    }
};

/**
 * Oturum boyunca kendiliginden gonderim (AppNavigator kurulunca baslar, cikista durur):
 * hemen bir kez, uygulama her one geldiginde ve taslak varken dakikada bir.
 */
export const taslakGondericiyiBaslat = (): (() => void) => {
    bekleyenleriGonder();

    const abonelik = AppState.addEventListener('change', durum => {
        if (durum === 'active')
            bekleyenleriGonder();
    });

    const zamanlayici = setInterval(() => {
        const kullanici = useAuthStore.getState().user?.id;

        if (AppState.currentState === 'active' && gonderilecekTaslaklar(useBakimTaslakStore.getState().taslaklar, kullanici).length)
            bekleyenleriGonder();
    }, YENIDEN_DENEME_ARALIGI);

    return () => {
        abonelik.remove();
        clearInterval(zamanlayici);
    };
};
