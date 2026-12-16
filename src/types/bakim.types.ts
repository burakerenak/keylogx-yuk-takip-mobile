/**
 * Bakim Onarim Faz 5A (13.12.2026): surucu ariza bildirimi + arac kontrol listesi.
 * Alan adlari sunucu sozlesmesiyle birebir (SOZLESME-f5.md bolum 3-4, uclar /SurucuBakim/*).
 */

/** MESAI = acik mesai kaydindaki arac, SABIT = arac kartinda surucusu bu kisi olan arac, QR = QR ile, SECIM = elle. */
export type SurucuAracKaynagi = 'MESAI' | 'SABIT' | 'QR' | 'SECIM';

export interface SurucuArac {
    vehicleId: string
    plaka: string
    aracTipiId: string | null
    aracTipiAdi: string | null
    kaynak: SurucuAracKaynagi
}

export interface SecenekDegeri {
    value: string
    label: string
}

export interface SurucuBakimBaslangic {
    /** Once acik mesai kaydinin araci, yoksa sabit araci, yoksa null. */
    onerilenArac: SurucuArac | null
    /** "1".."10", "99" */
    kategoriler: SecenekDegeri[]
    enCokFotograf: number
    kontrolListesiZorunlu: boolean
}

export interface AracBulRequest {
    qrMetni?: string
    vehicleId?: string
}

export interface ArizaBildirRequest {
    /** Cihazda uretilen tekil anahtar (8-64 karakter); ayni anahtar ikinci kez gelirse sunucu ilk kaydi doner. */
    istemciAnahtari: string
    vehicleId?: string
    /** "KXQR:A:<kod>"; vehicleId ya da qrMetni biri zorunlu. */
    qrMetni?: string
    arizaKategorisi: number
    aciklama?: string
    aracYuruyebilir: boolean
    lat?: number
    lon?: number
    konumDogrulugu?: number
    fotografIdleri?: string[]
    kontrolKaydiId?: string
    /** Taslagin cihazda olusturuldugu an (bilgi). */
    cihazZamani?: string
}

export interface ArizaBildirSonucu {
    arizaBildirimiId: string
    no: string
    durum: number
    durumAdi: string
    /** false: ayni istemciAnahtari daha once islenmis, ilk kayit dondu. */
    yeniKayit: boolean
    mesaj: string
}

export interface SurucuArizaBildirimItem {
    arizaBildirimiId: string
    no: string
    bildirimZamani: string
    bildirimZamaniStr: string
    vehicleId: string
    plaka: string
    arizaKategorisi: number
    arizaKategorisiAdi: string
    aracYuruyebilir: boolean
    durum: number
    durumAdi: string
    fotografSayisi: number
}

export interface SurucuArizaBildirimDetay extends SurucuArizaBildirimItem {
    aciklama: string | null
    lat: number | null
    lon: number | null
    iptalGerekcesi: string | null
    fotograflar: { id: string, dosyaAdi: string }[]
    gecmis: { durum: number, durumAdi: string, zaman: string, zamanStr: string, not: string | null }[]
}

export interface BildirimlerimRequest {
    skip?: number
    take?: number
}

export interface BildirimlerimResponse {
    list: SurucuArizaBildirimItem[]
    totalRecordCount: number
}

export interface KontrolListesiMaddesi {
    kontrolListesiMaddesiId: string
    sira: number
    metin: string
    fotografZorunlu: boolean
    arizaKategorisi: number | null
    arizaKategorisiAdi: string | null
}

export interface KontrolListesiFormu {
    arac: SurucuArac
    kontrolListesiSablonuId: string | null
    sablonAdi: string | null
    maddeler: KontrolListesiMaddesi[]
    /** Sablon yoksa "Bu araç için kontrol listesi tanımlı değil." ve maddeler = []. */
    mesaj: string | null
    zorunlu: boolean
    bugunDolduruldu: boolean
    bugunSonDoldurmaZamaniStr: string | null
    sonuclar: { value: '1' | '2' | '3', label: string }[]
    enCokMaddeFotografi: number
}

/** 1 Uygun, 2 Uygun degil, 3 Yok. */
export type KontrolSonucu = 1 | 2 | 3;

export interface KontrolCevabi {
    kontrolListesiMaddesiId: string
    sonuc: KontrolSonucu
    not?: string
    fotografIdleri?: string[]
}

export interface KontrolListesiGonderRequest {
    istemciAnahtari: string
    vehicleId: string
    kontrolListesiSablonuId: string
    /** Sablonun BUTUN maddeleri. */
    cevaplar: KontrolCevabi[]
    not?: string
    lat?: number
    lon?: number
    cihazZamani?: string
    /** Ayni gun ayni arac ikinci doldurma uyarisina "yine de gonder". */
    yineDeGonder: boolean
}

export interface ArizaOnerisi {
    arizaKategorisi: number
    arizaKategorisiAdi: string
    aciklama: string
    vehicleId: string
    /** Cevrimdisi (cihazda hesaplanan) oneride bos. */
    kontrolKaydiId: string | null
}

export interface KontrolListesiGonderSonucu {
    kaydedildi: boolean
    /** kaydedildi=false iken ayni gun ikinci doldurma uyarisi; yineDeGonder=true ile tekrar gonderilir. */
    uyari: string | null
    kontrolKaydiId: string | null
    yeniKayit: boolean
    maddeSayisi: number
    uygunDegilSayisi: number
    arizaOnerileri: ArizaOnerisi[]
    mesaj: string
}

/** POST /KorumaliDosya/Yukle yaniti (yalniz kullanilan alanlar). */
export interface KorumaliDosyaBilgi {
    id: string
    dosyaAdi?: string
}
