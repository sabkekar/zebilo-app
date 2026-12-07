import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const androidDir = path.join(rootDir, 'android');

if (!fs.existsSync(androidDir)) {
  console.error('Android platform directory not found. Run `npx cap add android` first.');
  process.exit(1);
}

// 1. Patch AndroidManifest.xml with RECEIVE_SMS, Location permissions, and optional telephony hardware
const manifestPath = path.join(androidDir, 'app', 'src', 'main', 'AndroidManifest.xml');
if (!fs.existsSync(manifestPath)) {
  console.error('AndroidManifest.xml not found at:', manifestPath);
  process.exit(1);
}

let manifest = fs.readFileSync(manifestPath, 'utf-8');

const manifestEntries = [
  {
    check: 'android.hardware.telephony',
    xml: '    <uses-feature android:name="android.hardware.telephony" android:required="false" />',
  },
  {
    check: 'android.permission.RECEIVE_SMS',
    xml: '    <uses-permission android:name="android.permission.RECEIVE_SMS" />',
  },
  {
    check: 'android.permission.ACCESS_FINE_LOCATION',
    xml: '    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />',
  },
  {
    check: 'android.permission.ACCESS_COARSE_LOCATION',
    xml: '    <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />',
  },
  {
    check: 'android.permission.POST_NOTIFICATIONS',
    xml: '    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />',
  },
];

const missingManifestLines = manifestEntries
  .filter((entry) => !manifest.includes(entry.check))
  .map((entry) => entry.xml);

let manifestUpdated = false;
if (missingManifestLines.length > 0) {
  manifest = manifest.replace(
    '</manifest>',
    `\n${missingManifestLines.join('\n')}\n</manifest>`
  );
  manifestUpdated = true;
}

if (!manifest.includes('com.google.firebase.messaging.default_notification_channel_id')) {
  manifest = manifest.replace(
    '</application>',
    `        <meta-data\n            android:name="com.google.firebase.messaging.default_notification_channel_id"\n            android:value="zabilo_general_notifications" />\n    </application>`
  );
  manifestUpdated = true;
}

if (!manifest.includes('ZABILO_OPEN_CONTENT')) {
  manifest = manifest.replace(
    '</activity>',
    `            <intent-filter>\n                <action android:name="ZABILO_OPEN_CONTENT" />\n                <category android:name="android.intent.category.DEFAULT" />\n            </intent-filter>\n        </activity>`
  );
  manifestUpdated = true;
}

if (manifestUpdated) {
  fs.writeFileSync(manifestPath, manifest, 'utf-8');
  console.log('Updated AndroidManifest.xml with SMS, location, POST_NOTIFICATIONS, and FCM channel/click_action.');
}

// 1b. Copy optional google-services.json from repo root into android/app/
const rootGoogleServices = path.join(rootDir, 'google-services.json');
const appGoogleServices = path.join(androidDir, 'app', 'google-services.json');
if (fs.existsSync(rootGoogleServices)) {
  fs.copyFileSync(rootGoogleServices, appGoogleServices);
  console.log('Copied google-services.json into android/app/google-services.json.');
}

// 2. Patch android/app/build.gradle with Google Play Services Auth API Phone (SMS User Consent fallback)
const appGradlePath = path.join(androidDir, 'app', 'build.gradle');
if (fs.existsSync(appGradlePath)) {
  let gradle = fs.readFileSync(appGradlePath, 'utf-8');
  const smsConsentDep = "    implementation 'com.google.android.gms:play-services-auth-api-phone:18.1.0'";
  if (!gradle.includes('play-services-auth-api-phone')) {
    gradle = gradle.replace(
      /dependencies\s*\{/,
      `dependencies {\n${smsConsentDep}`
    );
    fs.writeFileSync(appGradlePath, gradle, 'utf-8');
    console.log('Updated app/build.gradle with play-services-auth-api-phone.');
  }
}

// 2b. Install custom Zabilo launcher icons (legacy, round, and Android adaptive icons)
const resDir = path.join(androidDir, 'app', 'src', 'main', 'res');
const iconAssetsDir = path.join(rootDir, 'scripts', 'android-icons');
const densities = ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi'];

if (fs.existsSync(iconAssetsDir)) {
  for (const density of densities) {
    const mipmapDir = path.join(resDir, `mipmap-${density}`);
    fs.mkdirSync(mipmapDir, { recursive: true });
    fs.copyFileSync(
      path.join(iconAssetsDir, `${density}-launcher.png`),
      path.join(mipmapDir, 'ic_launcher.png')
    );
    fs.copyFileSync(
      path.join(iconAssetsDir, `${density}-round.png`),
      path.join(mipmapDir, 'ic_launcher_round.png')
    );
    fs.copyFileSync(
      path.join(iconAssetsDir, `${density}-foreground.png`),
      path.join(mipmapDir, 'ic_launcher_foreground.png')
    );
  }

  const valuesDir = path.join(resDir, 'values');
  fs.mkdirSync(valuesDir, { recursive: true });
  fs.writeFileSync(
    path.join(valuesDir, 'ic_launcher_background.xml'),
    `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#FFFFFF</color>\n</resources>\n`,
    'utf-8'
  );

  const anydpiDir = path.join(resDir, 'mipmap-anydpi-v26');
  fs.mkdirSync(anydpiDir, { recursive: true });
  const adaptiveXml = `<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n    <background android:drawable="@color/ic_launcher_background"/>\n    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n</adaptive-icon>\n`;
  fs.writeFileSync(path.join(anydpiDir, 'ic_launcher.xml'), adaptiveXml, 'utf-8');
  fs.writeFileSync(path.join(anydpiDir, 'ic_launcher_round.xml'), adaptiveXml, 'utf-8');
  console.log('Installed custom Zabilo Android launcher & adaptive icons.');
}

// 3. Write MainActivity.java with Java 21 SMS OTP autofill bridge, location runtime permission helper, and light status bar
const mainActivityDir = path.join(
  androidDir,
  'app',
  'src',
  'main',
  'java',
  'ir',
  'zabilo',
  'shop'
);
fs.mkdirSync(mainActivityDir, { recursive: true });
const mainActivityPath = path.join(mainActivityDir, 'MainActivity.java');

const mainActivityJava = `package ir.zabilo.shop;

import android.Manifest;
import android.app.Activity;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.provider.Telephony;
import android.speech.RecognizerIntent;
import android.telephony.SmsMessage;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import com.google.android.gms.auth.api.phone.SmsRetriever;
import com.google.android.gms.common.api.CommonStatusCodes;
import com.google.android.gms.common.api.Status;
import java.util.ArrayList;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    private static final int REQ_SMS_PERMISSION = 4101;
    private static final int REQ_LOCATION_PERMISSION = 4102;
    private static final int REQ_POST_NOTIFICATIONS = 4103;
    private static final String PUSH_CHANNEL_ID = "zabilo_general_notifications";
    private static final String AUTH_PREFS_NAME = "zabilo_secure_auth";
    private static final String AUTH_SESSION_KEY = "session_v1";
    private static final Pattern OTP_PATTERN = Pattern.compile("(?<!\\\\d)(\\\\d{6})(?!\\\\d)");

    private BroadcastReceiver directSmsReceiver;
    private BroadcastReceiver consentSmsReceiver;
    private boolean directReceiverRegistered = false;
    private boolean consentReceiverRegistered = false;
    private String pendingPushLaunchJson = "";

    private final ActivityResultLauncher<Intent> smsConsentLauncher =
        registerForActivityResult(
            new ActivityResultContracts.StartActivityForResult(),
            result -> {
                if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
                    String message = result.getData().getStringExtra(SmsRetriever.EXTRA_SMS_MESSAGE);
                    dispatchOtpFromText(message);
                }
            }
        );

    private final ActivityResultLauncher<Intent> voiceSearchLauncher =
        registerForActivityResult(
            new ActivityResultContracts.StartActivityForResult(),
            result -> {
                if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
                    ArrayList<String> matches =
                        result.getData().getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
                    String spoken = (matches != null && !matches.isEmpty() && matches.get(0) != null)
                        ? matches.get(0).trim()
                        : "";
                    dispatchVoiceResult(spoken, "");
                } else {
                    dispatchVoiceResult("", "cancelled");
                }
            }
        );

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        try {
            getWindow().setStatusBarColor(Color.parseColor("#F6FAF7"));
            WindowInsetsControllerCompat insetsController =
                new WindowInsetsControllerCompat(getWindow(), getWindow().getDecorView());
            insetsController.setAppearanceLightStatusBars(true);
        } catch (Exception ignored) {
            // Non-fatal styling guard
        }

        ensurePushNotificationChannel();
        capturePushIntent(getIntent(), false);

        if (this.bridge != null && this.bridge.getWebView() != null) {
            this.bridge.getWebView().addJavascriptInterface(new ZabiloNativeBridge(), "ZabiloNativeSms");
            this.bridge.getWebView().addJavascriptInterface(new ZabiloNativeStorageBridge(), "ZabiloNativeStorage");
            this.bridge.getWebView().addJavascriptInterface(new ZabiloNativePushBridge(), "ZabiloNativePush");
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        capturePushIntent(intent, true);
    }

    @Override
    public void onDestroy() {
        stopSmsListeners();
        super.onDestroy();
    }

    private void ensurePushNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            try {
                NotificationManager manager = getSystemService(NotificationManager.class);
                if (manager != null) {
                    NotificationChannel channel = new NotificationChannel(
                        PUSH_CHANNEL_ID,
                        "اعلان‌ها و سفارش‌های زبیلو",
                        NotificationManager.IMPORTANCE_HIGH
                    );
                    channel.setDescription("اطلاع‌رسانی وضعیت سفارش‌ها، تخفیف‌ها و محصولات جدید");
                    channel.enableVibration(true);
                    manager.createNotificationChannel(channel);
                }
            } catch (Exception ignored) {
                // Ignore if notification service unavailable
            }
        }
    }

    private void capturePushIntent(Intent intent, boolean dispatchImmediately) {
        if (intent == null) return;
        Bundle extras = intent.getExtras();
        if (extras == null) return;

        String action = intent.getAction();
        boolean isPushAction = "ZABILO_OPEN_CONTENT".equals(action)
            || extras.containsKey("notification_id")
            || extras.containsKey("type")
            || extras.containsKey("target_id")
            || extras.containsKey("google.message_id");
        if (!isPushAction) return;

        try {
            JSONObject payload = new JSONObject();
            String[] keys = { "notification_id", "type", "target_id", "url", "title", "body", "image" };
            for (String key : keys) {
                Object val = extras.get(key);
                if (val != null) {
                    payload.put(key, String.valueOf(val));
                }
            }
            if (payload.length() == 0) return;
            String json = payload.toString();
            pendingPushLaunchJson = json;
            if (dispatchImmediately && this.bridge != null && this.bridge.getWebView() != null) {
                WebView webView = this.bridge.getWebView();
                String js = "window.dispatchEvent(new CustomEvent('zabilo-push-action',{detail:"
                    + json
                    + "}));";
                webView.post(() -> webView.evaluateJavascript(js, null));
            }
        } catch (Exception ignored) {
            // Ignore malformed intent extras
        }
    }

    private void requestPostNotificationPermission() {
        if (Build.VERSION.SDK_INT >= 33) {
            runOnUiThread(() -> {
                if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) {
                    ActivityCompat.requestPermissions(
                        this,
                        new String[] { Manifest.permission.POST_NOTIFICATIONS },
                        REQ_POST_NOTIFICATIONS
                    );
                }
            });
        }
    }

    private void startSmsListeners() {
        runOnUiThread(() -> {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECEIVE_SMS)
                != PackageManager.PERMISSION_GRANTED) {
                ActivityCompat.requestPermissions(
                    this,
                    new String[] { Manifest.permission.RECEIVE_SMS },
                    REQ_SMS_PERMISSION
                );
            }

            if (!directReceiverRegistered) {
                directSmsReceiver = new BroadcastReceiver() {
                    @Override
                    public void onReceive(Context context, Intent intent) {
                        if (intent == null || !Telephony.Sms.Intents.SMS_RECEIVED_ACTION.equals(intent.getAction())) {
                            return;
                        }
                        SmsMessage[] messages = Telephony.Sms.Intents.getMessagesFromIntent(intent);
                        if (messages == null) return;
                        StringBuilder body = new StringBuilder();
                        for (SmsMessage msg : messages) {
                            if (msg != null && msg.getMessageBody() != null) {
                                body.append(msg.getMessageBody()).append(' ');
                            }
                        }
                        dispatchOtpFromText(body.toString());
                    }
                };

                try {
                    IntentFilter smsFilter = new IntentFilter(Telephony.Sms.Intents.SMS_RECEIVED_ACTION);
                    smsFilter.setPriority(999);
                    ContextCompat.registerReceiver(
                        this,
                        directSmsReceiver,
                        smsFilter,
                        ContextCompat.RECEIVER_EXPORTED
                    );
                    directReceiverRegistered = true;
                } catch (Exception ignored) {
                    directReceiverRegistered = false;
                }
            }

            if (!consentReceiverRegistered) {
                consentSmsReceiver = new BroadcastReceiver() {
                    @Override
                    public void onReceive(Context context, Intent intent) {
                        if (intent == null || !SmsRetriever.SMS_RETRIEVED_ACTION.equals(intent.getAction())) {
                            return;
                        }
                        Bundle extras = intent.getExtras();
                        if (extras == null) return;
                        Object rawStatus = extras.get(SmsRetriever.EXTRA_STATUS);
                        if (!(rawStatus instanceof Status)) return;
                        Status status = (Status) rawStatus;
                        if (status.getStatusCode() == CommonStatusCodes.SUCCESS) {
                            Intent consentIntent;
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                                consentIntent = extras.getParcelable(SmsRetriever.EXTRA_CONSENT_INTENT, Intent.class);
                            } else {
                                @SuppressWarnings("deprecation")
                                Intent legacyIntent = extras.getParcelable(SmsRetriever.EXTRA_CONSENT_INTENT);
                                consentIntent = legacyIntent;
                            }
                            if (consentIntent != null) {
                                try {
                                    smsConsentLauncher.launch(consentIntent);
                                } catch (Exception ignored) {
                                    // Ignore if activity state cannot launch consent UI
                                }
                            }
                        }
                    }
                };

                try {
                    IntentFilter consentFilter = new IntentFilter(SmsRetriever.SMS_RETRIEVED_ACTION);
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                        registerReceiver(
                            consentSmsReceiver,
                            consentFilter,
                            SmsRetriever.SEND_PERMISSION,
                            null,
                            Context.RECEIVER_EXPORTED
                        );
                    } else {
                        registerReceiver(
                            consentSmsReceiver,
                            consentFilter,
                            SmsRetriever.SEND_PERMISSION,
                            null
                        );
                    }
                    consentReceiverRegistered = true;
                } catch (Exception ignored) {
                    consentReceiverRegistered = false;
                }
            }

            try {
                SmsRetriever.getClient(this).startSmsUserConsent(null);
            } catch (Exception ignored) {
                // Ignore if Play Services unavailable
            }
        });
    }

    private void stopSmsListeners() {
        runOnUiThread(() -> {
            if (directReceiverRegistered && directSmsReceiver != null) {
                try {
                    unregisterReceiver(directSmsReceiver);
                } catch (Exception ignored) {
                    // Already unregistered
                }
                directReceiverRegistered = false;
            }
            if (consentReceiverRegistered && consentSmsReceiver != null) {
                try {
                    unregisterReceiver(consentSmsReceiver);
                } catch (Exception ignored) {
                    // Already unregistered
                }
                consentReceiverRegistered = false;
            }
        });
    }

    private void requestLocationPermissions() {
        runOnUiThread(() -> {
            boolean fineGranted =
                ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION)
                == PackageManager.PERMISSION_GRANTED;
            boolean coarseGranted =
                ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION)
                == PackageManager.PERMISSION_GRANTED;

            if (!fineGranted && !coarseGranted) {
                ActivityCompat.requestPermissions(
                    this,
                    new String[] {
                        Manifest.permission.ACCESS_FINE_LOCATION,
                        Manifest.permission.ACCESS_COARSE_LOCATION
                    },
                    REQ_LOCATION_PERMISSION
                );
            }
        });
    }

    private void launchVoiceSearch() {
        runOnUiThread(() -> {
            try {
                Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "fa-IR");
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, "fa-IR");
                intent.putExtra(RecognizerIntent.EXTRA_PROMPT, "نام محصول مورد نظر را بگویید...");
                voiceSearchLauncher.launch(intent);
            } catch (Exception e) {
                dispatchVoiceResult("", "unavailable");
            }
        });
    }

    private void launchNativeShare(String title, String text, String url) {
        runOnUiThread(() -> {
            try {
                StringBuilder body = new StringBuilder();
                if (text != null && !text.trim().isEmpty()) {
                    body.append(text.trim());
                }
                if (url != null && !url.trim().isEmpty()) {
                    if (body.length() > 0) body.append("\\n");
                    body.append(url.trim());
                }
                Intent sendIntent = new Intent(Intent.ACTION_SEND);
                sendIntent.setType("text/plain");
                if (title != null && !title.trim().isEmpty()) {
                    sendIntent.putExtra(Intent.EXTRA_SUBJECT, title.trim());
                }
                sendIntent.putExtra(Intent.EXTRA_TEXT, body.toString());
                Intent chooser = Intent.createChooser(sendIntent, "اشتراک‌گذاری با دوستان");
                startActivity(chooser);
            } catch (Exception ignored) {
                // Handled by JS fallback modal if native chooser unavailable
            }
        });
    }

    private void dispatchVoiceResult(String text, String error) {
        if (this.bridge == null || this.bridge.getWebView() == null) {
            return;
        }
        WebView webView = this.bridge.getWebView();
        String quotedText = JSONObject.quote(text != null ? text : "");
        String quotedError = JSONObject.quote(error != null ? error : "");
        String js = "window.dispatchEvent(new CustomEvent('zabilo-voice-search',{detail:{text:"
            + quotedText
            + ",error:"
            + quotedError
            + "}}));";
        webView.post(() -> webView.evaluateJavascript(js, null));
    }

    private void dispatchOtpFromText(String rawText) {
        String code = extractOtpCode(rawText);
        if (code.length() != 6 || !code.matches("\\\\d{6}")) {
            return;
        }
        if (this.bridge == null || this.bridge.getWebView() == null) {
            return;
        }
        WebView webView = this.bridge.getWebView();
        String js = "window.dispatchEvent(new CustomEvent('zabilo-sms-otp',{detail:{code:"
            + JSONObject.quote(code)
            + "}}));";
        webView.post(() -> webView.evaluateJavascript(js, null));
    }

    private static String extractOtpCode(String raw) {
        if (raw == null || raw.isEmpty()) return "";
        StringBuilder normalized = new StringBuilder(raw.length());
        for (int i = 0; i < raw.length(); i++) {
            char ch = raw.charAt(i);
            if (ch >= '\\u06F0' && ch <= '\\u06F9') {
                normalized.append((char) ('0' + (ch - '\\u06F0')));
            } else if (ch >= '\\u0660' && ch <= '\\u0669') {
                normalized.append((char) ('0' + (ch - '\\u0660')));
            } else {
                normalized.append(ch);
            }
        }
        Matcher matcher = OTP_PATTERN.matcher(normalized.toString());
        if (matcher.find()) {
            return matcher.group(1);
        }
        return "";
    }

    private final class ZabiloNativeStorageBridge {
        @JavascriptInterface
        public boolean saveAuthSession(String json) {
            if (json == null || json.isEmpty()) return false;
            SharedPreferences prefs = getSharedPreferences(AUTH_PREFS_NAME, Context.MODE_PRIVATE);
            return prefs.edit().putString(AUTH_SESSION_KEY, json).commit();
        }

        @JavascriptInterface
        public String loadAuthSession() {
            SharedPreferences prefs = getSharedPreferences(AUTH_PREFS_NAME, Context.MODE_PRIVATE);
            String val = prefs.getString(AUTH_SESSION_KEY, "");
            return val != null ? val : "";
        }

        @JavascriptInterface
        public boolean clearAuthSession() {
            SharedPreferences prefs = getSharedPreferences(AUTH_PREFS_NAME, Context.MODE_PRIVATE);
            return prefs.edit().remove(AUTH_SESSION_KEY).commit();
        }
    }

    private final class ZabiloNativeBridge {
        @JavascriptInterface
        public void startListening() {
            startSmsListeners();
        }

        @JavascriptInterface
        public void stopListening() {
            stopSmsListeners();
        }

        @JavascriptInterface
        public void requestLocationPermission() {
            requestLocationPermissions();
        }

        @JavascriptInterface
        public void startVoiceSearch() {
            launchVoiceSearch();
        }

        @JavascriptInterface
        public boolean shareText(String title, String text, String url) {
            if ((text == null || text.trim().isEmpty()) && (url == null || url.trim().isEmpty())) {
                return false;
            }
            launchNativeShare(title, text, url);
            return true;
        }
    }
    private final class ZabiloNativePushBridge {
        @JavascriptInterface
        public boolean hasFirebaseConfigured() {
            int resId = getResources().getIdentifier("google_app_id", "string", getPackageName());
            return resId != 0;
        }

        @JavascriptInterface
        public String consumePendingPushLaunch() {
            String copy = pendingPushLaunchJson != null ? pendingPushLaunchJson : "";
            pendingPushLaunchJson = "";
            return copy;
        }

        @JavascriptInterface
        public void requestNotificationPermission() {
            requestPostNotificationPermission();
        }

        @JavascriptInterface
        public boolean showLocalNotification(String title, String body, String dataJson) {
            try {
                ensurePushNotificationChannel();
                Intent tapIntent = new Intent(MainActivity.this, MainActivity.class);
                tapIntent.setAction("ZABILO_OPEN_CONTENT");
                tapIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                if (dataJson != null && !dataJson.trim().isEmpty()) {
                    JSONObject obj = new JSONObject(dataJson);
                    String[] keys = { "notification_id", "type", "target_id", "url", "title", "body", "image" };
                    for (String key : keys) {
                        if (obj.has(key) && !obj.isNull(key)) {
                            tapIntent.putExtra(key, obj.optString(key, ""));
                        }
                    }
                }
                int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
                PendingIntent pi = PendingIntent.getActivity(
                    MainActivity.this,
                    (int) (System.currentTimeMillis() & 0xffff),
                    tapIntent,
                    flags
                );
                NotificationCompat.Builder builder = new NotificationCompat.Builder(MainActivity.this, PUSH_CHANNEL_ID)
                    .setSmallIcon(getApplicationInfo().icon)
                    .setContentTitle(title != null && !title.isEmpty() ? title : "زبیلو")
                    .setContentText(body != null ? body : "")
                    .setAutoCancel(true)
                    .setPriority(NotificationCompat.PRIORITY_HIGH)
                    .setContentIntent(pi);
                NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                if (manager != null) {
                    manager.notify((int) (System.currentTimeMillis() & 0xffff), builder.build());
                    return true;
                }
            } catch (Exception ignored) {
                return false;
            }
            return false;
        }
    }
}
`;

fs.writeFileSync(mainActivityPath, mainActivityJava, 'utf-8');
console.log('Configured MainActivity.java with persistent SharedPreferences auth, native share, voice search, SMS OTP autofill, push notifications, and status bar contrast.');
