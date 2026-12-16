import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, Linking, Modal, RefreshControl, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackNavigationProp, NativeStackScreenProps } from '@react-navigation/native-stack';
import { useNavigation } from '@react-navigation/native';
import { X } from 'lucide-react-native';
import { theme } from '../theme/theme';
import { AppStackParamList } from '../navigation/types';
import { bakimFotografBaglantisi, getBildirimDetay } from '../api/surucuBakim';
import { SurucuArizaBildirimDetay } from '../types/bakim.types';
import { Ayrac, BilgiSatiri, EkranBaslik, Etiket, Kart, Yazi } from '../ui';
import { API_URL } from '../config';
import { arizaDurumAdi, arizaDurumTonu, kategoriAdi } from '../utils/bakim';

const c = theme.colors;

type Props = NativeStackScreenProps<AppStackParamList, 'ArizaBildirimDetay'>;

/** Sunucunun goreli akis adresi API adresiyle tamamlanir. */
const tamAdres = (adres: string) => (/^https?:\/\//i.test(adres) ? adres : API_URL.replace(/\/$/, '') + (adres.startsWith('/') ? adres : '/' + adres));

/** Korumali dosya: 5 dakikalik akis adresi alinip gosterilir; alinamazsa kutu gri kalir. */
const Fotograf = ({ id, onAc }: { id: string, onAc: (adres: string) => void }) => {
    const [adres, setAdres] = useState<string | undefined>(undefined);

    useEffect(() => {
        let iptal = false;

        bakimFotografBaglantisi(id).then(a => { if (!iptal) setAdres(tamAdres(a)); }).catch(() => undefined);

        return () => { iptal = true; };
    }, [id]);

    return (
        <TouchableOpacity style={s.foto} disabled={!adres} onPress={() => adres && onAc(adres)} accessibilityRole="imagebutton" accessibilityLabel="Fotoğrafı büyüt">
            {adres ? <Image source={{ uri: adres }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : <ActivityIndicator color={c.muted} />}
        </TouchableOpacity>
    );
};

/**
 * Ariza bildirimi ayrintisi (Bakim Onarim Faz 5A, 13.12.2026): durum, arac, kategori, aciklama, fotograflar ve durum gecmisi.
 * Surucu web is emrini gormez (is emri numarasi donmez). Bildirime dokununca Bildirimlerim uzerinden buraya gelinir.
 */
export default function ArizaBildirimDetayScreen({ route }: Props) {
    const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
    const id = route.params.arizaBildirimiId;

    const [veri, setVeri] = useState<SurucuArizaBildirimDetay | undefined>(undefined);
    const [yukleniyor, setYukleniyor] = useState(true);
    const [yenileniyor, setYenileniyor] = useState(false);
    const [buyukResim, setBuyukResim] = useState<string | undefined>(undefined);

    const yukle = useCallback(async () => {
        try {
            setVeri(await getBildirimDetay(id));
        } catch {
            // Hata mesajini baglanti katmani gosterir ("Kayıt bulunamadı." dahil).
        }
    }, [id]);

    useEffect(() => {
        (async () => {
            setYukleniyor(true);
            await yukle();
            setYukleniyor(false);
        })();
    }, [yukle]);

    const yenile = async () => {
        setYenileniyor(true);
        await yukle();
        setYenileniyor(false);
    };

    const konumVar = veri?.lat !== null && veri?.lat !== undefined && veri?.lon !== null && veri?.lon !== undefined;

    return (
        <View style={s.sayfa}>
            <SafeAreaView edges={['top']} style={{ backgroundColor: c.white }} />
            <EkranBaslik baslik="Arıza Bildirimi" altBaslik={veri?.no} onGeri={() => navigation.goBack()} />

            <ScrollView contentContainerStyle={s.govde} refreshControl={<RefreshControl refreshing={yenileniyor} onRefresh={yenile} />}>
                {yukleniyor ? <ActivityIndicator color={c.teal} size="large" style={{ marginTop: 32 }} /> : null}

                {
                    veri
                        ? <>
                            <Kart style={{ gap: 8 }}>
                                <View style={s.ust}>
                                    <Yazi tur="baslik" style={{ flexShrink: 1 }}>{veri.plaka}</Yazi>
                                    <Etiket metin={arizaDurumAdi(veri.durum, veri.durumAdi)} ton={arizaDurumTonu(veri.durum)} />
                                </View>
                                <Yazi tur="kucuk">{[veri.no, veri.bildirimZamaniStr].filter(Boolean).join(' · ')}</Yazi>
                                {!veri.aracYuruyebilir ? <Etiket metin="Araç yürüyemez" ton="kirmizi" /> : null}
                            </Kart>

                            <Kart style={{ paddingVertical: 4 }}>
                                <BilgiSatiri etiket="Arıza kategorisi" deger={veri.arizaKategorisiAdi || kategoriAdi(veri.arizaKategorisi)} />
                                <BilgiSatiri etiket="Araç yürüyebilir mi" deger={veri.aracYuruyebilir ? 'Evet' : 'Hayır'} />
                                <BilgiSatiri etiket="Konum" deger={konumVar ? 'Var' : 'Konum yok'} son={!veri.iptalGerekcesi} />
                                {veri.iptalGerekcesi ? <BilgiSatiri etiket="İptal gerekçesi" deger={veri.iptalGerekcesi} son /> : null}
                            </Kart>

                            {
                                konumVar
                                    ? (
                                        <TouchableOpacity onPress={() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${veri.lat},${veri.lon}`).catch(() => undefined)}>
                                            <Yazi tur="kucuk" style={{ color: c.blue, textAlign: 'right' }}>Bildirim konumunu haritada aç</Yazi>
                                        </TouchableOpacity>
                                    )
                                    : null
                            }

                            {
                                veri.aciklama
                                    ? (
                                        <Kart style={{ gap: 6 }}>
                                            <Yazi tur="kucukKalin">Açıklama</Yazi>
                                            <Yazi tur="govde">{veri.aciklama}</Yazi>
                                        </Kart>
                                    )
                                    : null
                            }

                            {
                                veri.fotograflar?.length
                                    ? (
                                        <Kart style={{ gap: 10 }}>
                                            <Yazi tur="kucukKalin">Fotoğraflar</Yazi>
                                            <View style={s.izgara}>
                                                {veri.fotograflar.map(f => <Fotograf key={f.id} id={f.id} onAc={setBuyukResim} />)}
                                            </View>
                                        </Kart>
                                    )
                                    : null
                            }

                            {
                                veri.gecmis?.length
                                    ? (
                                        <Kart style={{ gap: 10 }}>
                                            <Yazi tur="kucukKalin">Durum geçmişi</Yazi>
                                            {
                                                veri.gecmis.map((g, i) => (
                                                    <View key={`${g.zaman}-${i}`} style={{ gap: 4 }}>
                                                        {i > 0 ? <Ayrac style={{ marginBottom: 6 }} /> : null}
                                                        <View style={s.ust}>
                                                            <Etiket metin={arizaDurumAdi(g.durum, g.durumAdi)} ton={arizaDurumTonu(g.durum)} />
                                                            <Yazi tur="kucuk">{g.zamanStr}</Yazi>
                                                        </View>
                                                        {g.not ? <Yazi tur="govde">{g.not}</Yazi> : null}
                                                    </View>
                                                ))
                                            }
                                        </Kart>
                                    )
                                    : null
                            }
                        </>
                        : null
                }
            </ScrollView>

            {/* Fotografi buyut (Sohbet ekraniyla ayni) */}
            <Modal visible={!!buyukResim} transparent animationType="fade" onRequestClose={() => setBuyukResim(undefined)}>
                <View style={s.buyukPerde}>
                    {!!buyukResim && <Image source={{ uri: buyukResim }} style={{ width: '100%', height: '100%' }} resizeMode="contain" />}
                    <TouchableOpacity style={s.kapat} onPress={() => setBuyukResim(undefined)} accessibilityLabel="Kapat" hitSlop={8}>
                        <X size={28} color={c.white} />
                    </TouchableOpacity>
                </View>
            </Modal>

            <SafeAreaView edges={['bottom']} style={{ backgroundColor: c.bg }} />
        </View>
    );
}

const s = StyleSheet.create({
    sayfa: { flex: 1, backgroundColor: c.bg },
    govde: { padding: 16, gap: 12, paddingBottom: 24, flexGrow: 1 },
    ust: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
    izgara: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    foto: { width: 96, height: 96, borderRadius: 12, borderWidth: 1, borderColor: c.border, backgroundColor: c.bg, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
    buyukPerde: { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', alignItems: 'center', justifyContent: 'center' },
    kapat: { position: 'absolute', top: 48, right: 20, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
