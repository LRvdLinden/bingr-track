# BingrTrack: teksten van de native schillen (iOS en Android). Volgorde: en, nl, de, fr, es, it, pt, tr, pl, ar, zh-Hans.
# Gedeelde begrippen komen uit de webtabel (web_a/web_b); hier staat alleen wat alleen native voorkomt.
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from web_a import A
from web_b import B
W = {**A, **B}

NEW = {
"sign_out_title": ["Sign out of Bingr on this device?","Uitloggen bij Bingr op dit toestel?","Auf diesem Gerät von Bingr abmelden?","Se déconnecter de Bingr sur cet appareil ?","¿Cerrar sesión de Bingr en este dispositivo?","Uscire da Bingr su questo dispositivo?","Terminar sessão no Bingr neste dispositivo?","Bu cihazda Bingr oturumu kapatılsın mı?","Wylogować się z Bingr na tym urządzeniu?","هل تريد تسجيل الخروج من Bingr على هذا الجهاز؟","要在此设备上退出 Bingr 登录吗？"],
"row_profile": ["Profile","Profiel","Profil","Profil","Perfil","Profilo","Perfil","Profil","Profil","الملف الشخصي","个人资料"],
"status_signed_out": ["Not signed in","Niet ingelogd","Nicht angemeldet","Non connecté","Sin sesión iniciada","Non connesso","Sem sessão iniciada","Giriş yapılmadı","Nie zalogowano","لم يتم تسجيل الدخول","未登录"],
"trakt_checking": ["Checking…","Controleren…","Wird geprüft …","Vérification…","Comprobando…","Controllo…","A verificar…","Kontrol ediliyor…","Sprawdzanie…","جارٍ التحقق…","正在检查…"],
"trakt_not_linked": ["Not linked, tap to link", "Niet gekoppeld, tik om te koppelen", "Nicht verbunden, zum Verbinden tippen", "Non associé, touchez pour associer", "No vinculado, toca para vincular", "Non collegato, tocca per collegare", "Não associado, toque para associar", "Bağlı değil, bağlamak için dokunun", "Niepołączono, dotknij, aby połączyć", "غير مرتبط، اضغط للربط", "未关联，点按以关联"],
"trakt_unavailable": ["Unavailable","Niet beschikbaar","Nicht verfügbar","Indisponible","No disponible","Non disponibile","Indisponível","Kullanılamıyor","Niedostępne","غير متاح","不可用"],
"trakt_via_bingr": ["Linked (own login)", "Gekoppeld (eigen login)", "Verbunden (eigener Login)", "Associé (connexion propre)", "Vinculado (inicio de sesión propio)", "Collegato (accesso proprio)", "Associado (início de sessão próprio)", "Bağlı (kendi oturumu)", "Połączono (własne logowanie)", "مرتبط (تسجيل دخول خاص)", "已关联（独立登录）"],
"sync_error": ["Error","Fout","Fehler","Erreur","Error","Errore","Erro","Hata","Błąd","خطأ","错误"],
"account_manage": ["Manage account on bingr.online","Account beheren op bingr.online","Konto auf bingr.online verwalten","Gérer le compte sur bingr.online","Gestionar cuenta en bingr.online","Gestisci l’account su bingr.online","Gerir conta em bingr.online","Hesabı bingr.online’da yönet","Zarządzaj kontem na bingr.online","إدارة الحساب على bingr.online","在 bingr.online 管理账户"],
"offline_title": ["No connection","Geen verbinding","Keine Verbindung","Pas de connexion","Sin conexión","Nessuna connessione","Sem ligação","Bağlantı yok","Brak połączenia","لا يوجد اتصال","无网络连接"],
"offline_body": ["BingrTrack needs an internet connection to show your lists and calendar.","BingrTrack heeft een internetverbinding nodig om je lijsten en agenda te tonen.","BingrTrack benötigt eine Internetverbindung, um deine Listen und deinen Kalender anzuzeigen.","BingrTrack a besoin d’une connexion Internet pour afficher vos listes et votre agenda.","BingrTrack necesita conexión a internet para mostrar tus listas y tu agenda.","BingrTrack richiede una connessione a internet per mostrare le tue liste e l’agenda.","O BingrTrack precisa de ligação à internet para mostrar as tuas listas e agenda.","BingrTrack’in listelerini ve ajandanı göstermesi için internet bağlantısı gerekir.","BingrTrack potrzebuje połączenia z internetem, aby pokazać twoje listy i kalendarz.","يحتاج BingrTrack إلى اتصال بالإنترنت لعرض قوائمك وتقويمك.","BingrTrack 需要网络连接才能显示你的列表和日历。"],
"no_browser": ["No browser available.","Geen browser beschikbaar.","Kein Browser verfügbar.","Aucun navigateur disponible.","No hay navegador disponible.","Nessun browser disponibile.","Nenhum navegador disponível.","Kullanılabilir tarayıcı yok.","Brak dostępnej przeglądarki.","لا يوجد متصفح متاح.","没有可用的浏览器。"],
"tap_sync": ["Tap to sync now","Tik om nu te synchroniseren","Tippen, um jetzt zu synchronisieren","Touchez pour synchroniser maintenant","Toca para sincronizar ahora","Tocca per sincronizzare ora","Toca para sincronizar agora","Şimdi senkronize etmek için dokun","Dotknij, aby zsynchronizować teraz","اضغط للمزامنة الآن","轻点立即同步"],
"face_unavailable": ["Not available on this device","Niet beschikbaar op dit toestel","Auf diesem Gerät nicht verfügbar","Indisponible sur cet appareil","No disponible en este dispositivo","Non disponibile su questo dispositivo","Indisponível neste dispositivo","Bu cihazda kullanılamıyor","Niedostępne na tym urządzeniu","غير متاح على هذا الجهاز","此设备不支持"],
"faceid_usage": ["Use Face ID to unlock BingrTrack.","Gebruik Face ID om BingrTrack te ontgrendelen.","Verwende Face ID, um BingrTrack zu entsperren.","Utilisez Face ID pour déverrouiller BingrTrack.","Usa Face ID para desbloquear BingrTrack.","Usa Face ID per sbloccare BingrTrack.","Usa o Face ID para desbloquear o BingrTrack.","BingrTrack’in kilidini açmak için Face ID’yi kullan.","Użyj Face ID, aby odblokować BingrTrack.","استخدم Face ID لفتح قفل BingrTrack.","使用面容 ID 解锁 BingrTrack。"],
"face_id": ["Face ID"]*11,
"app_name": ["BingrTrack"]*11,
"sync_pending": ["Waiting: %d","Wachten: %d","Wartend: %d","En attente : %d","En espera: %d","In attesa: %d","Em espera: %d","Bekleyen: %d","Oczekuje: %d","قيد الانتظار: %d","待同步：%d"],
}
W2 = lambda k: W[k]
# Android-naam -> (bron, sleutel). bron "w" = webtabel, "n" = NEW
ANDROID = [
("app_name","n","app_name"),("tab_today","w","today"),("tab_calendar","w","agenda"),("tab_discover","w","discover"),("tab_lists","w","lists"),("tab_settings","w","settings"),
("profile_menu","w","profileMenu"),("menu_switch_profile","w","switchProfile"),("menu_manage_profiles","w","manageProfiles"),("menu_settings","w","settings"),("menu_account","w","accountMenu"),
("menu_support","w","support"),("menu_sign_out","w","logOut"),("sign_out_title","n","sign_out_title"),("cancel","w","cancel"),("back","w","back"),
("row_account","w","account"),("row_trakt","w","trakt"),("row_sync","w","sync"),("row_support","w","support"),("row_version","w","version"),("row_privacy","w","privacy"),("row_whats_new","w","whatsNew"),("row_profile","n","row_profile"),
("status_connected","w","connected"),("status_signed_out","n","status_signed_out"),("trakt_checking","n","trakt_checking"),("trakt_not_linked","n","trakt_not_linked"),("trakt_unavailable","n","trakt_unavailable"),
("trakt_linked","w","linked"),("trakt_via_bingr","n","trakt_via_bingr"),
("sync_never","w","never"),("sync_just_now","w","justNow"),("sync_pending","n","sync_pending"),("sync_error","n","sync_error"),("account_manage","n","account_manage"),("section_discover","w","discover"),
("more_apps_title","w","moreApps"),("more_apps_subtitle","w","moreAppsSub"),("more_apps_view","w","view"),("offline_title","n","offline_title"),("offline_body","n","offline_body"),("retry","w","retry"),("no_browser","n","no_browser"),
]
# Apple: (Nederlandse sleutel in Localizable.xcstrings) -> (bron, sleutel); %lld voor aantallen
APPLE = [
("Vandaag","w","today"),("Agenda","w","agenda"),("Ontdekken","w","discover"),("Lijsten","w","lists"),("Instellingen","w","settings"),
("Profiel wisselen","w","switchProfile"),("Profielen beheren","w","manageProfiles"),("Account","w","accountMenu"),("Support","w","support"),("Uitloggen","w","logOut"),
("Profielmenu","w","profileMenu"),("Uitloggen bij Bingr op dit toestel?","n","sign_out_title"),("Annuleren","w","cancel"),("Bingr-account","w","account"),("Verbonden","w","connected"),
("Niet ingelogd","n","status_signed_out"),("Trakt","w","trakt"),("Controleren…","n","trakt_checking"),("Niet gekoppeld, tik om te koppelen","n","trakt_not_linked"),("Niet beschikbaar","n","trakt_unavailable"),
("Gekoppeld","w","linked"),("Gekoppeld (eigen login)","n","trakt_via_bingr"),
("Face ID","n","face_id"),("Niet beschikbaar op dit toestel","n","face_unavailable"),("Synchronisatie","w","sync"),
("Tik om nu te synchroniseren","n","tap_sync"),("%lld wachten","n","sync_pending"),("Fout","n","sync_error"),("Zojuist","w","justNow"),("Nog niet","w","never"),("Versie","w","version"),("Privacyverklaring","w","privacy"),("Wat is nieuw","w","whatsNew"),
("Profiel","n","row_profile"),("Account beheren op bingr.online","n","account_manage"),("Meer apps van de ontwikkelaar","w","moreApps"),("Apps voor iPhone, iPad, Apple TV en Homey","w","moreAppsSub"),("Bekijk","w","view"),
]
INFOPLIST = [("CFBundleDisplayName","n","app_name"),("NSFaceIDUsageDescription","n","faceid_usage")]
LANGS = ["en","nl","de","fr","es","it","pt","tr","pl","ar","zh-Hans"]

def value(src, key, i, apple=False):
    v = NEW[key][i] if src == "n" else W[key][i]
    return v.replace("%d", "%lld") if apple else v
