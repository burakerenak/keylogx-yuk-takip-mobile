import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Linking, Platform, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackNavigationProp, NativeStackScreenProps } from '@react-navigation/native-stack';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import { Camera } from 'react-native-vision-camera';
import { Barcode, TargetBarcodeFormat, useBarcodeScannerOutput } from 'react-native-vision-camera-barcode-scanner';
import { PERMISSIONS, RESULTS, check, request } from 'react-native-permissions';
import { CameraOff } from 'lucide-react-native';
import { AppStackParamList } from '../navigation/types';
import { theme } from '../theme/theme';
import { Dugme, EkranBaslik, Yazi } from '../ui';
import { aracBul } from '../api/surucuBakim';
import { aracQrBul, aracQrIpucu } from '../utils/bakim';
import { hataSinifi } from '../utils/bakimTaslak';

const c = theme.colors;

/** Sabit dizi: useBarcodeScannerOutput bu diziye gore cikisi yeniden olusturur. */
const FORMATLAR: TargetBarcodeFormat[] = ['qr-code'];

const KAMERA_IZNI = Platform.OS === 'ios' ? PERMISSIONS.IOS.CAMERA : PERMISSIONS.ANDROID.CAMERA;

type KameraIzni = 'bekliyor' | 'var' | 'reddedildi' | 'engellendi';

type Props = NativeStackScreenProps<AppStackParamList, 'AracQr'>;

/**
 * Bakim Onarim Faz 5A (13.12.2026): arac QR'i okutma (Arıza Bildir "QR Okut" ve Araç Kontrolü girisi).
 * Kamera, izin ve cerceve QR Okut (MesaiQrScreen) ekraniyla ayni; yalniz "KXQR:A:" (arac) QR'i kabul edilir.
 *
 * - Okunan QR SurucuBakim/AracBul ile cozulur: firma ayrimi sunucuda ("Bu araç sizin firmanıza ait değil.").
 *   Hata uyari olarak gosterilir; Araç Kontrolü acilmaz, Arıza Bildir'in araci degismez. Tarama "Tekrar Okut" ile surer.
 * - Arıza Bildir'de baglanti yoksa QR metni oldugu gibi alinir (arac bildirim gonderilirken sunucuda dogrulanir);
 *   Araç Kontrolü sablon icin baglanti ister.
 */
export default function AracQrScreen({ route }: Props) {
    const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
    const amac = route.params.amac;
    const odakta = useIsFocused();

    const [izin, setIzin] = useState<KameraIzni>('bekliyor');
    const [uygulamaAcik, setUygulamaAcik] = useState(AppState.currentState === 'active');
    const [asama, setAsama] = useState<'tarama' | 'gonderiliyor' | 'hata'>('tarama');
    const [ipucu, setIpucu] = useState<string | undefined>(undefined);
    const [kameraHatasi, setKameraHatasi] = useState<string | undefined>(undefined);

    /** Ayni anda tek okuma: kamera her karede bildirim gonderir. */
    const islemde = useRef(false);
    const ipucuZamani = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

    // ------------------------------------------------------------ Kamera izni (MesaiQrScreen ile ayni)

    const izinKontrol = useCallback(async (_iste: boolean) => {
        try {
            let durum = await check(KAMERA_IZNI);

            if (durum === RESULTS.DENIED && _iste)
                durum = await request(KAMERA_IZNI);

            if (durum === RESULTS.GRANTED || durum === RESULTS.LIMITED) setIzin('var');
            else if (durum === RESULTS.DENIED) setIzin('reddedildi');
            else setIzin('engellendi');
        } catch {
            setIzin('engellendi');
        }
    }, []);

    useEffect(() => { izinKontrol(true); }, [izinKontrol]);

    useEffect(() => {
        const abonelik = AppState.addEventListener('change', durum => {
            setUygulamaAcik(durum === 'active');

            if (durum === 'active')
                izinKontrol(false);
        });

        return () => abonelik.remove();
    }, [izinKontrol]);

    useEffect(() => () => { if (ipucuZamani.current) clearTimeout(ipucuZamani.current); }, []);

    const ipucuGoster = (_metin: string) => {
        setIpucu(_metin);

        if (ipucuZamani.current) clearTimeout(ipucuZamani.current);
        ipucuZamani.current = setTimeout(() => setIpucu(undefined), 2500);
    };

    // ------------------------------------------------------------ Okuma

    const qrIsle = async (_qrMetni: string) => {
        setAsama('gonderiliyor');

        try {
            const arac = await aracBul({ qrMetni: _qrMetni });

            if (amac === 'kontrol')
                navigation.popTo('AracKontrolu', { qrMetni: _qrMetni, vehicleId: arac.vehicleId, okumaZamani: Date.now() });
            else
                navigation.popTo('ArizaBildir', { arac, qrMetni: _qrMetni, okumaZamani: Date.now() }, { merge: true });
        } catch (hata) {
            const sinif = hataSinifi(hata);

            if (sinif.tur === 'baglanti' && amac === 'ariza') {
                // Cevrimdisi: QR metniyle bildirilir, arac gonderimde sunucuda dogrulanir (baska firmanin araciysa reddedilir).
                navigation.popTo('ArizaBildir', { arac: null, qrMetni: _qrMetni, okumaZamani: Date.now() }, { merge: true });
                return;
            }

            Alert.alert(
                sinif.tur === 'kural' ? 'Araç seçilemedi' : 'Bağlantı yok',
                sinif.tur === 'kural' ? sinif.mesaj : 'Kontrol listesi için internet bağlantısı gerekli. Bağlantıyı kontrol edip tekrar okutun.',
            );
            setAsama('hata');
        }
    };

    const scannerOutput = useBarcodeScannerOutput({
        barcodeFormats: FORMATLAR,
        onBarcodeScanned: (_kodlar: Barcode[]) => {
            if (islemde.current)
                return;

            const degerler = _kodlar.map(x => x.rawValue);
            const gecerli = aracQrBul(degerler);

            if (!gecerli) {
                const metin = aracQrIpucu(degerler);
                if (metin) ipucuGoster(metin);
                return;
            }

            islemde.current = true;
            qrIsle(gecerli);
        },
        onError: () => {
            // Tek karelik tarama hatasi: tarama surer, kullaniciya gosterilmez.
        },
    });

    const tekrarOkut = () => {
        setAsama('tarama');
        islemde.current = false;
    };

    const kameraAcik = odakta && uygulamaAcik && izin === 'var' && asama === 'tarama';

    const govde = () => {
        if (izin === 'bekliyor')
            return <View style={st.orta}><ActivityIndicator color={c.blue} size="large" /></View>;

        if (izin !== 'var')
            return (
                <View style={st.orta}>
                    <View style={st.izinIkon}><CameraOff size={34} color={c.muted} /></View>
                    <Yazi tur="altBaslik" style={{ textAlign: 'center' }}>Kamera izni gerekli</Yazi>
                    <Yazi tur="govde" style={{ color: c.muted, textAlign: 'center' }}>
                        Araç QR kodunu okutmak için kameraya izin verin.
                        {izin === 'engellendi' ? ' İzin daha önce kapatılmış; Ayarlar > İzinler > Kamera\'dan açabilirsiniz.' : ''}
                    </Yazi>
                    {
                        izin === 'reddedildi'
                            ? <Dugme metin="İzin Ver" onPress={() => izinKontrol(true)} style={st.genis} />
                            : <Dugme metin="Ayarları Aç" onPress={() => Linking.openSettings().catch(() => undefined)} style={st.genis} />
                    }
                </View>
            );

        return (
            <View style={{ flex: 1 }}>
                <View style={st.kameraKutu}>
                    <Camera
                        style={StyleSheet.absoluteFill}
                        device="back"
                        isActive={kameraAcik}
                        outputs={[scannerOutput]}
                        onError={(e: Error) => setKameraHatasi(e?.message ?? 'Kamera açılamadı.')}
                    />

                    <View pointerEvents="none" style={st.cerceveKap}>
                        <View style={st.cerceve}>
                            <View style={[st.kose, st.koseSolUst]} />
                            <View style={[st.kose, st.koseSagUst]} />
                            <View style={[st.kose, st.koseSolAlt]} />
                            <View style={[st.kose, st.koseSagAlt]} />
                        </View>
                        {ipucu ? <View style={st.ipucu}><Text style={st.ipucuYazi}>{ipucu}</Text></View> : null}
                    </View>

                    {
                        asama === 'gonderiliyor'
                            ? (
                                <View style={st.perde}>
                                    <ActivityIndicator color={c.white} size="large" />
                                    <Text style={st.perdeYazi}>Araç aranıyor…</Text>
                                </View>
                            )
                            : null
                    }
                </View>

                <View style={st.altPanel}>
                    {
                        kameraHatasi
                            ? <Yazi tur="govde" style={{ color: c.red, textAlign: 'center' }}>Kamera açılamadı: {kameraHatasi}</Yazi>
                            : <Yazi tur="govde" style={{ textAlign: 'center', color: c.inkSoft }}>Araçtaki QR kodunu çerçevenin içine getirin.</Yazi>
                    }
                    {asama === 'hata' ? <Dugme metin="Tekrar Okut" onPress={tekrarOkut} style={{ marginTop: 4 }} /> : null}
                </View>
            </View>
        );
    };

    return (
        <View style={st.sayfa}>
            <SafeAreaView edges={['top']} style={{ backgroundColor: c.white }} />
            <EkranBaslik
                baslik="Araç QR Okut"
                altBaslik={amac === 'kontrol' ? 'Araç Kontrolü' : 'Arıza Bildir'}
                onGeri={() => navigation.goBack()}
            />

            {govde()}

            <SafeAreaView edges={['bottom']} style={{ backgroundColor: c.white }} />
        </View>
    );
}

const KOSE = 34;
const KALINLIK = 5;

const st = StyleSheet.create({
    sayfa: { flex: 1, backgroundColor: c.bg },
    orta: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 12 },
    izinIkon: { width: 72, height: 72, borderRadius: 36, backgroundColor: '#EEF0F4', alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
    genis: { alignSelf: 'stretch', marginTop: 8 },
    kameraKutu: { flex: 1, backgroundColor: c.black, overflow: 'hidden' },
    cerceveKap: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
    cerceve: { width: 250, height: 250 },
    kose: { position: 'absolute', width: KOSE, height: KOSE, borderColor: c.white },
    koseSolUst: { top: 0, left: 0, borderTopWidth: KALINLIK, borderLeftWidth: KALINLIK, borderTopLeftRadius: 14 },
    koseSagUst: { top: 0, right: 0, borderTopWidth: KALINLIK, borderRightWidth: KALINLIK, borderTopRightRadius: 14 },
    koseSolAlt: { bottom: 0, left: 0, borderBottomWidth: KALINLIK, borderLeftWidth: KALINLIK, borderBottomLeftRadius: 14 },
    koseSagAlt: { bottom: 0, right: 0, borderBottomWidth: KALINLIK, borderRightWidth: KALINLIK, borderBottomRightRadius: 14 },
    ipucu: { marginTop: 18, backgroundColor: 'rgba(16,24,38,0.75)', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
    ipucuYazi: { color: c.white, fontSize: 14, fontWeight: '600' },
    perde: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(16,24,38,0.6)', alignItems: 'center', justifyContent: 'center', gap: 12 },
    perdeYazi: { color: c.white, fontSize: 16, fontWeight: '600' },
    altPanel: { backgroundColor: c.white, padding: 18, gap: 8, borderTopWidth: 1, borderTopColor: c.border },
});
