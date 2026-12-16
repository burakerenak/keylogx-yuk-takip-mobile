import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackNavigationProp, NativeStackScreenProps } from '@react-navigation/native-stack';
import { useNavigation } from '@react-navigation/native';
import { ClipboardCheck, Info, QrCode, Truck } from 'lucide-react-native';
import { theme } from '../theme/theme';
import { AppStackParamList } from '../navigation/types';
import { getBakimBaslangic, getKontrolListesi } from '../api/surucuBakim';
import { ArizaOnerisi, KontrolListesiFormu, KontrolListesiGonderSonucu, KontrolSonucu } from '../types/bakim.types';
import { Dugme, DugmeTuru, EkranBaslik, Etiket, Kart, Yazi } from '../ui';
import BakimFotograflari from '../components/BakimFotograflari';
import { useAuthStore } from '../store/authStore';
import { taslakGonder, taslakSakla, taslakSil } from '../services/bakimTaslakDeposu';
import {
    BUGUN_DOLDURULDU_MESAJI,
    KONTROL_SONUCLARI,
    MADDE_EN_COK_FOTOGRAF,
    MaddeCevabi,
    SABLON_YOK_MESAJI,
    UYGUN,
    UYGUN_DEGIL,
    kontrolEksikleri,
    yerelArizaOnerileri,
    yerelZaman,
} from '../utils/bakim';
import { KontrolTaslagi, TaslakFotografi, hataSinifi, istemciAnahtariUret } from '../utils/bakimTaslak';
import { KonumSonucu, anlikKonum } from '../utils/konum';

const c = theme.colors;

type Props = NativeStackScreenProps<AppStackParamList, 'AracKontrolu'>;

type Cevap = { sonuc?: KontrolSonucu, not: string, fotograflar: TaslakFotografi[] };

type Sonuc =
    | { tur: 'kaydedildi', yanit: KontrolListesiGonderSonucu }
    /** Baglanti yok: taslak bekliyor; ariza onerisi cihazda hesaplandi. */
    | { tur: 'bekliyor', maddeSayisi: number, uygunDegilSayisi: number, oneriler: ArizaOnerisi[] };

/** Secili sonuc dugmesinin rengi: Uygun turkuaz, Uygun degil turuncu, Yok koyu. */
const SONUC_TURU: Record<KontrolSonucu, DugmeTuru> = { 1: 'turkuaz', 2: 'turuncu', 3: 'koyu' };

/**
 * Araç Kontrolü (Bakim Onarim Faz 5A, BO-MB-5.2, 13.12.2026). Isteğe bagli (sefer akisina baglanmaz, K17-A).
 *
 * - Giris: ana sayfa karti (onerilen arac: acik mesai araci, yoksa sabit arac) ya da arac QR'i (QR Okut ekrani /
 *   mesai QR sonucu). Sablon aracin tipine gore sunucudan gelir; yoksa "Bu araç için kontrol listesi tanımlı değil.".
 * - Her madde: Uygun / Uygun değil / Yok, not, fotograf (madde basina en cok 3; zorunlu maddede zorunlu).
 *   Eksik madde gonderilmez, kirmizi isaretlenir.
 * - Ayni gun ayni arac ikinci doldurmada uyari ("yine de gönder"). Baglanti yoksa taslak saklanir, sonra gider.
 * - Gonderim sonrasi "Uygun değil" madde varsa "Arıza bildirimi oluştur" onerisi (Arıza Bildir dolu acilir).
 */
export default function AracKontroluScreen({ route }: Props) {
    const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
    const kullaniciId = useAuthStore((s) => s.user?.id);
    const p = route.params;

    const [asama, setAsama] = useState<'yukleniyor' | 'aracYok' | 'form' | 'hata' | 'sonuc'>('yukleniyor');
    const [hataMesaji, setHataMesaji] = useState<string | undefined>(undefined);
    const [form, setForm] = useState<KontrolListesiFormu | undefined>(undefined);
    const [cevaplar, setCevaplar] = useState<Record<string, Cevap>>({});
    const [genelNot, setGenelNot] = useState('');
    const [isaretli, setIsaretli] = useState<Record<string, string>>({});
    const [sonuc, setSonuc] = useState<Sonuc | undefined>(undefined);
    const [gonderiliyor, setGonderiliyor] = useState(false);
    const [konum, setKonum] = useState<KonumSonucu | undefined>(undefined);

    const anahtar = useRef(istemciAnahtariUret());
    const olusturma = useRef(yerelZaman(new Date()));

    const formuAc = (f: KontrolListesiFormu) => {
        anahtar.current = istemciAnahtariUret();
        olusturma.current = yerelZaman(new Date());
        setForm(f);
        setCevaplar({});
        setGenelNot('');
        setIsaretli({});
        setSonuc(undefined);
        setAsama('form');
    };

    const yukle = useCallback(async () => {
        setAsama('yukleniyor');
        setHataMesaji(undefined);

        try {
            let istek: { vehicleId?: string, qrMetni?: string } | undefined =
                p?.vehicleId ? { vehicleId: p.vehicleId } : p?.qrMetni ? { qrMetni: p.qrMetni } : undefined;

            if (!istek) {
                const b = await getBakimBaslangic();

                if (!b?.onerilenArac) {
                    setAsama('aracYok');
                    return;
                }

                istek = { vehicleId: b.onerilenArac.vehicleId };
            }

            formuAc(await getKontrolListesi(istek));
        } catch (hata) {
            const sinif = hataSinifi(hata);

            // Baska firmanin araci ("Bu araç sizin firmanıza ait değil.") ya da QR tanınmadı: kontrol listesi acilmaz.
            setHataMesaji(sinif.tur === 'kural' ? sinif.mesaj : 'Bağlantı yok; kontrol listesi açılamadı. Bağlantıyı kontrol edip tekrar deneyin.');
            setAsama('hata');
        }
    }, [p?.vehicleId, p?.qrMetni, p?.okumaZamani]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => { yukle(); }, [yukle]);

    useEffect(() => {
        let iptal = false;

        anlikKonum().then(k => { if (!iptal) setKonum(k); }).catch(() => undefined);

        return () => { iptal = true; };
    }, []);

    const cevapDegis = (maddeId: string, degisiklik: Partial<Cevap>) => {
        setCevaplar(onceki => ({ ...onceki, [maddeId]: { ...{ not: '', fotograflar: [] as TaslakFotografi[] }, ...onceki[maddeId], ...degisiklik } }));
        setIsaretli(onceki => {
            if (!onceki[maddeId]) return onceki;
            const kopya = { ...onceki };
            delete kopya[maddeId];
            return kopya;
        });
    };

    const denetimCevaplari = (): Record<string, MaddeCevabi> =>
        Object.fromEntries(Object.entries(cevaplar).map(([id, x]) => [id, { sonuc: x.sonuc, not: x.not, fotografSayisi: x.fotograflar.length }]));

    const qrOkut = () => navigation.navigate('AracQr', { amac: 'kontrol' });

    const gonder = async (yineDeGonder: boolean) => {
        if (!form || !form.kontrolListesiSablonuId || !kullaniciId)
            return;

        const eksikler = kontrolEksikleri(form.maddeler, denetimCevaplari());

        if (eksikler.length) {
            setIsaretli(Object.fromEntries(eksikler.map(e => [e.maddeId, e.mesaj])));
            Alert.alert('Kontrol listesi eksik', eksikler.length > 1 ? `${eksikler[0].mesaj}\n\nToplam ${eksikler.length} madde eksik; kırmızı işaretli maddelere bakın.` : eksikler[0].mesaj);
            return;
        }

        if (form.bugunDolduruldu && !yineDeGonder) {
            Alert.alert('Araç kontrolü', BUGUN_DOLDURULDU_MESAJI + (form.bugunSonDoldurmaZamaniStr ? `\n\nSon doldurma: ${form.bugunSonDoldurmaZamaniStr}` : ''), [
                { text: 'Vazgeç', style: 'cancel' },
                { text: 'Yine de gönder', onPress: () => gonder(true) },
            ]);
            return;
        }

        setGonderiliyor(true);

        try {
            const kesin = konum?.durum === 'tamam' ? konum : undefined;
            const taslak: KontrolTaslagi = {
                tur: 'kontrol',
                anahtar: anahtar.current,
                kullaniciId,
                olusturma: olusturma.current,
                deneme: 0,
                hata: null,
                plaka: form.arac.plaka,
                sablonAdi: form.sablonAdi,
                istek: {
                    vehicleId: form.arac.vehicleId,
                    kontrolListesiSablonuId: form.kontrolListesiSablonuId,
                    not: genelNot.trim() || undefined,
                    lat: kesin?.lat,
                    lon: kesin?.lon,
                    cihazZamani: olusturma.current,
                    yineDeGonder,
                },
                cevaplar: form.maddeler.map(m => ({
                    kontrolListesiMaddesiId: m.kontrolListesiMaddesiId,
                    sonuc: cevaplar[m.kontrolListesiMaddesiId]?.sonuc ?? UYGUN,
                    not: cevaplar[m.kontrolListesiMaddesiId]?.not?.trim() || undefined,
                    fotograflar: cevaplar[m.kontrolListesiMaddesiId]?.fotograflar ?? [],
                })),
            };

            await taslakSakla(taslak);
            const s = await taslakGonder(taslak.anahtar);

            if (s.durum === 'gonderildi' && s.kontrol) {
                setSonuc({ tur: 'kaydedildi', yanit: s.kontrol });
                setAsama('sonuc');
                return;
            }

            if (s.durum === 'bekliyor') {
                const yerel = denetimCevaplari();
                setSonuc({
                    tur: 'bekliyor',
                    maddeSayisi: form.maddeler.length,
                    uygunDegilSayisi: form.maddeler.filter(m => yerel[m.kontrolListesiMaddesiId]?.sonuc === UYGUN_DEGIL).length,
                    oneriler: yerelArizaOnerileri(form.maddeler, yerel, form.arac.vehicleId),
                });
                setAsama('sonuc');
                return;
            }

            if (s.durum === 'hata' && s.uyari) {
                // Sunucu: bugun doldurulmus (ekran acildiktan sonra baska cihazdan da olabilir).
                Alert.alert('Araç kontrolü', s.uyari, [
                    { text: 'Vazgeç', style: 'cancel', onPress: () => { taslakSil(taslak.anahtar); } },
                    { text: 'Yine de gönder', onPress: () => gonder(true) },
                ]);
                return;
            }

            await taslakSil(taslak.anahtar);

            if (s.durum === 'hata') {
                // "3. madde: ..." / "... : 2. madde (Fren balataları)." mesajindaki madde isaretlenir.
                const sira = /(\d+)\. madde/.exec(s.mesaj)?.[1];
                const madde = sira ? form.maddeler.find(m => String(m.sira) === sira) : undefined;
                if (madde) setIsaretli({ [madde.kontrolListesiMaddesiId]: s.mesaj });
                Alert.alert('Kontrol listesi gönderilemedi', s.mesaj);
            }
        } catch {
            Alert.alert('Hata', 'Kontrol listesi telefona kaydedilemedi. Tekrar deneyin.');
        } finally {
            setGonderiliyor(false);
        }
    };

    // ------------------------------------------------------------ Gorunum

    const aracKarti = () => form
        ? (
            <Kart style={{ gap: 12 }}>
                <View style={s.aracSatiri}>
                    <View style={s.aracIkon}><Truck size={22} color={c.blue} /></View>
                    <View style={{ flex: 1, gap: 2 }}>
                        <Yazi tur="altBaslik">{form.arac.plaka}</Yazi>
                        <Yazi tur="kucuk">{[form.arac.aracTipiAdi, form.sablonAdi].filter(Boolean).join(' · ')}</Yazi>
                    </View>
                </View>
                {asama === 'form' ? <Dugme metin="Başka Araç (QR Okut)" tur="cizgili" kucuk ikon={<QrCode size={20} color={c.ink} />} onPress={qrOkut} /> : null}
            </Kart>
        )
        : null;

    const formEkrani = () => {
        if (!form) return null;

        if (!form.maddeler.length)
            return (
                <ScrollView contentContainerStyle={s.govde}>
                    {aracKarti()}
                    <Kart style={{ alignItems: 'center', gap: 10, paddingVertical: 22 }}>
                        <ClipboardCheck size={30} color={c.muted} />
                        <Yazi tur="govdeKalin" style={{ textAlign: 'center' }}>{form.mesaj || SABLON_YOK_MESAJI}</Yazi>
                    </Kart>
                </ScrollView>
            );

        const maddeSiniri = form.enCokMaddeFotografi || MADDE_EN_COK_FOTOGRAF;
        const sirali = [...form.maddeler].sort((a, b) => a.sira - b.sira);
        const cevaplanan = sirali.filter(m => cevaplar[m.kontrolListesiMaddesiId]?.sonuc).length;

        return (
            <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
                <ScrollView contentContainerStyle={s.govde} keyboardShouldPersistTaps="handled">
                    {aracKarti()}

                    {
                        form.bugunDolduruldu
                            ? (
                                <Kart style={s.uyari}>
                                    <Info size={22} color={c.amberDark} />
                                    <Yazi tur="kucuk" style={{ flex: 1, color: c.amberDark }}>
                                        Bu araç için bugün kontrol listesini doldurdunuz{form.bugunSonDoldurmaZamaniStr ? ` (${form.bugunSonDoldurmaZamaniStr})` : ''}.
                                    </Yazi>
                                </Kart>
                            )
                            : null
                    }

                    {
                        sirali.map(m => {
                            const cevap = cevaplar[m.kontrolListesiMaddesiId];
                            const hata = isaretli[m.kontrolListesiMaddesiId];
                            const notGoster = cevap?.sonuc === UYGUN_DEGIL || !!cevap?.not;

                            return (
                                <Kart key={m.kontrolListesiMaddesiId} style={[{ gap: 10 }, hata ? s.maddeHatali : null]}>
                                    <View style={s.maddeUst}>
                                        <Yazi tur="govdeKalin" style={{ flex: 1 }}>{m.sira}. {m.metin}</Yazi>
                                        {m.fotografZorunlu ? <Etiket metin="Fotoğraf zorunlu" ton="amber" /> : null}
                                    </View>
                                    <View style={s.secenekler}>
                                        {
                                            KONTROL_SONUCLARI.map(o => (
                                                <Dugme
                                                    key={o.deger}
                                                    metin={o.ad}
                                                    kucuk
                                                    tur={cevap?.sonuc === o.deger ? SONUC_TURU[o.deger] : 'cizgili'}
                                                    onPress={() => cevapDegis(m.kontrolListesiMaddesiId, { sonuc: o.deger })}
                                                    style={s.secenek}
                                                />
                                            ))
                                        }
                                    </View>
                                    {
                                        notGoster
                                            ? (
                                                <TextInput
                                                    value={cevap?.not ?? ''}
                                                    onChangeText={t => cevapDegis(m.kontrolListesiMaddesiId, { not: t })}
                                                    multiline
                                                    maxLength={500}
                                                    style={s.not}
                                                    placeholder="Not (isteğe bağlı)"
                                                    placeholderTextColor={c.muted}
                                                    accessibilityLabel={`${m.sira}. madde notu`}
                                                />
                                            )
                                            : null
                                    }
                                    <BakimFotograflari
                                        fotograflar={cevap?.fotograflar ?? []}
                                        onDegis={f => cevapDegis(m.kontrolListesiMaddesiId, { fotograflar: f })}
                                        sinir={maddeSiniri}
                                        zorunlu={m.fotografZorunlu}
                                        kucuk
                                        pasif={gonderiliyor}
                                    />
                                    {hata ? <Yazi tur="kucuk" style={{ color: c.red }}>{hata}</Yazi> : null}
                                </Kart>
                            );
                        })
                    }

                    <Kart style={{ gap: 6 }}>
                        <Yazi tur="kucukKalin">Genel not</Yazi>
                        <TextInput
                            value={genelNot}
                            onChangeText={setGenelNot}
                            multiline
                            maxLength={1000}
                            style={s.not}
                            placeholder="İsteğe bağlı"
                            placeholderTextColor={c.muted}
                            accessibilityLabel="Genel not"
                        />
                    </Kart>

                    <Dugme metin="Kontrol Listesini Gönder" tur="turkuaz" yukleniyor={gonderiliyor} onPress={() => gonder(false)} />
                    <Yazi tur="kucuk" style={{ textAlign: 'center' }}>{cevaplanan} / {sirali.length} madde cevaplandı</Yazi>
                </ScrollView>
            </KeyboardAvoidingView>
        );
    };

    const sonucEkrani = () => {
        if (!sonuc || !form) return null;

        const kaydedildi = sonuc.tur === 'kaydedildi';
        const maddeSayisi = kaydedildi ? sonuc.yanit.maddeSayisi : sonuc.maddeSayisi;
        const uygunDegil = kaydedildi ? sonuc.yanit.uygunDegilSayisi : sonuc.uygunDegilSayisi;
        const oneriler = kaydedildi ? (sonuc.yanit.arizaOnerileri ?? []) : sonuc.oneriler;

        return (
            <ScrollView contentContainerStyle={s.govde}>
                <Kart style={{ alignItems: 'center', gap: 8, paddingVertical: 24 }}>
                    <Etiket metin={kaydedildi ? 'Kontrol listesi kaydedildi' : 'Gönderilmeyi bekliyor'} ton={kaydedildi ? 'yesil' : 'amber'} />
                    <Yazi tur="baslik" style={{ textAlign: 'center' }}>{form.arac.plaka}</Yazi>
                    <Yazi tur="govdeKalin" style={{ textAlign: 'center' }}>{maddeSayisi} madde · {uygunDegil} uygun değil</Yazi>
                    {
                        kaydedildi
                            ? (sonuc.yanit.mesaj ? <Yazi tur="kucuk" style={{ textAlign: 'center' }}>{sonuc.yanit.mesaj}</Yazi> : null)
                            : <Yazi tur="kucuk" style={{ textAlign: 'center' }}>Bağlantı yok. Kontrol listesi telefonda saklandı; bağlantı gelince kendiliğinden gönderilecek.</Yazi>
                    }
                </Kart>

                {
                    oneriler.length
                        ? (
                            <Kart style={{ gap: 10 }}>
                                <Yazi tur="govdeKalin">Uygun olmayan maddeler var. Arıza bildirimi oluşturmak ister misiniz?</Yazi>
                                {
                                    oneriler.map(o => (
                                        <View key={o.arizaKategorisi} style={{ gap: 6 }}>
                                            <Yazi tur="kucuk">{o.aciklama}</Yazi>
                                            <Dugme
                                                metin={`Arıza bildirimi oluştur: ${o.arizaKategorisiAdi}`}
                                                tur="turuncu"
                                                kucuk
                                                onPress={() => navigation.navigate('ArizaBildir', { oneri: { ...o, plaka: form.arac.plaka } })}
                                            />
                                        </View>
                                    ))
                                }
                            </Kart>
                        )
                        : null
                }

                <Dugme metin="Tamam" tur="turkuaz" onPress={() => navigation.popTo('Home')} style={{ marginTop: 4 }} />
            </ScrollView>
        );
    };

    return (
        <View style={s.sayfa}>
            <SafeAreaView edges={['top']} style={{ backgroundColor: c.white }} />
            <EkranBaslik baslik="Araç Kontrolü" altBaslik={form?.sablonAdi ?? undefined} onGeri={() => navigation.goBack()} />

            {asama === 'yukleniyor' ? <ActivityIndicator color={c.blue} size="large" style={{ marginTop: 32 }} /> : null}

            {
                asama === 'aracYok'
                    ? (
                        <View style={s.govde}>
                            <Kart style={{ alignItems: 'center', gap: 12, paddingVertical: 22 }}>
                                <Truck size={30} color={c.muted} />
                                <Yazi tur="govdeKalin" style={{ textAlign: 'center' }}>Size tanımlı araç bulunamadı.</Yazi>
                                <Yazi tur="kucuk" style={{ textAlign: 'center' }}>Kontrol edeceğiniz aracın QR kodunu okutun.</Yazi>
                                <Dugme metin="QR Okut" ikon={<QrCode size={20} color={c.white} />} onPress={qrOkut} style={{ alignSelf: 'stretch' }} />
                            </Kart>
                        </View>
                    )
                    : null
            }

            {
                asama === 'hata'
                    ? (
                        <View style={s.govde}>
                            <Kart style={{ alignItems: 'center', gap: 12, paddingVertical: 22 }}>
                                <Yazi tur="govdeKalin" style={{ textAlign: 'center' }}>{hataMesaji}</Yazi>
                                <Dugme metin="Tekrar Dene" tur="cizgili" onPress={yukle} style={{ alignSelf: 'stretch' }} />
                                <Dugme metin="QR Okut" ikon={<QrCode size={20} color={c.white} />} onPress={qrOkut} style={{ alignSelf: 'stretch' }} />
                            </Kart>
                        </View>
                    )
                    : null
            }

            {asama === 'form' ? formEkrani() : null}
            {asama === 'sonuc' ? sonucEkrani() : null}

            <SafeAreaView edges={['bottom']} style={{ backgroundColor: c.bg }} />
        </View>
    );
}

const s = StyleSheet.create({
    sayfa: { flex: 1, backgroundColor: c.bg },
    govde: { padding: 16, gap: 12, paddingBottom: 28 },
    uyari: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: c.amberSoft, borderColor: '#F5D88A' },
    aracSatiri: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    aracIkon: { width: 44, height: 44, borderRadius: 12, backgroundColor: c.blueSoft, alignItems: 'center', justifyContent: 'center' },
    maddeUst: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
    maddeHatali: { borderColor: c.red, borderWidth: 1.5 },
    secenekler: { flexDirection: 'row', gap: 6 },
    secenek: { flex: 1, paddingHorizontal: 4 },
    not: { minHeight: 64, borderWidth: 1, borderColor: c.border, borderRadius: 12, padding: 12, fontSize: 15, color: c.ink, backgroundColor: c.white, textAlignVertical: 'top' },
});
