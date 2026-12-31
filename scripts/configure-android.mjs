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

let manifestUpdated = false;
// Explicitly strip REQUEST_INSTALL_PACKAGES if present in a pre-existing AndroidManifest.xml (Myket policy compliance)
const cleanedManifest = manifest.replace(
  /^\s*<uses-permission[^>]*android:name="android\.permission\.REQUEST_INSTALL_PACKAGES"[^>]*\/>\s*\r?\n?/gm,
  ''
);
if (cleanedManifest !== manifest) {
  manifest = cleanedManifest;
  manifestUpdated = true;
}

const missingManifestLines = manifestEntries
  .filter((entry) => !manifest.includes(entry.check))
  .map((entry) => entry.xml);

if (missingManifestLines.length > 0) {
  manifest = manifest.replace(
    '</manifest>',
    `\n${missingManifestLines.join('\n')}\n</manifest>`
  );
  manifestUpdated = true;
}

if (!manifest.includes('ir.mservices.market')) {
  manifest = manifest.replace(
    '</manifest>',
    `    <queries>\n        <package android:name="ir.mservices.market" />\n        <intent>\n            <action android:name="android.intent.action.VIEW" />\n            <data android:scheme="myket" />\n        </intent>\n    </queries>\n</manifest>`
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

if (!manifest.includes('android:scheme="zebilo"')) {
  manifest = manifest.replace(
    '</activity>',
    `            <intent-filter>\n                <action android:name="android.intent.action.VIEW" />\n                <category android:name="android.intent.category.DEFAULT" />\n                <category android:name="android.intent.category.BROWSABLE" />\n                <data android:scheme="zebilo" android:host="payment-result" />\n            </intent-filter>\n        </activity>`
  );
  manifestUpdated = true;
}

if (manifestUpdated) {
  fs.writeFileSync(manifestPath, manifest, 'utf-8');
  console.log('Updated AndroidManifest.xml with SMS, location, POST_NOTIFICATIONS, Myket queries, and FCM channel/click_action (without REQUEST_INSTALL_PACKAGES).');
}

// 1b. Copy optional google-services.json from repo root into android/app/
const rootGoogleServices = path.join(rootDir, 'google-services.json');
const appGoogleServices = path.join(androidDir, 'app', 'google-services.json');
if (fs.existsSync(rootGoogleServices)) {
  fs.copyFileSync(rootGoogleServices, appGoogleServices);
  console.log('Copied google-services.json into android/app/google-services.json.');
}

// 1c. Ensure res/xml/file_paths.xml does not expose legacy APK self-update cache path
const xmlResDir = path.join(androidDir, 'app', 'src', 'main', 'res', 'xml');
const filePathsXml = path.join(xmlResDir, 'file_paths.xml');
fs.mkdirSync(xmlResDir, { recursive: true });
if (fs.existsSync(filePathsXml)) {
  const pathsContent = fs.readFileSync(filePathsXml, 'utf-8');
  const cleanedPaths = pathsContent.replace(
    /^\s*<cache-path[^>]*name="zabilo_updates"[^>]*\/>\s*\r?\n?/gm,
    ''
  );
  if (cleanedPaths !== pathsContent) {
    fs.writeFileSync(filePathsXml, cleanedPaths, 'utf-8');
    console.log('Removed legacy APK update cache path from res/xml/file_paths.xml.');
  }
}

// 2. Patch android/app/build.gradle with Google Play Services Auth API Phone and synced app version
let pkgVersion = '2.2.0';
try {
  const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf-8'));
  if (pkg?.version && /^\d+\.\d+\.\d+/.test(String(pkg.version))) {
    pkgVersion = String(pkg.version).trim();
  }
} catch {
  // Fallback to default version
}
const [vMaj, vMin, vPat] = pkgVersion.split('.').map((n) => Number.parseInt(n, 10) || 0);
const computedVersionCode = Math.max(1, vMaj * 10000 + vMin * 100 + vPat);

// 2b-pre. Write ProGuard keep rules for MainActivity and all @JavascriptInterface bridges
const proguardPath = path.join(androidDir, 'app', 'proguard-rules.pro');
const proguardKeepMarker = '# Zabilo JavascriptInterface keep rules';
const existingProguard = fs.existsSync(proguardPath) ? fs.readFileSync(proguardPath, 'utf-8') : '';
if (!existingProguard.includes(proguardKeepMarker)) {
  const zabiloProguardRules = `\n${proguardKeepMarker}\n-keep class ir.zabilo.shop.MainActivity { *; }\n-keep class ir.zabilo.shop.MainActivity$* { *; }\n-keepclassmembers class ir.zabilo.shop.MainActivity* {\n    @android.webkit.JavascriptInterface <methods>;\n}\n`;
  fs.writeFileSync(proguardPath, existingProguard + zabiloProguardRules, 'utf-8');
}

function findBlockRange(source, headerRegex, fromIndex = 0) {
  const slice = source.slice(fromIndex);
  const match = headerRegex.exec(slice);
  if (!match) return null;
  const start = fromIndex + match.index;
  const openBrace = source.indexOf('{', start);
  if (openBrace === -1) return null;
  let depth = 0;
  for (let i = openBrace; i < source.length; i++) {
    const ch = source[i];
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) {
        return { start, openBrace, end: i + 1 };
      }
    }
  }
  return null;
}

const appGradlePath = path.join(androidDir, 'app', 'build.gradle');
if (fs.existsSync(appGradlePath)) {
  let gradle = fs.readFileSync(appGradlePath, 'utf-8');
  let gradleChanged = false;
  const smsConsentDep = "    implementation 'com.google.android.gms:play-services-auth-api-phone:18.1.0'";
  if (!gradle.includes('play-services-auth-api-phone')) {
    gradle = gradle.replace(
      /dependencies\s*\{/,
      `dependencies {\n${smsConsentDep}`
    );
    gradleChanged = true;
  }

  if (!gradle.includes('ZABILO_KEYSTORE_PATH')) {
    const releaseBody = [
      'release {',
      '            debuggable false',
      '            minifyEnabled false',
      '            shrinkResources false',
      '            if (System.getenv("ZABILO_KEYSTORE_PATH")) {',
      '                signingConfig signingConfigs.release',
      '            }',
      "            proguardFiles getDefaultProguardFile('proguard-android.txt'), 'proguard-rules.pro'",
      '        }',
    ].join('\n');

    const buildTypesRange = findBlockRange(gradle, /\bbuildTypes\s*\{/);
    if (buildTypesRange) {
      const releaseRange = findBlockRange(gradle, /\brelease\s*\{/, buildTypesRange.openBrace);
      if (releaseRange && releaseRange.end <= buildTypesRange.end) {
        gradle = gradle.slice(0, releaseRange.start) + releaseBody + gradle.slice(releaseRange.end);
      } else {
        gradle =
          gradle.slice(0, buildTypesRange.openBrace + 1) +
          `\n        ${releaseBody}` +
          gradle.slice(buildTypesRange.openBrace + 1);
      }

      const updatedBuildTypesRange = findBlockRange(gradle, /\bbuildTypes\s*\{/);
      if (updatedBuildTypesRange && !findBlockRange(gradle, /\bsigningConfigs\s*\{/)) {
        const signingBlock = [
          'signingConfigs {',
          '        release {',
          '            def ksPath = System.getenv("ZABILO_KEYSTORE_PATH")',
          '            if (ksPath != null && !ksPath.trim().isEmpty()) {',
          '                storeFile file(ksPath)',
          '                storePassword System.getenv("ZABILO_KEYSTORE_PASSWORD")',
          '                keyAlias System.getenv("ZABILO_KEY_ALIAS")',
          '                keyPassword System.getenv("ZABILO_KEY_PASSWORD")',
          '            }',
          '        }',
          '    }',
          '    ',
        ].join('\n');
        gradle =
          gradle.slice(0, updatedBuildTypesRange.start) +
          signingBlock +
          gradle.slice(updatedBuildTypesRange.start);
      }
      gradleChanged = true;
    }
  }

  const updatedGradle = gradle
    .replace(/versionCode\s+\d+/, `versionCode ${computedVersionCode}`)
    .replace(/versionName\s+"[^"]*"/, `versionName "${pkgVersion}"`);
  if (updatedGradle !== gradle) {
    gradle = updatedGradle;
    gradleChanged = true;
  }
  if (gradleChanged) {
    fs.writeFileSync(appGradlePath, gradle, 'utf-8');
    console.log(`Updated app/build.gradle (version ${pkgVersion} / code ${computedVersionCode}, release signing configured).`);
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
    `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#05B20B</color>\n    <color name="zabilo_splash_bg">#189708</color>\n</resources>\n`,
    'utf-8'
  );

  const anydpiDir = path.join(resDir, 'mipmap-anydpi-v26');
  fs.mkdirSync(anydpiDir, { recursive: true });
  const adaptiveXml = `<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n    <background android:drawable="@color/ic_launcher_background"/>\n    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n</adaptive-icon>\n`;
  fs.writeFileSync(path.join(anydpiDir, 'ic_launcher.xml'), adaptiveXml, 'utf-8');
  fs.writeFileSync(path.join(anydpiDir, 'ic_launcher_round.xml'), adaptiveXml, 'utf-8');

  const drawableDir = path.join(resDir, 'drawable');
  fs.mkdirSync(drawableDir, { recursive: true });
  fs.writeFileSync(
    path.join(drawableDir, 'zabilo_launch_bg.xml'),
    `<?xml version="1.0" encoding="utf-8"?>\n<layer-list xmlns:android="http://schemas.android.com/apk/res/android">\n    <item android:drawable="@color/zabilo_splash_bg" />\n</layer-list>\n`,
    'utf-8'
  );
  fs.writeFileSync(
    path.join(drawableDir, 'zabilo_transparent_icon.xml'),
    `<?xml version="1.0" encoding="utf-8"?>\n<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">\n    <size android:width="1dp" android:height="1dp" />\n    <solid android:color="@android:color/transparent" />\n</shape>\n`,
    'utf-8'
  );

  // Remove any default static splash.png bitmaps created by Capacitor template so no static image flashes before ZabiloAnimatedSplash
  for (const resEntry of fs.readdirSync(resDir, { withFileTypes: true })) {
    if (!resEntry.isDirectory() || !resEntry.name.startsWith('drawable')) continue;
    for (const candidate of ['splash.png', 'splash.webp', 'splash.jpg']) {
      const candidatePath = path.join(resDir, resEntry.name, candidate);
      if (fs.existsSync(candidatePath)) {
        fs.unlinkSync(candidatePath);
      }
    }
  }

  const stylesXmlPath = path.join(valuesDir, 'styles.xml');
  if (fs.existsSync(stylesXmlPath)) {
    let stylesContent = fs.readFileSync(stylesXmlPath, 'utf-8');
    stylesContent = stylesContent.replace(/@drawable\/splash/g, '@drawable/zabilo_launch_bg');
    const injectThemeItems = (xml, styleName, items) => {
      const pattern = new RegExp(`(<style\\s+name="${styleName}"[^>]*>)([\\s\\S]*?)(<\\/style>)`);
      if (!pattern.test(xml)) return xml;
      return xml.replace(pattern, (_m, open, body, close) => {
        let nextBody = body;
        for (const [name, value] of items) {
          const itemRegex = new RegExp(`<item\\s+name="${name}"[^>]*>[\\s\\S]*?<\\/item>`);
          const line = `\n        <item name="${name}">${value}</item>`;
          if (itemRegex.test(nextBody)) {
            nextBody = nextBody.replace(itemRegex, `<item name="${name}">${value}</item>`);
          } else {
            nextBody += line;
          }
        }
        return `${open}${nextBody}\n    ${close}`;
      });
    };
    const greenThemeItems = [
      ['android:windowBackground', '@color/zabilo_splash_bg'],
      ['android:statusBarColor', '@color/zabilo_splash_bg'],
      ['android:navigationBarColor', '@color/zabilo_splash_bg'],
    ];
    stylesContent = injectThemeItems(stylesContent, 'AppTheme.NoActionBar', greenThemeItems);
    stylesContent = injectThemeItems(stylesContent, 'AppTheme.NoActionBarLaunch', greenThemeItems);
    fs.writeFileSync(stylesXmlPath, stylesContent, 'utf-8');
  }

  const valuesV31Dir = path.join(resDir, 'values-v31');
  fs.mkdirSync(valuesV31Dir, { recursive: true });
  fs.writeFileSync(
    path.join(valuesV31Dir, 'styles.xml'),
    `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">\n        <item name="android:background">@drawable/zabilo_launch_bg</item>\n        <item name="android:windowBackground">@color/zabilo_splash_bg</item>\n        <item name="android:windowSplashScreenBackground">#189708</item>\n        <item name="android:windowSplashScreenAnimatedIcon">@drawable/zabilo_transparent_icon</item>\n        <item name="android:windowSplashScreenIconBackgroundColor">#189708</item>\n        <item name="android:statusBarColor">#189708</item>\n        <item name="android:navigationBarColor">#189708</item>\n        <item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>\n    </style>\n</resources>\n`,
    'utf-8'
  );
  console.log('Installed custom Zabilo Android launcher, adaptive icons, and seamless green launch theme (without static pre-splash logo).');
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
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Telephony;
import android.speech.RecognizerIntent;
import android.telephony.SmsMessage;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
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
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.URL;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    private static final int REQ_SMS_PERMISSION = 4101;
    private static final int REQ_LOCATION_PERMISSION = 4102;
    private static final int REQ_POST_NOTIFICATIONS = 4103;
    private static final String PUSH_CHANNEL_ID = "zabilo_general_notifications";
    private static final String AUTH_PREFS_NAME = "zabilo_secure_auth";
    private static final String AUTH_SESSION_KEY = "session_v1";
    private static final String OTA_PREFS_NAME = "zabilo_ota_v1";
    private static final long OTA_MAX_ZIP_BYTES = 30L * 1024L * 1024L;
    private static final long OTA_MAX_UNCOMPRESSED_BYTES = 80L * 1024L * 1024L;
    private static final int OTA_MAX_ZIP_ENTRIES = 2500;
    private static final int OTA_MAX_BOOT_ATTEMPTS = 2;
    private static final String MYKET_PACKAGE_NAME = "ir.mservices.market";
    private static final String DEFAULT_APP_PACKAGE = "ir.zabilo.shop";
    private static final Pattern SAFE_PACKAGE_PATTERN = Pattern.compile("^[a-zA-Z0-9._-]+$");
    private static final Pattern SAFE_SEMVER_PATTERN = Pattern.compile("^\\\\d{1,4}\\\\.\\\\d{1,4}\\\\.\\\\d{1,4}$");
    private static final Pattern SAFE_SHA256_PATTERN = Pattern.compile("^[a-f0-9]{64}$");
    private static final Pattern OTP_PATTERN = Pattern.compile("(?<!\\\\d)(\\\\d{6})(?!\\\\d)");
    private final AtomicBoolean otaDownloadInProgress = new AtomicBoolean(false);

    private BroadcastReceiver directSmsReceiver;
    private BroadcastReceiver consentSmsReceiver;
    private boolean directReceiverRegistered = false;
    private boolean consentReceiverRegistered = false;
    private String pendingPushLaunchJson = "";
    private String pendingPaymentReturnJson = "";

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
            int splashGreen = Color.parseColor("#189708");
            getWindow().setBackgroundDrawable(new android.graphics.drawable.ColorDrawable(splashGreen));
            getWindow().setStatusBarColor(splashGreen);
            getWindow().setNavigationBarColor(splashGreen);
            WindowInsetsControllerCompat insetsController =
                new WindowInsetsControllerCompat(getWindow(), getWindow().getDecorView());
            insetsController.setAppearanceLightStatusBars(false);
            insetsController.setAppearanceLightNavigationBars(false);
        } catch (Exception ignored) {
            // Non-fatal styling guard
        }

        ensurePushNotificationChannel();
        capturePushIntent(getIntent(), false);
        capturePaymentReturnIntent(getIntent(), false);

        if (this.bridge != null && this.bridge.getWebView() != null) {
            this.bridge.getWebView().setBackgroundColor(Color.parseColor("#189708"));
            this.bridge.getWebView().addJavascriptInterface(new ZabiloNativeBridge(), "ZabiloNativeSms");
            this.bridge.getWebView().addJavascriptInterface(new ZabiloNativeStorageBridge(), "ZabiloNativeStorage");
            this.bridge.getWebView().addJavascriptInterface(new ZabiloNativePushBridge(), "ZabiloNativePush");
            this.bridge.getWebView().addJavascriptInterface(new ZabiloNativeUpdateBridge(), "ZabiloNativeUpdate");
            this.bridge.getWebView().addJavascriptInterface(new ZabiloNativeOtaBridge(), "ZabiloNativeOta");
            this.bridge.getWebView().addJavascriptInterface(new ZabiloNativeUiBridge(), "ZabiloNativeUi");
            applyActiveOtaBundleIfSafe();
        }

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (bridge != null && bridge.getWebView() != null) {
                    WebView webView = bridge.getWebView();
                    webView.evaluateJavascript(
                        "(function(){ return typeof window.__zabiloHandleSystemBack === 'function' ? window.__zabiloHandleSystemBack() : 'exit'; })();",
                        value -> {
                            String action = value != null ? value.replace("\\\"", "").trim() : "exit";
                            if ("exit".equals(action)) {
                                runOnUiThread(() -> {
                                    setEnabled(false);
                                    getOnBackPressedDispatcher().onBackPressed();
                                });
                            }
                        }
                    );
                } else {
                    setEnabled(false);
                    getOnBackPressedDispatcher().onBackPressed();
                }
            }
        });
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        capturePushIntent(intent, true);
        capturePaymentReturnIntent(intent, true);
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

    private void capturePaymentReturnIntent(Intent intent, boolean dispatchImmediately) {
        if (intent == null || intent.getData() == null) return;
        Uri data = intent.getData();
        if (data == null) return;
        if (!"zebilo".equalsIgnoreCase(data.getScheme()) || !"payment-result".equalsIgnoreCase(data.getHost())) {
            return;
        }
        try {
            JSONObject payload = new JSONObject();
            String status = data.getQueryParameter("status");
            String oid = data.getQueryParameter("oid");
            String tracking = data.getQueryParameter("tracking");
            if (status != null) payload.put("status", status);
            if (oid != null) payload.put("oid", oid);
            if (tracking != null) payload.put("tracking", tracking);
            String json = payload.toString();
            pendingPaymentReturnJson = json;
            if (dispatchImmediately && this.bridge != null && this.bridge.getWebView() != null) {
                WebView webView = this.bridge.getWebView();
                String js = "window.dispatchEvent(new CustomEvent('zabilo-payment-return',{detail:"
                    + json
                    + "}));";
                webView.post(() -> webView.evaluateJavascript(js, null));
            }
        } catch (Exception ignored) {
            // Ignore malformed payment return URI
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
        public String consumePendingPaymentReturn() {
            String copy = pendingPaymentReturnJson != null ? pendingPaymentReturnJson : "";
            pendingPaymentReturnJson = "";
            return copy;
        }

        @JavascriptInterface
        public void requestNotificationPermission() {
            requestPostNotificationPermission();
        }

        @JavascriptInterface
        public boolean openExternalUrl(String rawUrl) {
            if (rawUrl == null) return false;
            String trimmed = rawUrl.trim();
            String lower = trimmed.toLowerCase();
            if (!lower.startsWith("https://") && !lower.startsWith("http://")) {
                return false;
            }
            runOnUiThread(() -> {
                try {
                    Intent viewIntent = new Intent(Intent.ACTION_VIEW, Uri.parse(trimmed));
                    viewIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(viewIntent);
                } catch (Exception ignored) {
                    // Ignore when no browser handler exists
                }
            });
            return true;
        }

        @JavascriptInterface
        public boolean subscribeToTopic(String topic) {
            if (topic == null || topic.trim().isEmpty() || !hasFirebaseConfigured()) {
                return false;
            }
            try {
                Class<?> fcmClass = Class.forName("com.google.firebase.messaging.FirebaseMessaging");
                Object instance = fcmClass.getMethod("getInstance").invoke(null);
                if (instance != null) {
                    fcmClass.getMethod("subscribeToTopic", String.class).invoke(instance, topic.trim());
                    return true;
                }
            } catch (Exception ignored) {
                return false;
            }
            return false;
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

    private String resolveMyketPackageName(String rawUrlOrPkg) {
        String candidate = DEFAULT_APP_PACKAGE;
        if (rawUrlOrPkg != null) {
            String trimmed = rawUrlOrPkg.trim();
            try {
                if (trimmed.toLowerCase().startsWith("myket://")) {
                    String idParam = Uri.parse(trimmed).getQueryParameter("id");
                    if (idParam != null && SAFE_PACKAGE_PATTERN.matcher(idParam.trim()).matches()) {
                        candidate = idParam.trim();
                    }
                } else if (trimmed.toLowerCase().startsWith("https://myket.ir/app/")
                    || trimmed.toLowerCase().startsWith("https://www.myket.ir/app/")) {
                    Uri parsed = Uri.parse(trimmed);
                    String lastSeg = parsed.getLastPathSegment();
                    if (lastSeg != null && SAFE_PACKAGE_PATTERN.matcher(lastSeg.trim()).matches()) {
                        candidate = lastSeg.trim();
                    }
                } else if (SAFE_PACKAGE_PATTERN.matcher(trimmed).matches() && trimmed.contains(".")) {
                    candidate = trimmed;
                }
            } catch (Exception ignored) {
                candidate = DEFAULT_APP_PACKAGE;
            }
        }
        return candidate;
    }

    private void launchMyketDetailsPage(String rawUrlOrPkg) {
        final String targetPkg = resolveMyketPackageName(rawUrlOrPkg);
        final String myketIntentUri = "myket://details?id=" + targetPkg;
        final String myketWebUrl = "https://myket.ir/app/" + targetPkg;

        runOnUiThread(() -> {
            try {
                Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(myketIntentUri));
                intent.setPackage(MYKET_PACKAGE_NAME);
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(intent);
                return;
            } catch (Exception ignored) {
                // Retry without explicit package name (handles alternative handlers)
            }
            try {
                Intent genericIntent = new Intent(Intent.ACTION_VIEW, Uri.parse(myketIntentUri));
                genericIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(genericIntent);
                return;
            } catch (Exception ignored) {
                // Fallback to Myket web page in browser
            }
            try {
                Intent webIntent = new Intent(Intent.ACTION_VIEW, Uri.parse(myketWebUrl));
                webIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(webIntent);
            } catch (Exception ignored) {
                // No handler available
            }
        });
    }

    private final class ZabiloNativeUpdateBridge {
        @JavascriptInterface
        public String getInstalledVersion() {
            try {
                PackageInfo info = getPackageManager().getPackageInfo(getPackageName(), 0);
                JSONObject obj = new JSONObject();
                obj.put("versionName", info.versionName != null ? info.versionName : "${pkgVersion}");
                long code = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                    ? info.getLongVersionCode()
                    : info.versionCode;
                obj.put("versionCode", code);
                return obj.toString();
            } catch (Exception ignored) {
                return "{\\"versionName\\":\\"${pkgVersion}\\",\\"versionCode\\":${computedVersionCode}}";
            }
        }

        @JavascriptInterface
        public boolean openMyketStore(String rawUrlOrPkg) {
            launchMyketDetailsPage(rawUrlOrPkg);
            return true;
        }
    }

    private long getInstalledNativeVersionCode() {
        try {
            PackageInfo info = getPackageManager().getPackageInfo(getPackageName(), 0);
            return Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? info.getLongVersionCode()
                : info.versionCode;
        } catch (Exception ignored) {
            return ${computedVersionCode}L;
        }
    }

    private String getInstalledNativeVersionName() {
        try {
            PackageInfo info = getPackageManager().getPackageInfo(getPackageName(), 0);
            return info.versionName != null ? info.versionName : "${pkgVersion}";
        } catch (Exception ignored) {
            return "${pkgVersion}";
        }
    }

    private void deleteRecursively(File target) {
        if (target == null || !target.exists()) return;
        File[] children = target.listFiles();
        if (children != null) {
            for (File child : children) {
                deleteRecursively(child);
            }
        }
        try {
            //noinspection ResultOfMethodCallIgnored
            target.delete();
        } catch (Exception ignored) {
            // Ignore cleanup failure
        }
    }

    private File getOtaRootDir() {
        return new File(getFilesDir(), "zabilo_ota");
    }

    private void clearAllOtaBundles(SharedPreferences prefs, String rolledBackVersion) {
        try {
            deleteRecursively(getOtaRootDir());
        } catch (Exception ignored) {
            // Non-fatal
        }
        SharedPreferences.Editor editor = prefs.edit()
            .remove("active_version")
            .remove("active_path")
            .remove("pending_version")
            .remove("pending_path")
            .putBoolean("pending_verify", false)
            .putInt("boot_attempts", 0)
            .putLong("native_version_code", getInstalledNativeVersionCode());
        if (rolledBackVersion != null && !rolledBackVersion.isEmpty()) {
            editor.putString("rolled_back_version", rolledBackVersion);
        }
        editor.commit();
    }

    private void applyActiveOtaBundleIfSafe() {
        if (this.bridge == null) return;
        try {
            SharedPreferences prefs = getSharedPreferences(OTA_PREFS_NAME, Context.MODE_PRIVATE);
            long installedCode = getInstalledNativeVersionCode();
            long storedNativeCode = prefs.getLong("native_version_code", -1L);
            if (storedNativeCode != -1L && storedNativeCode != installedCode) {
                // Myket APK was upgraded; discard stale OTA bundle so built-in assets take over
                clearAllOtaBundles(prefs, "");
                return;
            }
            if (storedNativeCode == -1L) {
                prefs.edit().putLong("native_version_code", installedCode).commit();
            }

            String pendingPath = prefs.getString("pending_path", "");
            String pendingVer = prefs.getString("pending_version", "");
            if (pendingPath != null && !pendingPath.isEmpty() && pendingVer != null && !pendingVer.isEmpty()) {
                File pendingIndex = new File(pendingPath, "index.html");
                if (pendingIndex.exists() && pendingIndex.isFile()) {
                    String oldActivePath = prefs.getString("active_path", "");
                    prefs.edit()
                        .putString("active_version", pendingVer)
                        .putString("active_path", pendingPath)
                        .remove("pending_version")
                        .remove("pending_path")
                        .putBoolean("pending_verify", true)
                        .putInt("boot_attempts", 0)
                        .commit();
                    if (oldActivePath != null && !oldActivePath.isEmpty() && !oldActivePath.equals(pendingPath)) {
                        deleteRecursively(new File(oldActivePath));
                    }
                } else {
                    prefs.edit().remove("pending_version").remove("pending_path").commit();
                }
            }

            String activePath = prefs.getString("active_path", "");
            String activeVer = prefs.getString("active_version", "");
            if (activePath == null || activePath.isEmpty() || activeVer == null || activeVer.isEmpty()) {
                return;
            }

            File activeDir = new File(activePath);
            File activeIndex = new File(activeDir, "index.html");
            String otaRootCanonical = getOtaRootDir().getCanonicalPath() + File.separator;
            if (!activeDir.getCanonicalPath().startsWith(otaRootCanonical) || !activeIndex.exists()) {
                clearAllOtaBundles(prefs, activeVer);
                return;
            }

            boolean pendingVerify = prefs.getBoolean("pending_verify", false);
            if (pendingVerify) {
                int attempts = prefs.getInt("boot_attempts", 0) + 1;
                if (attempts > OTA_MAX_BOOT_ATTEMPTS) {
                    clearAllOtaBundles(prefs, activeVer);
                    return;
                }
                prefs.edit().putInt("boot_attempts", attempts).commit();
            }

            this.bridge.setServerBasePath(activeDir.getAbsolutePath());
        } catch (Exception ignored) {
            // Fall back silently to built-in APK bundle
        }
    }

    private void emitOtaStatus(String status, String version, int progress, String message) {
        if (this.bridge == null || this.bridge.getWebView() == null) return;
        try {
            JSONObject detail = new JSONObject();
            detail.put("status", status != null ? status : "idle");
            detail.put("version", version != null ? version : "");
            detail.put("progress", progress);
            detail.put("message", message != null ? message : "");
            final String js = "window.dispatchEvent(new CustomEvent('zabilo-ota-status',{detail:" + detail.toString() + "}));";
            WebView webView = this.bridge.getWebView();
            webView.post(() -> webView.evaluateJavascript(js, null));
        } catch (Exception ignored) {
            // Non-fatal
        }
    }

    private boolean isSafeOtaHttpsUrl(String rawUrl) {
        try {
            URL url = new URL(rawUrl);
            if (!"https".equalsIgnoreCase(url.getProtocol())) return false;
            String host = url.getHost();
            if (host == null || host.trim().isEmpty()) return false;
            String lower = host.trim().toLowerCase();
            if ("localhost".equals(lower) || "127.0.0.1".equals(lower) || "::1".equals(lower) || "169.254.169.254".equals(lower)) {
                return false;
            }
            InetAddress addr = InetAddress.getByName(lower);
            if (addr.isLoopbackAddress() || addr.isSiteLocalAddress() || addr.isLinkLocalAddress() || addr.isAnyLocalAddress()) {
                return false;
            }
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    private File extractOtaZipSafely(File zipFile, File extractDir) throws Exception {
        if (extractDir.exists()) {
            deleteRecursively(extractDir);
        }
        if (!extractDir.mkdirs()) {
            throw new Exception("Cannot create staging directory");
        }
        String canonicalRoot = extractDir.getCanonicalPath() + File.separator;
        long totalBytes = 0L;
        int entryCount = 0;
        byte[] buffer = new byte[16384];

        try (ZipInputStream zis = new ZipInputStream(new BufferedInputStream(new FileInputStream(zipFile)))) {
            ZipEntry entry;
            while ((entry = zis.getNextEntry()) != null) {
                entryCount++;
                if (entryCount > OTA_MAX_ZIP_ENTRIES) {
                    throw new Exception("Too many entries in OTA zip");
                }
                String rawName = entry.getName();
                if (rawName == null || rawName.isEmpty() || rawName.indexOf('\\0') >= 0) {
                    throw new Exception("Invalid zip entry name");
                }
                String norm = rawName.replace('\\\\', '/');
                if (norm.startsWith("/") || norm.contains("..") || Pattern.matches("^[a-zA-Z]:.*", norm)) {
                    throw new Exception("Unsafe zip entry path");
                }
                File outFile = new File(extractDir, norm);
                String canonicalOut = outFile.getCanonicalPath();
                if (!canonicalOut.startsWith(canonicalRoot) && !canonicalOut.equals(extractDir.getCanonicalPath())) {
                    throw new Exception("Zip-slip blocked");
                }
                if (entry.isDirectory()) {
                    //noinspection ResultOfMethodCallIgnored
                    outFile.mkdirs();
                } else {
                    String lower = norm.toLowerCase();
                    if (lower.endsWith(".php") || lower.endsWith(".phtml") || lower.endsWith(".phar")
                        || lower.endsWith(".sh") || lower.endsWith(".exe") || lower.endsWith(".dex")
                        || lower.endsWith(".so") || lower.endsWith(".apk")) {
                        throw new Exception("Forbidden file type in OTA zip");
                    }
                    File parent = outFile.getParentFile();
                    if (parent != null && !parent.exists()) {
                        //noinspection ResultOfMethodCallIgnored
                        parent.mkdirs();
                    }
                    try (FileOutputStream fos = new FileOutputStream(outFile)) {
                        int read;
                        while ((read = zis.read(buffer)) != -1) {
                            totalBytes += read;
                            if (totalBytes > OTA_MAX_UNCOMPRESSED_BYTES) {
                                throw new Exception("OTA zip uncompressed size limit exceeded");
                            }
                            fos.write(buffer, 0, read);
                        }
                    }
                }
                zis.closeEntry();
            }
        }

        if (new File(extractDir, "index.html").isFile()) {
            return extractDir;
        }
        File[] children = extractDir.listFiles();
        if (children != null && children.length == 1 && children[0].isDirectory() && new File(children[0], "index.html").isFile()) {
            return children[0];
        }
        throw new Exception("index.html missing from OTA bundle");
    }

    private final class ZabiloNativeOtaBridge {
        @JavascriptInterface
        public String getOtaState() {
            try {
                SharedPreferences prefs = getSharedPreferences(OTA_PREFS_NAME, Context.MODE_PRIVATE);
                JSONObject obj = new JSONObject();
                String activeVer = prefs.getString("active_version", "");
                String pendingVer = prefs.getString("pending_version", "");
                String rolledBackVer = prefs.getString("rolled_back_version", "");
                obj.put("activeVersion", activeVer != null ? activeVer : "");
                obj.put("nativeVersion", getInstalledNativeVersionName());
                obj.put("nativeVersionCode", getInstalledNativeVersionCode());
                obj.put("pendingVersion", pendingVer != null ? pendingVer : "");
                obj.put("rolledBackVersion", rolledBackVer != null ? rolledBackVer : "");
                obj.put("isOtaActive", activeVer != null && !activeVer.isEmpty());
                return obj.toString();
            } catch (Exception ignored) {
                return "{}";
            }
        }

        @JavascriptInterface
        public boolean confirmBundleReady() {
            try {
                SharedPreferences prefs = getSharedPreferences(OTA_PREFS_NAME, Context.MODE_PRIVATE);
                if (prefs.getBoolean("pending_verify", false)) {
                    prefs.edit().putBoolean("pending_verify", false).putInt("boot_attempts", 0).commit();
                }
                return true;
            } catch (Exception ignored) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean downloadAndStageBundle(String rawUrl, String rawVersion, String rawSha256) {
            if (rawUrl == null || rawVersion == null || rawSha256 == null) return false;
            final String url = rawUrl.trim();
            final String version = rawVersion.trim().replaceFirst("^v", "");
            final String expectedSha = rawSha256.trim().toLowerCase();
            if (!SAFE_SEMVER_PATTERN.matcher(version).matches()) return false;
            if (!SAFE_SHA256_PATTERN.matcher(expectedSha).matches()) return false;
            if (!otaDownloadInProgress.compareAndSet(false, true)) return false;

            new Thread(() -> {
                File tmpZip = new File(getCacheDir(), "zabilo_ota_tmp_" + version.replace('.', '_') + ".zip");
                File targetDir = new File(getOtaRootDir(), "bundle_" + version.replace('.', '_'));
                HttpURLConnection conn = null;
                try {
                    if (!isSafeOtaHttpsUrl(url)) {
                        emitOtaStatus("error", version, 0, "Invalid OTA URL");
                        return;
                    }
                    emitOtaStatus("downloading", version, 10, "");
                    String currentUrl = url;
                    int code = 0;
                    for (int redirects = 0; redirects < 4; redirects++) {
                        if (!isSafeOtaHttpsUrl(currentUrl)) {
                            emitOtaStatus("error", version, 0, "Invalid OTA redirect URL");
                            return;
                        }
                        if (conn != null) conn.disconnect();
                        conn = (HttpURLConnection) new URL(currentUrl).openConnection();
                        conn.setConnectTimeout(15000);
                        conn.setReadTimeout(30000);
                        conn.setInstanceFollowRedirects(false);
                        conn.setRequestProperty("Accept", "application/zip");
                        code = conn.getResponseCode();
                        if (code == 301 || code == 302 || code == 303 || code == 307 || code == 308) {
                            String location = conn.getHeaderField("Location");
                            if (location == null || location.trim().isEmpty()) {
                                emitOtaStatus("error", version, 0, "Empty redirect");
                                return;
                            }
                            currentUrl = new URL(new URL(currentUrl), location.trim()).toString();
                            continue;
                        }
                        break;
                    }
                    if (code < 200 || code >= 300) {
                        emitOtaStatus("error", version, 0, "HTTP " + code);
                        return;
                    }
                    long declaredLen = conn.getContentLengthLong();
                    if (declaredLen > OTA_MAX_ZIP_BYTES) {
                        emitOtaStatus("error", version, 0, "Bundle too large");
                        return;
                    }

                    MessageDigest digest = MessageDigest.getInstance("SHA-256");
                    long downloaded = 0L;
                    byte[] buf = new byte[16384];
                    try (InputStream is = new BufferedInputStream(conn.getInputStream());
                         FileOutputStream fos = new FileOutputStream(tmpZip)) {
                        int n;
                        while ((n = is.read(buf)) != -1) {
                            downloaded += n;
                            if (downloaded > OTA_MAX_ZIP_BYTES) {
                                throw new Exception("Bundle exceeded max size");
                            }
                            digest.update(buf, 0, n);
                            fos.write(buf, 0, n);
                        }
                    }

                    emitOtaStatus("verifying", version, 70, "");
                    byte[] hashBytes = digest.digest();
                    StringBuilder hex = new StringBuilder(64);
                    for (byte b : hashBytes) {
                        hex.append(String.format("%02x", b));
                    }
                    if (!expectedSha.equals(hex.toString())) {
                        emitOtaStatus("error", version, 0, "SHA-256 mismatch");
                        return;
                    }

                    emitOtaStatus("extracting", version, 85, "");
                    File resolvedRoot = extractOtaZipSafely(tmpZip, targetDir);

                    SharedPreferences prefs = getSharedPreferences(OTA_PREFS_NAME, Context.MODE_PRIVATE);
                    prefs.edit()
                        .putString("pending_version", version)
                        .putString("pending_path", resolvedRoot.getAbsolutePath())
                        .putLong("native_version_code", getInstalledNativeVersionCode())
                        .commit();

                    emitOtaStatus("ready", version, 100, "");
                } catch (Exception e) {
                    deleteRecursively(targetDir);
                    emitOtaStatus("error", version, 0, e.getMessage() != null ? e.getMessage() : "OTA failed");
                } finally {
                    if (conn != null) conn.disconnect();
                    if (tmpZip.exists()) {
                        //noinspection ResultOfMethodCallIgnored
                        tmpZip.delete();
                    }
                    otaDownloadInProgress.set(false);
                }
            }, "zabilo-ota-worker").start();
            return true;
        }

        @JavascriptInterface
        public boolean applyPendingUpdateNow() {
            runOnUiThread(() -> {
                try {
                    applyActiveOtaBundleIfSafe();
                    if (bridge != null && bridge.getWebView() != null) {
                        bridge.getWebView().clearCache(false);
                    }
                } catch (Exception ignored) {
                    // Fallback recreate
                    recreate();
                }
            });
            return true;
        }

        @JavascriptInterface
        public boolean resetToBuiltinBundle() {
            runOnUiThread(() -> {
                SharedPreferences prefs = getSharedPreferences(OTA_PREFS_NAME, Context.MODE_PRIVATE);
                clearAllOtaBundles(prefs, "");
                recreate();
            });
            return true;
        }
    }

    private final class ZabiloNativeUiBridge {
        @JavascriptInterface
        public void setSystemChrome(String bgHex, boolean lightBars) {
            if (bgHex == null || !Pattern.matches("^#[0-9a-fA-F]{6}$", bgHex)) {
                return;
            }
            final int parsedColor;
            try {
                parsedColor = Color.parseColor(bgHex);
            } catch (Exception ignored) {
                return;
            }
            runOnUiThread(() -> {
                try {
                    getWindow().setBackgroundDrawable(new android.graphics.drawable.ColorDrawable(parsedColor));
                    getWindow().setStatusBarColor(parsedColor);
                    getWindow().setNavigationBarColor(parsedColor);
                    WindowInsetsControllerCompat controller =
                        new WindowInsetsControllerCompat(getWindow(), getWindow().getDecorView());
                    controller.setAppearanceLightStatusBars(lightBars);
                    controller.setAppearanceLightNavigationBars(lightBars);
                    if (bridge != null && bridge.getWebView() != null) {
                        bridge.getWebView().setBackgroundColor(parsedColor);
                    }
                } catch (Exception ignored) {
                    // Non-fatal styling guard
                }
            });
        }
    }
}
`;

fs.writeFileSync(mainActivityPath, mainActivityJava, 'utf-8');
console.log('Configured MainActivity.java with persistent SharedPreferences auth, native share, voice search, SMS OTP autofill, push notifications, Myket store update intent (no REQUEST_INSTALL_PACKAGES), Local-first OTA engine, and status bar contrast.');
