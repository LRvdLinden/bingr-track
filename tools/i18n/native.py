# Bingr Track: teksten van de native schillen (iOS en Android). Volgorde: en, nl, de, fr, es, it, pt, tr, pl, ar, zh-Hans.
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
"trakt_link": ["Link","Koppelen","Verbinden","Associer","Vincular","Collega","Associar","Bağla","Połącz","ربط","关联"],
"trakt_unavailable": ["Unavailable","Niet beschikbaar","Nicht verfügbar","Indisponible","No disponible","Non disponibile","Indisponível","Kullanılamıyor","Niedostępne","غير متاح","不可用"],
"trakt_relink": ["Link again","Opnieuw koppelen","Erneut verbinden","Associer à nouveau","Vincular de nuevo","Ricollega","Associar novamente","Yeniden bağla","Połącz ponownie","إعادة الربط","重新关联"],
"trakt_via_bingr": ["Linked via Bingr","Via Bingr gekoppeld","Über Bingr verbunden","Associé via Bingr","Vinculado mediante Bingr","Collegato tramite Bingr","Associado através do Bingr","Bingr üzerinden bağlı","Połączono przez Bingr","مرتبط عبر Bingr","已通过 Bingr 关联"],
"unlink_title": ["Unlink Trakt?","Trakt ontkoppelen?","Trakt trennen?","Dissocier Trakt ?","¿Desvincular Trakt?","Scollegare Trakt?","Desassociar o Trakt?","Trakt bağlantısı kaldırılsın mı?","Rozłączyć Trakt?","هل تريد إلغاء ربط Trakt؟","要取消关联 Trakt 吗？"],
"sync_error": ["Error","Fout","Fehler","Erreur","Error","Errore","Erro","Hata","Błąd","خطأ","错误"],
"account_manage": ["Manage account on bingr.online","Account beheren op bingr.online","Konto auf bingr.online verwalten","Gérer le compte sur bingr.online","Gestionar cuenta en bingr.online","Gestisci l’account su bingr.online","Gerir conta em bingr.online","Hesabı bingr.online’da yönet","Zarządzaj kontem na bingr.online","إدارة الحساب على bingr.online","在 bingr.online 管理账户"],
"offline_title": ["No connection","Geen verbinding","Keine Verbindung","Pas de connexion","Sin conexión","Nessuna connessione","Sem ligação","Bağlantı yok","Brak połączenia","لا يوجد اتصال","无网络连接"],
"offline_body": ["Bingr Track needs an internet connection to show your lists and calendar.","Bingr Track heeft een internetverbinding nodig om je lijsten en agenda te tonen.","Bingr Track benötigt eine Internetverbindung, um deine Listen und deinen Kalender anzuzeigen.","Bingr Track a besoin d’une connexion Internet pour afficher vos listes et votre agenda.","Bingr Track necesita conexión a internet para mostrar tus listas y tu agenda.","Bingr Track richiede una connessione a internet per mostrare le tue liste e l’agenda.","O Bingr Track precisa de ligação à internet para mostrar as tuas listas e agenda.","Bingr Track’in listelerini ve ajandanı göstermesi için internet bağlantısı gerekir.","Bingr Track potrzebuje połączenia z internetem, aby pokazać twoje listy i kalendarz.","يحتاج Bingr Track إلى اتصال بالإنترنت لعرض قوائمك وتقويمك.","Bingr Track 需要网络连接才能显示你的列表和日历。"],
"no_browser": ["No browser available.","Geen browser beschikbaar.","Kein Browser verfügbar.","Aucun navigateur disponible.","No hay navegador disponible.","Nessun browser disponibile.","Nenhum navegador disponível.","Kullanılabilir tarayıcı yok.","Brak dostępnej przeglądarki.","لا يوجد متصفح متاح.","没有可用的浏览器。"],
"tap_sync": ["Tap to sync now","Tik om nu te synchroniseren","Tippen, um jetzt zu synchronisieren","Touchez pour synchroniser maintenant","Toca para sincronizar ahora","Tocca per sincronizzare ora","Toca para sincronizar agora","Şimdi senkronize etmek için dokun","Dotknij, aby zsynchronizować teraz","اضغط للمزامنة الآن","轻点立即同步"],
"tap_unlink": ["Tap to disconnect Trakt","Tik om Trakt te ontkoppelen","Tippen, um Trakt zu trennen","Touchez pour dissocier Trakt","Toca para desvincular Trakt","Tocca per scollegare Trakt","Toca para desassociar o Trakt","Trakt bağlantısını kaldırmak için dokun","Dotknij, aby rozłączyć Trakt","اضغط لإلغاء ربط Trakt","轻点取消关联 Trakt"],
"tap_link": ["Tap to connect Trakt","Tik om Trakt te koppelen","Tippen, um Trakt zu verbinden","Touchez pour associer Trakt","Toca para vincular Trakt","Tocca per collegare Trakt","Toca para associar o Trakt","Trakt’ı bağlamak için dokun","Dotknij, aby połączyć Trakt","اضغط لربط Trakt","轻点关联 Trakt"],
"face_unavailable": ["Not available on this device","Niet beschikbaar op dit toestel","Auf diesem Gerät nicht verfügbar","Indisponible sur cet appareil","No disponible en este dispositivo","Non disponibile su questo dispositivo","Indisponível neste dispositivo","Bu cihazda kullanılamıyor","Niedostępne na tym urządzeniu","غير متاح على هذا الجهاز","此设备不支持"],
"faceid_usage": ["Use Face ID to unlock Bingr Track.","Gebruik Face ID om Bingr Track te ontgrendelen.","Verwende Face ID, um Bingr Track zu entsperren.","Utilisez Face ID pour déverrouiller Bingr Track.","Usa Face ID para desbloquear Bingr Track.","Usa Face ID per sbloccare Bingr Track.","Usa o Face ID para desbloquear o Bingr Track.","Bingr Track’in kilidini açmak için Face ID’yi kullan.","Użyj Face ID, aby odblokować Bingr Track.","استخدم Face ID لفتح قفل Bingr Track.","使用面容 ID 解锁 Bingr Track。"],
"face_id": ["Face ID"]*11,
"app_name": ["Bingr Track"]*11,
"sync_pending": ["Waiting: %d","Wachten: %d","Wartend: %d","En attente : %d","En espera: %d","In attesa: %d","Em espera: %d","Bekleyen: %d","Oczekuje: %d","قيد الانتظار: %d","待同步：%d"],
}
W2 = lambda k: W[k]
# Android-naam -> (bron, sleutel). bron "w" = webtabel, "n" = NEW
ANDROID = [
("app_name","n","app_name"),("tab_today","w","today"),("tab_calendar","w","agenda"),("tab_discover","w","discover"),("tab_lists","w","lists"),("tab_settings","w","settings"),
("profile_menu","w","profileMenu"),("menu_switch_profile","w","switchProfile"),("menu_manage_profiles","w","manageProfiles"),("menu_settings","w","settings"),("menu_account","w","accountMenu"),
("menu_support","w","support"),("menu_sign_out","w","logOut"),("sign_out_title","n","sign_out_title"),("cancel","w","cancel"),("back","w","back"),
("row_account","w","account"),("row_trakt","w","trakt"),("row_sync","w","sync"),("row_support","w","support"),("row_version","w","version"),("row_profile","n","row_profile"),
("status_connected","w","connected"),("status_signed_out","n","status_signed_out"),("trakt_checking","n","trakt_checking"),("trakt_link","n","trakt_link"),("trakt_unavailable","n","trakt_unavailable"),
("trakt_linked","w","linked"),("trakt_relink","n","trakt_relink"),("trakt_via_bingr","n","trakt_via_bingr"),("unlink_title","n","unlink_title"),("unlink","w","unlink"),
("sync_never","w","never"),("sync_just_now","w","justNow"),("sync_pending","n","sync_pending"),("sync_error","n","sync_error"),("account_manage","n","account_manage"),("section_discover","w","discover"),
("more_apps_title","w","moreApps"),("more_apps_subtitle","w","moreAppsSub"),("more_apps_view","w","view"),("offline_title","n","offline_title"),("offline_body","n","offline_body"),("retry","w","retry"),("no_browser","n","no_browser"),
]
# Apple: (Nederlandse sleutel in Localizable.xcstrings) -> (bron, sleutel); %lld voor aantallen
APPLE = [
("Vandaag","w","today"),("Agenda","w","agenda"),("Ontdekken","w","discover"),("Lijsten","w","lists"),("Instellingen","w","settings"),
("Profiel wisselen","w","switchProfile"),("Profielen beheren","w","manageProfiles"),("Account","w","accountMenu"),("Support","w","support"),("Uitloggen","w","logOut"),
("Profielmenu","w","profileMenu"),("Uitloggen bij Bingr op dit toestel?","n","sign_out_title"),("Annuleren","w","cancel"),("Bingr-account","w","account"),("Verbonden","w","connected"),
("Niet ingelogd","n","status_signed_out"),("Trakt","w","trakt"),("Controleren…","n","trakt_checking"),("Koppelen","n","trakt_link"),("Niet beschikbaar","n","trakt_unavailable"),
("Gekoppeld","w","linked"),("Opnieuw koppelen","n","trakt_relink"),("Via Bingr gekoppeld","n","trakt_via_bingr"),("Tik om Trakt te ontkoppelen","n","tap_unlink"),("Tik om Trakt te koppelen","n","tap_link"),
("Trakt ontkoppelen?","n","unlink_title"),("Ontkoppelen","w","unlink"),("Face ID","n","face_id"),("Niet beschikbaar op dit toestel","n","face_unavailable"),("Synchronisatie","w","sync"),
("Tik om nu te synchroniseren","n","tap_sync"),("%lld wachten","n","sync_pending"),("Fout","n","sync_error"),("Zojuist","w","justNow"),("Nog niet","w","never"),("Versie","w","version"),
("Profiel","n","row_profile"),("Account beheren op bingr.online","n","account_manage"),("Meer apps van de ontwikkelaar","w","moreApps"),("Apps voor iPhone, iPad, Apple TV en Homey","w","moreAppsSub"),("Bekijk","w","view"),
]
INFOPLIST = [("CFBundleDisplayName","n","app_name"),("NSFaceIDUsageDescription","n","faceid_usage")]
LANGS = ["en","nl","de","fr","es","it","pt","tr","pl","ar","zh-Hans"]

def value(src, key, i, apple=False):
    v = NEW[key][i] if src == "n" else W[key][i]
    return v.replace("%d", "%lld") if apple else v
