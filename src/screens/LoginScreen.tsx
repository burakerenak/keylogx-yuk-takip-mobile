import React, { useEffect, useState } from 'react';
import { Image, Linking, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Check } from 'lucide-react-native';
import { useAuthStore } from '../store/authStore';
import { login } from '../api/user';
import AuthLayout from '../layouts/AuthLayout';
import { theme } from '../theme/theme';
import { hatirlananlariSil, kimlikGetir, kimlikKaydet, otomatikGirisiAc, saveUser } from '../services/userService';
import { bildirimAdresiniKaydet } from '../services/oturum';
import { Dugme, SifreGirdisi } from '../ui';
import { SURUM_METNI } from '../surum';

const c = theme.colors;

/**
 * Giris (4.3, 09.10.2026): Keylogx logosu (dokununca ebbedev.com), Beni hatirla, altta surum bilgisi.
 * Beni hatirla isaretliyse oturum ile kullanici adi + sifre telefonun guvenli deposuna (Keychain / Keystore) yazilir;
 * uygulama yeniden acilinca bu bilgiyle otomatik giris yapilir (03.12.2026, App.tsx). Isaretsiz giriste kayitli
 * bilgi silinir; oturum yalniz uygulama acikken surer.
 */
export default function LoginScreen() {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [beniHatirla, setBeniHatirla] = useState(true);
    const [bekliyor, setBekliyor] = useState(false);

    const signIn = useAuthStore((s) => s.signIn);

    // Kayitli bilgi varsa alanlar dolu gelir (ornegin otomatik giris baglanti yuzunden yapilamadiysa).
    useEffect(() => {
        kimlikGetir().then((k) => {
            if (!k)
                return;

            setUsername(k.kullaniciAdi);
            setPassword(k.sifre);
            setBeniHatirla(true);
        }).catch(() => undefined);
    }, []);

    const onLogin = async () => {
        if (!username.trim() || !password) {
            return;
        }

        try {
            setBekliyor(true);

            var loginResponse = await login({ username: username.trim(), password, application: 'MOBILE' });

            // Guvenli depo yazilamasa da giris surer.
            if (beniHatirla)
                await Promise.allSettled([saveUser(loginResponse), kimlikKaydet({ kullaniciAdi: username.trim(), sifre: password }), otomatikGirisiAc()]);
            else
                await hatirlananlariSil();

            signIn(loginResponse);

            // Bildirim adresi bu kullaniciya kaydedilir (#541: sunucu ayni adresi onceki kullanicidan siler); sessiz.
            await bildirimAdresiniKaydet();
        } catch {
            // Hata mesajini baglanti katmani gosterir.
        } finally {
            setBekliyor(false);
        }
    };

    return (
        <AuthLayout>
            <View style={s.ust}>
                <TouchableOpacity
                    accessibilityLabel="Keylogx — ebbedev.com"
                    activeOpacity={0.85}
                    onPress={() => Linking.openURL('https://www.ebbedev.com').catch(() => undefined)}
                    style={s.logoKutu}
                >
                    <Image source={require('../assets/keylogx-logo.png')} style={s.logo} resizeMode="contain" />
                </TouchableOpacity>

                <Text style={s.baslik}>Kullanıcı Girişi</Text>
                <Text style={s.alt}>Kullanıcı adınız ya da telefon numaranız ve şifrenizle giriş yapın.</Text>
            </View>

            <View style={s.form}>
                <Text style={s.etiket}>Kullanıcı adı / Telefon</Text>
                <TextInput
                    value={username}
                    onChangeText={setUsername}
                    autoCapitalize="none"
                    autoCorrect={false}
                    placeholder="Kullanıcı adı ya da telefon no giriniz"
                    placeholderTextColor="#6F7C92"
                    style={s.kutu}
                />

                <Text style={[s.etiket, { marginTop: 14 }]}>Şifre</Text>
                <SifreGirdisi
                    value={password}
                    onChangeText={setPassword}
                    placeholder="Şifreniz"
                    placeholderTextColor="#6F7C92"
                    style={s.kutu}
                    onSubmitEditing={onLogin}
                />

                <TouchableOpacity style={s.hatirla} onPress={() => setBeniHatirla(!beniHatirla)} activeOpacity={0.8} accessibilityRole="checkbox" accessibilityState={{ checked: beniHatirla }}>
                    <View style={[s.isaret, beniHatirla ? s.isaretAcik : null]}>
                        {beniHatirla ? <Check size={15} color={c.white} strokeWidth={3.5} /> : null}
                    </View>
                    <Text style={s.hatirlaYazi}>Beni hatırla</Text>
                </TouchableOpacity>

                <Dugme metin="Giriş Yap" onPress={onLogin} yukleniyor={bekliyor} pasif={!username.trim() || !password} style={{ marginTop: 8 }} />
            </View>

            <View style={{ flex: 1 }} />

            <View style={s.alt2}>
                <Text style={s.altYazi}>Keylogx Yük Takip</Text>
                <Text style={s.altYazi}>{SURUM_METNI}</Text>
            </View>
        </AuthLayout>
    );
}

const s = StyleSheet.create({
    ust: { alignItems: 'center', marginTop: 40, gap: 6 },
    logoKutu: { width: 132, height: 132, borderRadius: 32, backgroundColor: c.white, alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
    logo: { width: 112, height: 112 },
    baslik: { fontSize: 26, fontWeight: '700', color: c.white },
    alt: { fontSize: 15, color: c.navyMuted },
    form: { marginTop: 36 },
    etiket: { fontSize: 13, fontWeight: '600', color: '#C9D2E0', marginBottom: 6 },
    kutu: { height: 52, borderRadius: 12, borderWidth: 1, borderColor: c.navyBorder, backgroundColor: c.navyInput, color: c.white, paddingHorizontal: 16, fontSize: 16 },
    hatirla: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 14 },
    isaret: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: '#5B6A82', alignItems: 'center', justifyContent: 'center' },
    isaretAcik: { backgroundColor: c.blue, borderColor: c.blue },
    hatirlaYazi: { fontSize: 15, color: '#E6EBF3' },
    alt2: { alignItems: 'center', gap: 2, paddingTop: 20 },
    altYazi: { fontSize: 13, color: '#8A96AA' },
});
