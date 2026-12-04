import React, { useEffect } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { RootNavigator } from './src/navigation/RootNavigator';
import { useAuthStore } from './src/store/authStore';
import { Alert, Platform, StatusBar } from 'react-native';
import { getUser, hatirlananlariSil, kimlikGetir, otomatikGirisKapaliMi, saveUser } from './src/services/userService';
import { login } from './src/api/user';
import { LoginResponse } from './src/types/user.types';
import { otomatikGiris } from './src/utils/otomatikGiris';
import LoadingOverlay from './src/components/LoadingOverlay';
import notificationService from './src/services/notificationService';
import { bildirimAdresiniKaydet } from './src/services/oturum';
import GuncellemePenceresi from './src/components/GuncellemePenceresi';
import Toast from 'react-native-toast-message';
import { yerelBildirimGoster } from './src/services/yerelBildirim';
import { bekleyeniAc, bildirimAc } from './src/services/bildirimYonlendirme';
import { bildirimHedefi } from './src/utils/mesaiDavet';
import { navigationRef } from './src/navigation/navigationRef';
import { getMessaging } from '@react-native-firebase/messaging';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useMesajStore } from './src/store/mesajStore';
import { theme } from './src/theme/theme';

export default function App() {
    const signIn = useAuthStore((s) => s.signIn);
    const setHydrated = useAuthStore((s) => s.setHydrated);

    useEffect(() => {
        const init = async () => {
            await notificationService.initialize();

            // "Beni hatirla" (03.12.2026): kayitli kullanici adi + sifreyle yeniden giris yapilir; 12 saatlik oturum
            // anahtari dolmus olsa da kullanici dogrudan icerde acar.
            const sonuc = await otomatikGiris<LoginResponse>({
                kimlikGetir,
                girisYap: (k) => login({ username: k.kullaniciAdi, password: k.sifre, application: 'MOBILE' }, true),
                kimlikSil: hatirlananlariSil,
                // Cikis Yap denmisse acilista girilmez; giris ekrani kutular dolu acilir (04.12.2026).
                otomatikKapali: otomatikGirisKapaliMi,
            });

            let user: LoginResponse | null = null;

            if (sonuc.durum === 'kapali') {
                // Cikis yapilmis: oturum yok, giris ekrani.
            }
            else if (sonuc.durum === 'basarili') {
                user = sonuc.kullanici;
                await saveUser(user).catch(() => undefined);
            }
            else if (sonuc.durum === 'reddedildi') {
                // Sifre degismis ya da kullanici pasif: kayit silindi, giris ekrani acilir.
                Alert.alert('Otomatik giriş yapılamadı', `${sonuc.mesaj ? sonuc.mesaj + '\n\n' : ''}Lütfen kullanıcı adı ve şifrenizle yeniden giriş yapın.`);
            }
            else {
                // Kayit yok (eski surumden gelen oturum) ya da baglanti yok: telefondaki son oturumla acilir (eski davranis).
                user = await getUser().catch(() => null);
            }

            if (user) {
                // Bildirim adresi bu kullaniciya yeniden kaydedilir (#541; cikista silinmis olabilir).
                // Sessiz ve beklemeden: acilisi geciktirmez.
                signIn(user);
                bildirimAdresiniKaydet();
            }

            setHydrated(true);
        };

        init();
    }, []);

    // Yenilenen bildirim adresi giris yapmis kullaniciya kaydedilir (#541); oturum yoksa bir sonraki giriste kaydedilir.
    useEffect(() => {
        const unsubscribe = getMessaging().onTokenRefresh(token => {
            if (useAuthStore.getState().user)
                bildirimAdresiniKaydet(token);
        });

        return unsubscribe;
    }, []);

    useEffect(() => {
        const unsubscribe = getMessaging().onMessage(async remoteMessage => {
            if (remoteMessage && remoteMessage.notification && remoteMessage.notification.body && remoteMessage.notification.title) {
                // 4.14 (#615): mesaj bildirimi uygulama acikken: o sohbet aciksa gosterilmez; degilse dokununca sohbeti acan kisa uyari.
                if (remoteMessage.data?.tur === 'mesaj') {
                    if (useMesajStore.getState().acikKonusmaId === remoteMessage.data?.konusmaId)
                        return;
                    Toast.show({ type: 'info', text1: remoteMessage.notification.title, text2: remoteMessage.notification.body, onPress: () => { Toast.hide(); bildirimAc(remoteMessage.data); } });
                    return;
                }
                // Uygulama acikken: Android bildirim alanina sesli bildirim (#505); iOS banner + sesi sistem gosterir (firebase.json).
                yerelBildirimGoster(remoteMessage.notification.title, remoteMessage.notification.body);
                // Ek mesai daveti / ret: yerel bildirim veri tasimaz, uygulama acikken dogrudan sorulur (#515).
                if (bildirimHedefi(remoteMessage.data)) {
                    Alert.alert(remoteMessage.notification.title, remoteMessage.notification.body, [
                        { text: 'Sonra', style: 'cancel' },
                        { text: 'Aç', onPress: () => bildirimAc(remoteMessage.data) },
                    ]);
                    return;
                }
                if (Platform.OS === 'ios')
                    return;
                Toast.show({
                    type: 'info',
                    text1: remoteMessage.notification.title,
                    text2: remoteMessage.notification.body,
                });
            }
        });

        return unsubscribe;
    }, []);

    // Bildirime tiklama: arka plandayken ve uygulama kapaliyken (#515).
    useEffect(() => {
        const unsubscribe = getMessaging().onNotificationOpenedApp(remoteMessage => bildirimAc(remoteMessage?.data));

        getMessaging().getInitialNotification().then(remoteMessage => bildirimAc(remoteMessage?.data)).catch(() => undefined);

        return unsubscribe;
    }, []);

    return (
        <GestureHandlerRootView style={{ backgroundColor: theme.colors.bg, flex: 1 }}>
            <SafeAreaProvider>
                <StatusBar
                    barStyle="light-content"
                    translucent={false}
                    backgroundColor={'transparent'}
                />

                <NavigationContainer ref={navigationRef} onReady={bekleyeniAc}>
                    <RootNavigator />
                </NavigationContainer>

                <LoadingOverlay />

                {/* #545: acilista guncelleme kontrolu; gezinmenin ustunde, giris ekraninda da gorunur. */}
                <GuncellemePenceresi />
            </SafeAreaProvider>
        </GestureHandlerRootView>
    );
}