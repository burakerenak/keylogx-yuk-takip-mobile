import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackNavigationProp, NativeStackScreenProps } from '@react-navigation/native-stack';
import { useNavigation } from '@react-navigation/native';
import { CloudOff, MapPin, QrCode, Truck } from 'lucide-react-native';
import { theme } from '../theme/theme';
import { AppStackParamList } from '../navigation/types';
import { getBakimBaslangic } from '../api/surucuBakim';
import { SurucuArac, SurucuBakimBaslangic } from '../types/bakim.types';
import { Dugme, EkranBaslik, Kart, SecimKutusu, Yazi } from '../ui';
import BakimFotograflari from '../components/BakimFotograflari';
import { useAuthStore } from '../store/authStore';
import { taslakGonder, taslakSakla, taslakSil, taslaklariYukle, useBakimTaslakStore } from '../services/bakimTaslakDeposu';
import { ACIKLAMA_EN_UZUN, ARIZA_EN_COK_FOTOGRAF, ARIZA_KATEGORILERI, aracKaynakMetni, kategoriAdi, yerelZaman } from '../utils/bakim';
import { ArizaTaslagi, TaslakFotografi, hataSinifi, istemciAnahtariUret } from '../utils/bakimTaslak';
import { KonumSonucu, anlikKonum } from '../utils/konum';

const c = theme.colors;

type Props = NativeStackScreenProps<AppStackParamList, 'ArizaBildir'>;

/** Taslaktan / oneriden gelen arac (yalniz kimlik + plaka bilinir). */
const kayitliArac = (vehicleId: string, plaka: string | null | undefined): SurucuArac =>
    ({ vehicleId, plaka: plaka ?? '', aracTipiId: null, aracTipiAdi: null, kaynak: 'SECIM' });

/**
 * Arıza Bildir (Bakim Onarim Faz 5A, BO-MB-5.1, 13.12.2026). Gorunum Izin Iste formundan.
 *
 * - Arac: surucunun araci onerilir (SurucuBakim/Baslangic: acik mesai araci, yoksa sabit araci); "QR Okut" ile degisir.
 * - Kategori sabit listeden (sunucu listesi gelmezse cihazdaki ayni liste), aciklama, "Araç yürüyebilir mi?" (Hayır = acil),
 *   en cok 5 fotograf, konum (anlikKonum; izin yoksa konumsuz gonderilir, hata verilmez).
 * - Gonderim her zaman taslak uzerinden: once telefonda saklanir, sonra istemci anahtariyla gonderilir. Baglanti yoksa
 *   taslak kalir ("Gönderilmeyi bekliyor"), baglanti gelince kendiliginden gider; ayni anahtar sunucuda tek kayit acar.
 * - Araç Kontrolü onerisinden gelince kategori + aciklama dolu acilir, kontrol kaydi baglanir.
 */
export default function ArizaBildirScreen({ route }: Props) {
    const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
    const kullaniciId = useAuthStore((s) => s.user?.id);
    const p = route.params;

    /** Duzeltilen taslagin anahtari ya da bu form icin yeni anahtar (cift dokunma / tekrar gonderim tek kayit). */
    const anahtar = useRef(p?.taslakAnahtari ?? istemciAnahtariUret());
    const olusturma = useRef(yerelZaman(new Date()));

    const [baslangic, setBaslangic] = useState<SurucuBakimBaslangic | undefined>(undefined);
    const [acilis, setAcilis] = useState<'yukleniyor' | 'tamam' | 'cevrimdisi'>('yukleniyor');
    const [yetkiHatasi, setYetkiHatasi] = useState<string | undefined>(undefined);

    const [arac, setArac] = useState<SurucuArac | null>(p?.oneri ? kayitliArac(p.oneri.vehicleId, p.oneri.plaka) : null);
    /** Cevrimdisi okunan QR (arac bilinmiyor; gonderimde sunucuda dogrulanir). */
    const [qrMetni, setQrMetni] = useState<string | undefined>(undefined);
    const [kategori, setKategori] = useState<string | undefined>(p?.oneri ? String(p.oneri.arizaKategorisi) : undefined);
    const [aciklama, setAciklama] = useState(p?.oneri?.aciklama ?? '');
    const [yuruyebilir, setYuruyebilir] = useState<boolean | undefined>(undefined);
    const [fotograflar, setFotograflar] = useState<TaslakFotografi[]>([]);
    const [kontrolKaydiId, setKontrolKaydiId] = useState<string | undefined>(p?.oneri?.kontrolKaydiId ?? undefined);
    const [konum, setKonum] = useState<KonumSonucu | undefined>(undefined);
    const [gonderiliyor, setGonderiliyor] = useState(false);

    /** Kullanici araci kendisi sectiyse (QR / taslak / oneri) onerilen arac ustune yazilmaz. */
    const aracSecildi = useRef(!!p?.oneri || !!p?.taslakAnahtari);

    // Taslak duzeltme: kayitli taslak forma doldurulur.
    useEffect(() => {
        if (!p?.taslakAnahtari)
            return;

        (async () => {
            await taslaklariYukle();
            const t = useBakimTaslakStore.getState().taslaklar.find(x => x.anahtar === p.taslakAnahtari);

            if (!t || t.tur !== 'ariza')
                return;

            aracSecildi.current = true;
            olusturma.current = t.olusturma;
            setArac(t.istek.vehicleId ? kayitliArac(t.istek.vehicleId, t.plaka) : null);
            setQrMetni(t.istek.vehicleId ? undefined : t.istek.qrMetni);
            setKategori(String(t.istek.arizaKategorisi));
            setAciklama(t.istek.aciklama ?? '');
            setYuruyebilir(t.istek.aracYuruyebilir);
            setFotograflar(t.fotograflar);
            setKontrolKaydiId(t.istek.kontrolKaydiId);
        })();
    }, [p?.taslakAnahtari]);

    // Araç QR ekranindan donus.
    useEffect(() => {
        if (!p?.okumaZamani)
            return;

        aracSecildi.current = true;

        if (p.arac) {
            setArac(p.arac);
            setQrMetni(undefined);
        } else if (p.qrMetni) {
            setArac(null);
            setQrMetni(p.qrMetni);
        }
    }, [p?.okumaZamani, p?.arac, p?.qrMetni]);

    const yukle = useCallback(async () => {
        setAcilis('yukleniyor');
        setYetkiHatasi(undefined);

        try {
            const b = await getBakimBaslangic();

            setBaslangic(b);
            setAcilis('tamam');

            if (!aracSecildi.current && b?.onerilenArac)
                setArac(b.onerilenArac);
        } catch (hata) {
            const sinif = hataSinifi(hata);

            if (sinif.tur === 'kural')
                setYetkiHatasi(sinif.mesaj);

            // Baglanti yok: cihazdaki kategori listesiyle taslak yazilabilir.
            setAcilis(sinif.tur === 'kural' ? 'tamam' : 'cevrimdisi');
        }
    }, []);

    useEffect(() => { yukle(); }, [yukle]);

    // Konum ekran acilinca alinir (izin penceresi gerekirse burada acilir); gonderimde hazir olan kullanilir.
    useEffect(() => {
        let iptal = false;

        anlikKonum().then(k => { if (!iptal) setKonum(k); }).catch(() => undefined);

        return () => { iptal = true; };
    }, []);

    const kategoriler = baslangic?.kategoriler?.length
        ? baslangic.kategoriler.map(x => ({ deger: x.value, ad: x.label }))
        : ARIZA_KATEGORILERI;

    const sinir = baslangic?.enCokFotograf || ARIZA_EN_COK_FOTOGRAF;

    const eksikler = [
        !arac && !qrMetni ? 'araç' : null,
        !kategori ? 'arıza kategorisi' : null,
        yuruyebilir === undefined ? '"Araç yürüyebilir mi?"' : null,
    ].filter(Boolean) as string[];

    const gonder = async () => {
        if (eksikler.length || !kategori || yuruyebilir === undefined || !kullaniciId)
            return;

        setGonderiliyor(true);

        try {
            const kesin = konum?.durum === 'tamam' ? konum : undefined;
            const taslak: ArizaTaslagi = {
                tur: 'ariza',
                anahtar: anahtar.current,
                kullaniciId,
                olusturma: olusturma.current,
                deneme: 0,
                hata: null,
                plaka: arac?.plaka || null,
                istek: {
                    vehicleId: arac?.vehicleId,
                    qrMetni: arac ? undefined : qrMetni,
                    arizaKategorisi: Number(kategori),
                    aciklama: aciklama.trim() ? aciklama.trim().slice(0, ACIKLAMA_EN_UZUN) : undefined,
                    aracYuruyebilir: yuruyebilir,
                    lat: kesin?.lat,
                    lon: kesin?.lon,
                    konumDogrulugu: kesin?.dogruluk,
                    kontrolKaydiId,
                    cihazZamani: olusturma.current,
                },
                fotograflar,
            };

            await taslakSakla(taslak);
            const sonuc = await taslakGonder(taslak.anahtar);

            if (sonuc.durum === 'gonderildi') {
                Alert.alert('Arıza bildiriminiz alındı', `${sonuc.ariza?.no ? sonuc.ariza.no + ' numarasıyla kaydedildi. ' : ''}Durumunu Bildirimlerim'den izleyebilirsiniz.`);
                navigation.replace('ArizaBildirimlerim', undefined);
                return;
            }

            if (sonuc.durum === 'bekliyor') {
                Alert.alert('Bağlantı yok', 'Bildiriminiz telefonda saklandı. Bağlantı gelince kendiliğinden gönderilecek.');
                navigation.replace('ArizaBildirimlerim', undefined);
                return;
            }

            // Kural hatasi: yeni formda taslak silinir (form oldugu gibi kalir, duzeltip yeniden gonderilir);
            // bekleyen taslak duzeltiliyorsa "Gönderilemedi" olarak Bildirimlerim'de kalir.
            if (!p?.taslakAnahtari)
                await taslakSil(taslak.anahtar);

            Alert.alert('Bildirim gönderilemedi', sonuc.mesaj);
        } catch {
            Alert.alert('Hata', 'Bildirim telefona kaydedilemedi. Tekrar deneyin.');
        } finally {
            setGonderiliyor(false);
        }
    };

    const konumMetni = !konum
        ? 'Konum alınıyor…'
        : konum.durum === 'tamam'
            ? 'Bulunduğunuz konum bildirime eklenecek.'
            : konum.durum === 'izinYok'
                ? 'Konum izni yok; bildirim konumsuz gönderilir.'
                : 'Konum alınamadı; bildirim konumsuz gönderilir.';

    const bildirimlerimDugmesi = (
        <TouchableOpacity onPress={() => navigation.navigate('ArizaBildirimlerim', undefined)} hitSlop={8} style={s.sagDugme} accessibilityRole="button">
            <Yazi tur="kucukKalin" style={{ color: c.blue }}>Bildirimlerim</Yazi>
        </TouchableOpacity>
    );

    return (
        <View style={s.sayfa}>
            <SafeAreaView edges={['top']} style={{ backgroundColor: c.white }} />
            <EkranBaslik baslik="Arıza Bildir" onGeri={() => navigation.goBack()} sag={bildirimlerimDugmesi} />

            {
                acilis === 'yukleniyor'
                    ? <ActivityIndicator color={c.blue} size="large" style={{ marginTop: 32 }} />
                    : yetkiHatasi
                        ? (
                            <View style={s.govde}>
                                <Kart style={{ gap: 12, alignItems: 'center' }}>
                                    <Yazi tur="govde" style={{ textAlign: 'center' }}>{yetkiHatasi}</Yazi>
                                    <Dugme metin="Tekrar Dene" tur="cizgili" onPress={yukle} style={{ alignSelf: 'stretch' }} />
                                </Kart>
                            </View>
                        )
                        : (
                            <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
                                <ScrollView contentContainerStyle={s.govde} keyboardShouldPersistTaps="handled">
                                    {
                                        acilis === 'cevrimdisi'
                                            ? (
                                                <Kart style={s.uyari}>
                                                    <CloudOff size={22} color={c.amberDark} />
                                                    <Yazi tur="kucuk" style={{ flex: 1, color: c.amberDark }}>
                                                        Bağlantı yok. Bildiriminiz telefonda saklanır, bağlantı gelince kendiliğinden gönderilir.
                                                    </Yazi>
                                                </Kart>
                                            )
                                            : null
                                    }

                                    <Kart style={{ gap: 12 }}>
                                        <Yazi tur="kucukKalin">Araç</Yazi>
                                        <View style={s.aracSatiri}>
                                            <View style={s.aracIkon}><Truck size={22} color={c.blue} /></View>
                                            <View style={{ flex: 1, gap: 2 }}>
                                                {
                                                    arac
                                                        ? <>
                                                            <Yazi tur="altBaslik">{arac.plaka || 'Araç'}</Yazi>
                                                            <Yazi tur="kucuk">{[arac.aracTipiAdi, aracKaynakMetni(arac)].filter(Boolean).join(' · ')}</Yazi>
                                                        </>
                                                        : qrMetni
                                                            ? <>
                                                                <Yazi tur="govdeKalin">QR kodu okundu</Yazi>
                                                                <Yazi tur="kucuk">Araç, bildirim gönderilirken doğrulanacak.</Yazi>
                                                            </>
                                                            : <>
                                                                <Yazi tur="govdeKalin">Araç seçilmedi</Yazi>
                                                                <Yazi tur="kucuk">Araçtaki QR kodunu okutun.</Yazi>
                                                            </>
                                                }
                                            </View>
                                        </View>
                                        <Dugme
                                            metin={arac || qrMetni ? 'Başka Araç (QR Okut)' : 'QR Okut'}
                                            tur="cizgili"
                                            kucuk
                                            ikon={<QrCode size={20} color={c.ink} />}
                                            onPress={() => navigation.navigate('AracQr', { amac: 'ariza' })}
                                        />
                                    </Kart>

                                    <Kart style={{ gap: 14 }}>
                                        <SecimKutusu
                                            etiket="Arıza kategorisi"
                                            secenekler={kategoriler}
                                            deger={kategori}
                                            onSec={setKategori}
                                            yerTutucu={kategori ? kategoriAdi(kategori) || 'Seçiniz' : 'Seçiniz'}
                                        />
                                        <View style={{ gap: 6 }}>
                                            <Yazi tur="kucukKalin">Araç yürüyebilir mi?</Yazi>
                                            <View style={s.ikili}>
                                                <Dugme metin="Evet" kucuk tur={yuruyebilir === true ? 'turkuaz' : 'cizgili'} onPress={() => setYuruyebilir(true)} style={{ flex: 1 }} />
                                                <Dugme metin="Hayır, yürüyemez" kucuk tur={yuruyebilir === false ? 'turuncu' : 'cizgili'} onPress={() => setYuruyebilir(false)} style={{ flex: 1 }} />
                                            </View>
                                            {
                                                yuruyebilir === false
                                                    ? <Yazi tur="kucuk" style={{ color: c.amberDark }}>Bakım sorumlusuna acil olarak bildirilir.</Yazi>
                                                    : null
                                            }
                                        </View>
                                        <View style={{ gap: 6 }}>
                                            <Yazi tur="kucukKalin">Açıklama</Yazi>
                                            <TextInput
                                                value={aciklama}
                                                onChangeText={setAciklama}
                                                multiline
                                                maxLength={ACIKLAMA_EN_UZUN}
                                                style={s.not}
                                                placeholder="Arızayı kısaca anlatın (isteğe bağlı)"
                                                placeholderTextColor={c.muted}
                                                accessibilityLabel="Açıklama"
                                            />
                                        </View>
                                    </Kart>

                                    <Kart style={{ gap: 10 }}>
                                        <Yazi tur="kucukKalin">Fotoğraflar (en çok {sinir})</Yazi>
                                        <BakimFotograflari fotograflar={fotograflar} onDegis={setFotograflar} sinir={sinir} pasif={gonderiliyor} />
                                    </Kart>

                                    <View style={s.konum}>
                                        <MapPin size={16} color={c.muted} />
                                        <Yazi tur="kucuk" style={{ flex: 1 }}>{konumMetni}</Yazi>
                                    </View>

                                    <Dugme metin="Bildirimi Gönder" tur="turkuaz" pasif={eksikler.length > 0} yukleniyor={gonderiliyor} onPress={gonder} />
                                    {
                                        eksikler.length
                                            ? <Yazi tur="kucuk" style={{ textAlign: 'center' }}>Göndermek için {eksikler.join(', ')} seçin.</Yazi>
                                            : null
                                    }
                                </ScrollView>
                            </KeyboardAvoidingView>
                        )
            }

            <SafeAreaView edges={['bottom']} style={{ backgroundColor: c.bg }} />
        </View>
    );
}

const s = StyleSheet.create({
    sayfa: { flex: 1, backgroundColor: c.bg },
    govde: { padding: 16, gap: 14, paddingBottom: 28 },
    not: { minHeight: 90, borderWidth: 1, borderColor: c.border, borderRadius: 12, padding: 12, fontSize: 15, color: c.ink, backgroundColor: c.white, textAlignVertical: 'top' },
    uyari: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: c.amberSoft, borderColor: '#F5D88A' },
    aracSatiri: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    aracIkon: { width: 44, height: 44, borderRadius: 12, backgroundColor: c.blueSoft, alignItems: 'center', justifyContent: 'center' },
    ikili: { flexDirection: 'row', gap: 10 },
    konum: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 4 },
    sagDugme: { paddingHorizontal: 10, minHeight: 44, justifyContent: 'center' },
});
