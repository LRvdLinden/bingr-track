package nl.lrvdlinden.bingrtrack;

import android.app.Activity;
import android.net.Uri;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.browser.customtabs.CustomTabsIntent;
import org.json.JSONObject;
import org.json.JSONTokener;
import java.io.InputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Arrays;
import java.util.Iterator;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;
import javax.net.ssl.HttpsURLConnection;

/**
 * De bestaande Track-brug (window.TrackNative) voor de webapp: netwerkverzoeken naar Bingr en Trakt,
 * pincontrole en de Trakt-kluis (Android Keystore). Alleen bereikbaar vanaf de vertrouwde pagina
 * (https://track.bingr.online); de aanroeper bepaalt dat via {@link Trust}.
 */
final class TrackBridge {
    interface Trust { boolean ok(); }

    private static final String[] OPEN_HOSTS = {
        "bingr.online", "track.bingr.online", "support.bingr.online", "www.imdb.com", "www.themoviedb.org"
    };

    private final Activity activity;
    private final WebView web;
    private final Trust trust;
    private final ExecutorService worker = Executors.newFixedThreadPool(3);

    TrackBridge(Activity activity, WebView web, Trust trust) {
        this.activity = activity;
        this.web = web;
        this.trust = trust;
    }

    void shutdown() { worker.shutdownNow(); }

    @JavascriptInterface public void send(String raw) {
        if (!trust.ok()) return;
        worker.execute(() -> {
            JSONObject reply = new JSONObject();
            int id;
            try {
                JSONObject message = new JSONObject(raw);
                id = message.getInt("id");
                try { reply.put("value", handle(message)); }
                catch (Exception badRequest) { reply.put("error", "De aanvraag kon niet worden uitgevoerd."); }
            } catch (Exception badMessage) { return; }
            final int replyId = id;
            activity.runOnUiThread(() -> {
                if (!activity.isDestroyed()) web.evaluateJavascript("window.reply(" + replyId + "," + reply + ")", null);
            });
        });
    }

    private Object handle(JSONObject message) throws Exception {
        switch (message.getString("action")) {
            case "config":
                return new JSONObject()
                    .put("url", activity.getString(R.string.bingr_url))
                    .put("key", activity.getString(R.string.bingr_key))
                    .put("trakt", activity.getString(R.string.trakt_id))
                    .put("prefs", readPrefs());
            case "setPref": return setPref(message.getString("key"), message.optString("value", ""));
            case "open": {
                Uri uri = Uri.parse(message.getString("url"));
                if (!"https".equals(uri.getScheme()) || uri.getHost() == null
                    || !(Arrays.asList(OPEN_HOSTS).contains(uri.getHost())
                        || ("trakt.tv".equals(uri.getHost()) && ("/auth/join".equals(uri.getPath()) || "/activate".equals(uri.getPath()))))) throw new IllegalArgumentException();
                activity.runOnUiThread(() -> openInCustomTab(activity, uri));
                return true;
            }
            case "verifyPIN": return verifyPin(message.getString("pin"), message.getJSONObject("hash"));
            case "readTraktSession":
            case "saveTraktSession":
            case "clearTraktSession": return TraktSessionVault.handle(activity, message);
            case "request": return request(message);
            default: throw new IllegalArgumentException();
        }
    }

    /**
     * Native voorkeuren (zelfde contract als iOS, zie docs/SHELL.md): alleen deze twee sleutels, als vangnet naast de
     * WebView-opslag. `config` geeft ze mee onder `prefs`; `setPref` zet of wist ze (lege waarde = wissen).
     */
    static final String PREFS = "track_prefs";
    static final String[] PREF_KEYS = {"track.onboarded", "track.bingr.profile"};

    private JSONObject readPrefs() throws Exception {
        android.content.SharedPreferences prefs = activity.getSharedPreferences(PREFS, android.content.Context.MODE_PRIVATE);
        JSONObject out = new JSONObject();
        for (String key : PREF_KEYS) {
            String value = prefs.getString(key, "");
            if (value != null && !value.isEmpty()) out.put(key, value);
        }
        return out;
    }

    private boolean setPref(String key, String value) {
        if (!Arrays.asList(PREF_KEYS).contains(key) || value == null || value.length() > 200) throw new IllegalArgumentException();
        android.content.SharedPreferences.Editor editor = activity.getSharedPreferences(PREFS, android.content.Context.MODE_PRIVATE).edit();
        if (value.isEmpty()) editor.remove(key); else editor.putString(key, value);
        editor.apply();
        return true;
    }

    /** Opent een https-adres in een Custom Tab (links naar bingr.online, IMDb en TMDB); zonder geschikte browser een melding. */
    static void openInCustomTab(Activity activity, Uri uri) {
        try {
            new CustomTabsIntent.Builder().build().launchUrl(activity, uri);
        } catch (android.content.ActivityNotFoundException error) {
            android.widget.Toast.makeText(activity, R.string.no_browser, android.widget.Toast.LENGTH_SHORT).show();
        }
    }

    private static String base64URL(byte[] value) {
        return Base64.encodeToString(value, Base64.URL_SAFE | Base64.NO_PADDING | Base64.NO_WRAP);
    }

    private static boolean verifyPin(String pin, JSONObject hash) throws Exception {
        int rounds = hash.getInt("iter");
        if (!pin.matches("[0-9]{4,8}") || !"pbkdf2-sha256".equals(hash.getString("alg"))
            || rounds < 10000 || rounds > 2000000) return false;
        byte[] salt = Base64.decode(hash.getString("salt"), Base64.DEFAULT);
        byte[] expected = Base64.decode(hash.getString("hash"), Base64.DEFAULT);
        if (salt.length != 16 || expected.length != 32) return false;
        PBEKeySpec spec = new PBEKeySpec(pin.toCharArray(), salt, rounds, 256);
        try {
            byte[] actual = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();
            return MessageDigest.isEqual(expected, actual);
        } finally { spec.clearPassword(); }
    }

    private JSONObject request(JSONObject message) throws Exception {
        URL url = new URL(message.getString("url"));
        String bingrHost = Uri.parse(activity.getString(R.string.bingr_url)).getHost();
        if (!"https".equals(url.getProtocol()) || !("api.trakt.tv".equals(url.getHost()) || "auth.trakt.tv".equals(url.getHost()) || url.getHost().equals(bingrHost)))
            throw new IllegalArgumentException();
        String method = message.getString("method");
        boolean stopCheckin = "DELETE".equals(method) && "api.trakt.tv".equals(url.getHost()) && "/checkin".equals(url.getPath());
        if ("auth.trakt.tv".equals(url.getHost()) && !"POST".equals(method)) throw new IllegalArgumentException();
        if (!"GET".equals(method) && !"POST".equals(method) && !stopCheckin) throw new IllegalArgumentException();
        boolean isAvatar = url.getHost().equals(bingrHost) && "GET".equals(method)
            && url.getPath().startsWith("/storage/v1/object/authenticated/avatars/") && url.getPath().endsWith(".jpg");
        HttpsURLConnection connection = (HttpsURLConnection) url.openConnection();
        try {
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(12000);
            connection.setReadTimeout(20000);
            connection.setRequestMethod(method);
            JSONObject headers = message.getJSONObject("headers");
            Iterator<String> names = headers.keys();
            while (names.hasNext()) {
                String name = names.next();
                connection.setRequestProperty(name, headers.getString(name));
            }
            if (!message.isNull("body")) {
                connection.setDoOutput(true);
                connection.setRequestProperty("Content-Type", "application/json");
                try (java.io.OutputStream output = connection.getOutputStream()) {
                    output.write(message.getJSONObject("body").toString().getBytes(StandardCharsets.UTF_8));
                }
            }
            int status = connection.getResponseCode();
            Object data = JSONObject.NULL;
            try (InputStream input = status < 400 ? connection.getInputStream() : connection.getErrorStream()) {
                if (input != null) {
                    java.io.ByteArrayOutputStream buffer = new java.io.ByteArrayOutputStream();
                    byte[] chunk = new byte[8192];
                    for (int count; (count = input.read(chunk)) != -1;) {
                        if (buffer.size() + count > 4 * 1024 * 1024) throw new java.io.IOException();
                        buffer.write(chunk, 0, count);
                    }
                    byte[] bytes = buffer.toByteArray();
                    if (isAvatar && status == 200) {
                        if (bytes.length >= 3 && bytes.length <= 1048576
                            && bytes[0] == (byte) 0xff && bytes[1] == (byte) 0xd8 && bytes[2] == (byte) 0xff) {
                            data = new JSONObject().put("jpeg", Base64.encodeToString(bytes, Base64.NO_WRAP));
                        }
                    } else if (bytes.length > 0) {
                        data = new JSONTokener(new String(bytes, StandardCharsets.UTF_8)).nextValue();
                    }
                }
            }
            // Alleen Retry-After gaat terug naar de web (rate limits van Trakt).
            JSONObject responseHeaders = new JSONObject();
            String retryAfter = connection.getHeaderField("Retry-After");
            if (retryAfter != null) responseHeaders.put("Retry-After", retryAfter);
            return new JSONObject().put("status", status).put("data", data).put("headers", responseHeaders);
        } finally { connection.disconnect(); }
    }
}
