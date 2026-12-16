import React, { useEffect } from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import HomeScreen from '../screens/HomeScreen';
import TasksScreen from '../screens/TasksScreen';
import DetailScreen from '../screens/DetailScreen';
import { AppStackParamList } from './types';
import MapScreen from '../screens/MapScreen';
import OrderScreen from '../screens/OrderScreen';
import ProfileScreen from '../screens/ProfileScreen';
import ChangePasswordScreen from '../screens/ChangePasswordScreen';
import UpdateProductScreen from '../screens/UpdateProductScreen';
import MesaiQrScreen from '../screens/MesaiQrScreen';
import MesaiGecmisiScreen from '../screens/MesaiGecmisiScreen';
import MesaiGecmisiGunScreen from '../screens/MesaiGecmisiGunScreen';
import MesaiPlanlamaScreen from '../screens/MesaiPlanlamaScreen';
import MesaiTalebiYeniScreen from '../screens/MesaiTalebiYeniScreen';
import EkMesaiDavetScreen from '../screens/EkMesaiDavetScreen';
import EkMesaiDavetYonetimScreen from '../screens/EkMesaiDavetYonetimScreen';
import VardiyamScreen from '../screens/VardiyamScreen';
import IzinIsteScreen from '../screens/IzinIsteScreen';
import GunDegisimiIsteScreen from '../screens/GunDegisimiIsteScreen';
import IzinOnaylariScreen from '../screens/IzinOnaylariScreen';
import IzinlerScreen from '../screens/IzinlerScreen';
import { eksikIzinVarsaAc } from '../services/izinDenetimi';
import MesajlarScreen from '../screens/MesajlarScreen';
import SohbetScreen from '../screens/SohbetScreen';
import YeniSohbetScreen from '../screens/YeniSohbetScreen';
import { mesajlasmayiBaslat, mesajlasmayiDurdur } from '../services/mesajYoneticisi';
import ArizaBildirScreen from '../screens/ArizaBildirScreen';
import ArizaBildirimlerimScreen from '../screens/ArizaBildirimlerimScreen';
import ArizaBildirimDetayScreen from '../screens/ArizaBildirimDetayScreen';
import AracKontroluScreen from '../screens/AracKontroluScreen';
import AracQrScreen from '../screens/AracQrScreen';
import { taslakGondericiyiBaslat } from '../services/bakimTaslakDeposu';

const Stack = createNativeStackNavigator<AppStackParamList>();

export const AppNavigator = () => {
    // #542: bu yigin oturum acilinca kurulur (giris ya da kayitli kullaniciyla acilis): eksik izin varsa Izinler ekrani.
    useEffect(() => { eksikIzinVarsaAc(); }, []);
    // 4.14 (#615): mesajlasma oturum boyunca (yetki varsa anlik baglanti + rozet); cikista kapanir.
    useEffect(() => { mesajlasmayiBaslat(); return () => mesajlasmayiDurdur(); }, []);
    // Bakim Onarim Faz 5A: telefonda bekleyen ariza bildirimi / kontrol listesi taslaklari oturum boyunca gonderilir.
    useEffect(() => taslakGondericiyiBaslat(), []);

    return (
        <Stack.Navigator screenOptions={{ headerShown: false }}>
            <Stack.Screen name="Home" component={HomeScreen} />
            <Stack.Screen name="Tasks" component={TasksScreen} />
            <Stack.Screen name="Detail" component={DetailScreen} />
            <Stack.Screen name="Map" component={MapScreen} />
            <Stack.Screen name="Order" component={OrderScreen} />
            <Stack.Screen name="Profile" component={ProfileScreen} />
            <Stack.Screen name="ChangePassword" component={ChangePasswordScreen} />
            <Stack.Screen name="UpdateProduct" component={UpdateProductScreen} />
            <Stack.Screen name="MesaiQr" component={MesaiQrScreen} />
            <Stack.Screen name="MesaiGecmisi" component={MesaiGecmisiScreen} />
            <Stack.Screen name="MesaiGecmisiGun" component={MesaiGecmisiGunScreen} />
            <Stack.Screen name="MesaiPlanlama" component={MesaiPlanlamaScreen} />
            <Stack.Screen name="MesaiTalebiYeni" component={MesaiTalebiYeniScreen} />
            <Stack.Screen name="EkMesaiDavet" component={EkMesaiDavetScreen} />
            <Stack.Screen name="EkMesaiDavetYonetim" component={EkMesaiDavetYonetimScreen} />
            <Stack.Screen name="Vardiyam" component={VardiyamScreen} />
            <Stack.Screen name="IzinIste" component={IzinIsteScreen} />
            <Stack.Screen name="GunDegisimiIste" component={GunDegisimiIsteScreen} />
            <Stack.Screen name="IzinOnaylari" component={IzinOnaylariScreen} />
            <Stack.Screen name="Izinler" component={IzinlerScreen} />
            <Stack.Screen name="Mesajlar" component={MesajlarScreen} />
            <Stack.Screen name="Sohbet" component={SohbetScreen} />
            <Stack.Screen name="YeniSohbet" component={YeniSohbetScreen} />
            <Stack.Screen name="ArizaBildir" component={ArizaBildirScreen} />
            <Stack.Screen name="ArizaBildirimlerim" component={ArizaBildirimlerimScreen} />
            <Stack.Screen name="ArizaBildirimDetay" component={ArizaBildirimDetayScreen} />
            <Stack.Screen name="AracKontrolu" component={AracKontroluScreen} />
            <Stack.Screen name="AracQr" component={AracQrScreen} />
        </Stack.Navigator>
    );
};
