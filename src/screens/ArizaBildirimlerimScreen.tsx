import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackNavigationProp, NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { ChevronRight } from 'lucide-react-native';
import { theme } from '../theme/theme';
import { AppStackParamList } from '../navigation/types';
import { getBildirimlerim } from '../api/surucuBakim';
import { SurucuArizaBildirimItem } from '../types/bakim.types';
import { Dugme, EkranBaslik, Etiket, Kart, Yazi } from '../ui';
import { useAuthStore } from '../store/authStore';
import { bekleyenleriGonder, taslakSil, taslagiYenidenDene, taslaklariYukle, useBakimTaslakStore } from '../services/bakimTaslakDeposu';
import { arizaDurumAdi, arizaDurumTonu, kategoriAdi, zamanMetni } from '../utils/bakim';
import { Taslak, hataSinifi, kullanicininTaslaklari, taslakFotograflari } from '../utils/bakimTaslak';

const c = theme.colors;

const SAYFA = 50;

type Props = NativeStackScreenProps<AppStackParamList, 'ArizaBildirimlerim'>;

/**
 * Bildirimlerim (Bakim Onarim Faz 5A, BO-MB-5.1, 13.12.2026): surucunun ariza bildirimleri (tarih, arac, durum:
 * Alındı / İş emrine bağlandı / Tamamlandı) ve telefonda bekleyen taslaklar ("Gönderilmeyi bekliyor"). Gorunum Mesai
 * Gecmisim listesinden. Kayda dokununca ayrinti acilir; bildirimden arizaBildirimiId ile gelince ayrinti dogrudan acilir.
 */
export default function ArizaBildirimlerimScreen({ route }: Props) {
    const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
    const kullaniciId = useAuthStore((s) => s.user?.id);
    const tumTaslaklar = useBakimTaslakStore((s) => s.taslaklar);
    const taslaklar = kullanicininTaslaklari(tumTaslaklar, kullaniciId);

    const [liste, setListe] = useState<SurucuArizaBildirimItem[]>([]);
    const [toplam, setToplam] = useState(0);
    const [yukleniyor, setYukleniyor] = useState(true);
    const [yenileniyor, setYenileniyor] = useState(false);
    const [yuklendi, setYuklendi] = useState(false);
    const [islemde, setIslemde] = useState<string | undefined>(undefined);
    const [cevrimdisi, setCevrimdisi] = useState(false);

    // Firebase bildiriminden: ilgili kaydin ayrintisi acilir (geri donunce bu liste).
    const acilacak = route.params?.arizaBildirimiId;

    useEffect(() => {
        if (!acilacak)
            return;

        navigation.setParams({ arizaBildirimiId: undefined });
        navigation.navigate('ArizaBildirimDetay', { arizaBildirimiId: acilacak });
    }, [acilacak, navigation]);

    const yukle = useCallback(async () => {
        try {
            const sonuc = await getBildirimlerim({ skip: 0, take: SAYFA }, true);
            setListe(sonuc.list ?? []);
            setToplam(sonuc.totalRecordCount ?? 0);
            setYuklendi(true);
            setCevrimdisi(false);
        } catch (hata) {
            // Baglanti yoksa (taslak yeni saklanmis olabilir) uyari penceresi yerine liste ustunde satir.
            const sinif = hataSinifi(hata);
            if (sinif.tur === 'kural') Alert.alert('Hata', sinif.mesaj);
            else setCevrimdisi(true);
        }
    }, []);

    /** Bekleyen taslaklar gonderilir; giden olduysa liste yenilenir (liste taslak gonderimini beklemez). */
    const taslaklariGonderVeYenile = useCallback(async () => {
        const once = useBakimTaslakStore.getState().taslaklar.length;
        await bekleyenleriGonder();
        if (useBakimTaslakStore.getState().taslaklar.length < once)
            await yukle();
    }, [yukle]);

    useFocusEffect(useCallback(() => {
        (async () => {
            await taslaklariYukle();
            await yukle();
            setYukleniyor(false);
            await taslaklariGonderVeYenile();
        })();
    }, [yukle, taslaklariGonderVeYenile]));

    const yenile = async () => {
        setYenileniyor(true);
        await yukle();
        setYenileniyor(false);
        await taslaklariGonderVeYenile();
    };

    const dahaFazla = async () => {
        try {
            const sonuc = await getBildirimlerim({ skip: liste.length, take: SAYFA });
            setListe(onceki => [...onceki, ...(sonuc.list ?? []).filter(x => !onceki.some(y => y.arizaBildirimiId === x.arizaBildirimiId))]);
            setToplam(sonuc.totalRecordCount ?? 0);
        } catch {
            // Hata mesajini baglanti katmani gosterir.
        }
    };

    const tekrarDene = async (t: Taslak) => {
        setIslemde(t.anahtar);

        try {
            // Kontrol listesinde ayni gun ikinci doldurma uyarisi: kullanici onaylarsa "yine de gönder".
            const yineDe = t.tur === 'kontrol' && !!t.hata;
            const sonuc = await taslagiYenidenDene(t.anahtar, yineDe);

            if (sonuc.durum === 'gonderildi') await yukle();
            else if (sonuc.durum === 'bekliyor') Alert.alert('Bağlantı yok', 'Bağlantı gelince kendiliğinden gönderilecek.');
            else Alert.alert('Gönderilemedi', sonuc.mesaj);
        } finally {
            setIslemde(undefined);
        }
    };

    const tekrarDeneSor = (t: Taslak) => {
        if (t.tur === 'kontrol' && t.hata) {
            Alert.alert('Araç kontrolü', t.hata, [
                { text: 'Vazgeç', style: 'cancel' },
                { text: 'Yine de gönder', onPress: () => tekrarDene(t) },
            ]);
            return;
        }

        tekrarDene(t);
    };

    const sil = (t: Taslak) => {
        Alert.alert('Taslak silinsin mi?', 'Bu kayıt telefondan silinecek ve gönderilmeyecek.', [
            { text: 'Vazgeç', style: 'cancel' },
            { text: 'Sil', style: 'destructive', onPress: () => { taslakSil(t.anahtar); } },
        ]);
    };

    const taslakKarti = (t: Taslak) => {
        const baslik = t.tur === 'ariza'
            ? [t.plaka || 'QR ile seçilen araç', kategoriAdi(t.istek.arizaKategorisi)].filter(Boolean).join(' · ')
            : [t.plaka, 'Araç kontrolü'].filter(Boolean).join(' · ');
        const fotoSayisi = taslakFotograflari(t).length;

        return (
            <Kart key={t.anahtar} style={{ gap: 8 }}>
                <View style={s.ust}>
                    <Yazi tur="govdeKalin" style={{ flex: 1 }}>{baslik}</Yazi>
                    <Etiket metin={t.hata ? 'Gönderilemedi' : 'Gönderilmeyi bekliyor'} ton={t.hata ? 'kirmizi' : 'amber'} />
                </View>
                <Yazi tur="kucuk">
                    {[zamanMetni(t.olusturma), fotoSayisi ? `${fotoSayisi} fotoğraf` : null, !t.hata && t.deneme >= 5 ? `${t.deneme} kez denendi` : null].filter(Boolean).join(' · ')}
                </Yazi>
                {t.hata ? <Yazi tur="kucuk" style={{ color: c.red }}>{t.hata}</Yazi> : null}
                <View style={s.dugmeler}>
                    <Dugme metin={t.tur === 'kontrol' && t.hata ? 'Yine de gönder' : 'Şimdi gönder'} kucuk tur="yumusak" style={{ flex: 1 }}
                        yukleniyor={islemde === t.anahtar} onPress={() => tekrarDeneSor(t)} />
                    {
                        t.tur === 'ariza'
                            ? <Dugme metin="Düzenle" kucuk tur="cizgili" style={{ flex: 1 }} pasif={islemde === t.anahtar}
                                onPress={() => navigation.navigate('ArizaBildir', { taslakAnahtari: t.anahtar })} />
                            : null
                    }
                    <Dugme metin="Sil" kucuk tur="tehlike" pasif={islemde === t.anahtar} onPress={() => sil(t)} />
                </View>
            </Kart>
        );
    };

    return (
        <View style={s.sayfa}>
            <SafeAreaView edges={['top']} style={{ backgroundColor: c.white }} />
            <EkranBaslik baslik="Bildirimlerim" altBaslik="Arıza bildirimleriniz" onGeri={() => navigation.goBack()} />

            <ScrollView contentContainerStyle={s.liste} refreshControl={<RefreshControl refreshing={yenileniyor} onRefresh={yenile} />}>
                {
                    taslaklar.length
                        ? <>
                            <Yazi tur="etiket">TELEFONDA BEKLEYENLER</Yazi>
                            {taslaklar.map(taslakKarti)}
                            <Yazi tur="etiket" style={{ marginTop: 6 }}>GÖNDERİLENLER</Yazi>
                        </>
                        : null
                }

                {yukleniyor ? <ActivityIndicator color={c.teal} size="large" style={{ marginTop: 32 }} /> : null}

                {
                    cevrimdisi
                        ? <Yazi tur="kucuk" style={{ textAlign: 'center' }}>Bağlantı yok; liste yenilenemedi. Aşağı çekerek tekrar deneyin.</Yazi>
                        : null
                }

                {
                    liste.map(x => (
                        <Kart key={x.arizaBildirimiId} onPress={() => navigation.navigate('ArizaBildirimDetay', { arizaBildirimiId: x.arizaBildirimiId })} style={s.kart}>
                            <View style={{ flex: 1, gap: 6 }}>
                                <View style={s.ust}>
                                    <Yazi tur="altBaslik" style={{ flexShrink: 1 }}>{x.plaka}</Yazi>
                                    <Etiket metin={arizaDurumAdi(x.durum, x.durumAdi)} ton={arizaDurumTonu(x.durum)} />
                                </View>
                                <Yazi tur="govdeKalin">{x.arizaKategorisiAdi || kategoriAdi(x.arizaKategorisi)}</Yazi>
                                <Yazi tur="kucuk">{[x.bildirimZamaniStr, x.no, x.fotografSayisi ? `${x.fotografSayisi} fotoğraf` : null].filter(Boolean).join(' · ')}</Yazi>
                                {!x.aracYuruyebilir ? <Etiket metin="Araç yürüyemez" ton="kirmizi" /> : null}
                            </View>
                            <ChevronRight size={22} color="#8A93A3" />
                        </Kart>
                    ))
                }

                {
                    liste.length < toplam
                        ? <Dugme metin="Daha fazla göster" tur="cizgili" kucuk onPress={dahaFazla} />
                        : null
                }

                {
                    !yukleniyor && yuklendi && liste.length === 0 && (
                        <Yazi tur="govde" style={{ color: c.muted, textAlign: 'center', marginTop: 24 }}>Henüz arıza bildiriminiz yok.</Yazi>
                    )
                }
            </ScrollView>

            <SafeAreaView edges={['bottom']} style={{ backgroundColor: c.bg }} />
        </View>
    );
}

const s = StyleSheet.create({
    sayfa: { flex: 1, backgroundColor: c.bg },
    liste: { padding: 16, gap: 12, paddingBottom: 24, flexGrow: 1 },
    kart: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    ust: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
    dugmeler: { flexDirection: 'row', gap: 8, marginTop: 4 },
});
