import React from 'react';
import { Alert, Image, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { ImagePickerResponse, launchCamera, launchImageLibrary } from 'react-native-image-picker';
import { PERMISSIONS, RESULTS, check, openSettings, request } from 'react-native-permissions';
import { theme } from '../theme/theme';
import { TaslakFotografi } from '../utils/bakimTaslak';
import { fotografEklenebilir } from '../utils/bakim';

/**
 * Bakim Onarim Faz 5A (13.12.2026): ariza bildirimi (en cok 5) ve kontrol listesi maddesi (en cok 3) fotograflari.
 * Gorunum KanitFotograflari kutularindan (kesikli cerceve, "+", sag ustte ×); kaynak secimi ve izin Sohbet ekranindan.
 * Fotograf burada yuklenmez: telefondaki dosya adresiyle taslakta durur, gonderimde yuklenir (baglanti yoksa taslak bekler).
 * Sinira ulasinca ekleme kutusu pasif gorunur.
 */

/** Sohbet ekraniyla ayni kucultme: uzun kenar 1600 px, JPEG 0,8; sunucu siniri 10 MB. */
const EN_BUYUK_KENAR = 1600;
const KALITE = 0.8;
const EN_BUYUK_DOSYA = 10 * 1024 * 1024;

const c = theme.colors;

const fotografAdi = () => `ariza-${Date.now()}.jpg`;

const izinVar = async (kamera: boolean) => {
    // Android galeri: sistem fotograf secicisi izin istemez; kamera ve iOS izinli.
    if (!kamera && Platform.OS === 'android') return true;

    const izin = kamera
        ? (Platform.OS === 'ios' ? PERMISSIONS.IOS.CAMERA : PERMISSIONS.ANDROID.CAMERA)
        : PERMISSIONS.IOS.PHOTO_LIBRARY;

    let durum = await check(izin);
    if (durum === RESULTS.DENIED) durum = await request(izin);
    if (durum === RESULTS.GRANTED || durum === RESULTS.LIMITED) return true;

    Alert.alert(kamera ? 'Kamera izni gerekli' : 'Fotoğraf izni gerekli',
        kamera ? 'Fotoğraf çekmek için Ayarlar\'dan kamera iznini açın.' : 'Fotoğraf seçmek için Ayarlar\'dan fotoğraflara erişimi açın.',
        [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Ayarlar', onPress: () => openSettings().catch(() => undefined) }]);

    return false;
};

interface Props {
    fotograflar: TaslakFotografi[]
    onDegis: (fotograflar: TaslakFotografi[]) => void
    sinir: number
    /** Kontrol listesinde fotograf zorunlu madde: bos kutu kirmizi cerceveli. */
    zorunlu?: boolean
    /** Kucuk kutular (kontrol listesi maddesi). */
    kucuk?: boolean
    pasif?: boolean
}

const BakimFotograflari = ({ fotograflar, onDegis, sinir, zorunlu, kucuk, pasif }: Props) => {
    const eklenebilir = !pasif && fotografEklenebilir(fotograflar.length, sinir);

    const fotografAl = async (kamera: boolean) => {
        if (!(await izinVar(kamera))) return;

        const secenek = { mediaType: 'photo' as const, maxWidth: EN_BUYUK_KENAR, maxHeight: EN_BUYUK_KENAR, quality: KALITE as any, includeBase64: false, saveToPhotos: false };
        const sonuc: ImagePickerResponse = kamera ? await launchCamera(secenek) : await launchImageLibrary({ ...secenek, selectionLimit: 1 });

        if (sonuc.didCancel) return;

        if (sonuc.errorCode) {
            Alert.alert('Fotoğraf alınamadı', sonuc.errorMessage || 'Kamera ya da galeri açılamadı.');
            return;
        }

        const a = sonuc.assets?.[0];

        if (!a?.uri) return;

        if (a.fileSize && a.fileSize > EN_BUYUK_DOSYA) {
            Alert.alert('Fotoğraf çok büyük', 'Fotoğraf en fazla 10 MB olabilir.');
            return;
        }

        // Sinir, secim penceresi acikken degismis olabilir (cift dokunma).
        if (!fotografEklenebilir(fotograflar.length, sinir)) return;

        const tur = a.type && a.type.startsWith('image/') ? a.type : 'image/jpeg';
        const ad = a.fileName && /\.(jpe?g|png|webp|gif)$/i.test(a.fileName) ? a.fileName : fotografAdi();

        onDegis([...fotograflar, { uri: a.uri, ad, tur }]);
    };

    const kaynakSec = () => {
        Alert.alert('Fotoğraf ekle', 'Fotoğrafı nereden almak istiyorsunuz?', [
            { text: 'Kamera ile çek', onPress: () => fotografAl(true) },
            { text: 'Galeriden seç', onPress: () => fotografAl(false) },
            { text: 'Vazgeç', style: 'cancel' },
        ]);
    };

    const sil = (_f: TaslakFotografi) => {
        Alert.alert('Fotoğrafı sil', 'Bu fotoğraf çıkarılacak. Emin misiniz?', [
            { text: 'Vazgeç', style: 'cancel' },
            { text: 'Sil', style: 'destructive', onPress: () => onDegis(fotograflar.filter(x => x.uri !== _f.uri)) },
        ]);
    };

    const boyut = kucuk ? s.kutuKucuk : s.kutuBuyuk;

    return (
        <View style={s.izgara}>
            {
                fotograflar.map(f => (
                    <View key={f.uri} style={[s.kutu, boyut, s.kutuDolu]}>
                        <Image source={{ uri: f.uri }} style={s.resim} />
                        {
                            !pasif && (
                                <TouchableOpacity style={s.sil} onPress={() => sil(f)} hitSlop={6} accessibilityLabel="Fotoğrafı sil">
                                    <Text style={s.silYazi}>×</Text>
                                </TouchableOpacity>
                            )
                        }
                    </View>
                ))
            }
            {
                // 5 (maddede 3) fotografta ekleme kutusu pasif: 6. fotograf eklenemez.
                fotograflar.length < sinir || !pasif
                    ? (
                        <TouchableOpacity
                            style={[s.kutu, boyut, zorunlu && !fotograflar.length ? s.kutuZorunlu : null, !eklenebilir ? s.kutuPasif : null]}
                            activeOpacity={0.8}
                            disabled={!eklenebilir}
                            onPress={kaynakSec}
                            accessibilityRole="button"
                            accessibilityState={{ disabled: !eklenebilir }}
                            accessibilityLabel={eklenebilir ? 'Fotoğraf ekle' : `En çok ${sinir} fotoğraf eklenebilir`}
                        >
                            <Text style={[s.arti, !eklenebilir ? { color: '#C9D0DB' } : null]}>+</Text>
                            <Text style={[s.kutuAd, !eklenebilir ? { color: c.placeholder } : null]}>
                                {fotograflar.length}/{sinir}
                            </Text>
                        </TouchableOpacity>
                    )
                    : null
            }
        </View>
    );
};

const s = StyleSheet.create({
    izgara: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    kutu: {
        borderRadius: 12, borderWidth: 2, borderStyle: 'dashed', borderColor: c.border, backgroundColor: '#fcfcfd',
        alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
    },
    kutuBuyuk: { width: 96, height: 96 },
    kutuKucuk: { width: 72, height: 72 },
    kutuZorunlu: { borderColor: '#f9c5d3' },
    kutuDolu: { borderStyle: 'solid', borderColor: c.green, backgroundColor: c.white },
    kutuPasif: { backgroundColor: c.bg },
    arti: { fontSize: 28, color: c.placeholder, lineHeight: 32 },
    kutuAd: { fontSize: 12, fontWeight: '600', color: c.ink, marginTop: 2 },
    resim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
    sil: {
        position: 'absolute', top: 4, right: 4, width: 24, height: 24, borderRadius: 12,
        backgroundColor: 'rgba(24,28,50,0.75)', alignItems: 'center', justifyContent: 'center', zIndex: 2,
    },
    silYazi: { color: c.white, fontSize: 16, lineHeight: 18 },
});

export default BakimFotograflari;
