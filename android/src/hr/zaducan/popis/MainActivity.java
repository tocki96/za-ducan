package hr.zaducan.popis;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.speech.RecognizerIntent;
import android.speech.tts.TextToSpeech;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.Locale;
import java.util.regex.Pattern;

/** Popis iz mape assets (www/), na adresi https://za-ducan.local/. Stranica Android vidi kao window.ZaDucan. */
@SuppressLint("SetJavaScriptEnabled")
public class MainActivity extends Activity {
  private static final String HOST = "za-ducan.local";
  private static final int SPEAK = 1, NOTIF = 2;
  private String pendingList = null; private long pendingAt = 0;   // podsjetnik koji čeka dopuštenje za obavijesti
  /** Odavde se uzimaju apk.json (broj zadnje verzije) i za-ducan.apk. */
  private static final String UPD = "https://tocki96.github.io/za-ducan/";
  private static final Pattern LIST = Pattern.compile("[zj][A-Za-z0-9_-]{2,6000}");
  private volatile long lastOk = 0;          // zadnja uspjela provjera nove verzije
  private volatile boolean ready = false, checking = false;   // ready: stranica je učitana i sama je prvi put pitala
  private volatile boolean downloading = false;
  private volatile String updateInfo = null;    // apk.json nove verzije, da se gumb vrati ako se odustane od instalacije
  private boolean installerShown = false;
  private volatile String pendingSpeech = null; // dodir na "Pročitaj" prije nego što je govor spreman
  /** Stara verzija je još na stranici (apk.json je već nov, a APK nije). */
  private static final class NotNewer extends IOException { NotNewer(){ super("nije nova verzija"); } }

  private WebView web;
  private TextToSpeech tts;
  private volatile int ttsState = 0;   // 0 čeka, 1 ima hrvatski glas, -1 nema

  @Override protected void onCreate(Bundle b){
    super.onCreate(b);
    Apk.file(this).delete(); new File(getCacheDir(), "upd.part").delete();   // ostatak prošlog ažuriranja
    web = new WebView(this);
    web.setBackgroundColor(0xff000000);
    web.getSettings().setJavaScriptEnabled(true);
    web.getSettings().setDomStorageEnabled(true);
    zoom(getResources().getConfiguration());
    web.addJavascriptInterface(new Bridge(), "ZaDucan");
    web.setWebViewClient(new WebViewClient(){
      @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r){ return asset(r.getUrl()); }
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r){
        if(HOST.equals(r.getUrl().getHost())) return false;
        open(r.getUrl());
        return true;
      }
    });
    setContentView(web);
    web.loadUrl(page(getIntent()));            // popis je u localStorage, pa ga stranica sama vrati
    tts = new TextToSpeech(this, new TextToSpeech.OnInitListener(){
      @Override public void onInit(int s){
        if(s != TextToSpeech.SUCCESS){ ttsState = -1; if(pendingSpeech != null){ pendingSpeech = null; js("window.zdSpeakFail && zdSpeakFail()"); } return; }
        int l = tts.setLanguage(new Locale("hr", "HR"));
        ttsState = l == TextToSpeech.LANG_MISSING_DATA || l == TextToSpeech.LANG_NOT_SUPPORTED ? -1 : 1;
        tts.setSpeechRate(0.85f);
        String p = pendingSpeech; pendingSpeech = null;
        if(p != null){ if(ttsState > 0) tts.speak(p, TextToSpeech.QUEUE_FLUSH, null, "popis"); else js("window.zdSpeakFail && zdSpeakFail()"); }
      }
    });
  }

  /** Primljeni popis: zaducan://import?p=… (gumb na web stranici) ili poveznica iz poruke …/za-ducan/p/#p=…;
   *  dodir na podsjetnik: zaducan://popis/<id> otvori taj popis */
  private String page(Intent i){
    Uri u = i == null ? null : i.getData();
    if(u != null && "zaducan".equals(u.getScheme()) && "popis".equals(u.getHost())){
      String l = u.getLastPathSegment();
      return "https://" + HOST + "/index.html" + (l != null && Podsjetnik.ID.matcher(l).matches() ? "#l=" + l : "");
    }
    String p = u == null ? null : "zaducan".equals(u.getScheme()) ? u.getQueryParameter("p")
      : u.getFragment() != null && u.getFragment().startsWith("p=") ? u.getFragment().substring(2) : null;
    return "https://" + HOST + "/index.html" + (p != null && LIST.matcher(p).matches() ? "#p=" + p : "");
  }
  @Override protected void onNewIntent(Intent i){
    super.onNewIntent(i); setIntent(i);
    String url = page(i);
    if(url.contains("#p=") || url.contains("#l=")) web.loadUrl(url);       // ista stranica, mijenja se samo #, pa popis ostaje
  }

  @Override protected void onResume(){
    super.onResume();
    Podsjetnik.rescheduleAll(this);          // npr. upravo dopušteno točno vrijeme
    if(installerShown){ installerShown = false; String j = updateInfo; if(j != null) js("window.zdUpdate && zdUpdate(" + j + ")"); }   // odustala je od instalacije
    // svaki povratak na ekran (aplikacija zna danima stajati u pozadini); neuspjela provjera (bez interneta) ponovi se
    if(ready && System.currentTimeMillis() - lastOk > 30_000L) checkUpdate();
  }

  /** Veličina slova prati postavku mobitela; stranica to izmjeri i složi da sve stane. */
  private void zoom(Configuration c){ web.getSettings().setTextZoom(Math.round(c.fontScale * 100)); }
  @Override public void onConfigurationChanged(Configuration c){
    super.onConfigurationChanged(c);
    zoom(c);
    web.evaluateJavascript("dispatchEvent(new Event('resize'))", null);
  }

  /** Datoteke stranice iz aplikacije; sve ostalo (provjera nove verzije) ide na internet. */
  private WebResourceResponse asset(Uri u){
    if(!HOST.equals(u.getHost())) return null;
    String p = u.getPath() == null ? "" : u.getPath().replaceFirst("^/+", "");
    String t = p.endsWith(".html") ? "text/html" : p.endsWith(".png") ? "image/png" : p.endsWith(".webmanifest") ? "application/manifest+json" : "text/plain";
    try{ return new WebResourceResponse(t, t.startsWith("text") ? "utf-8" : null, getAssets().open("www/" + p)); }
    catch(IOException e){
      WebResourceResponse none = new WebResourceResponse("text/plain", "utf-8", new ByteArrayInputStream(new byte[0]));
      none.setStatusCodeAndReasonPhrase(404, "Not Found");
      return none;
    }
  }

  /** Vanjske poveznice: aplikacija s Playa izravno ako je instalirana, inače Trgovina Play; web u pregledniku. */
  private void open(Uri u){
    if("market".equals(u.getScheme()) && u.getQueryParameter("id") != null){
      Intent app = getPackageManager().getLaunchIntentForPackage(u.getQueryParameter("id"));
      if(app != null){ startActivity(app); return; }
    }
    try{ startActivity(new Intent(Intent.ACTION_VIEW, u)); }
    catch(ActivityNotFoundException e){
      if("market".equals(u.getScheme())) try{
        startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=" + u.getQueryParameter("id"))));
      }catch(ActivityNotFoundException x){ /* nema preglednika */ }
    }
  }

  @Override public void onBackPressed(){
    web.evaluateJavascript("window.onBack ? onBack() : false", new ValueCallback<String>(){
      @Override public void onReceiveValue(String v){ if(!"true".equals(v)) moveTaskToBack(true); }
    });
  }

  @Override protected void onStop(){ if(tts != null) tts.stop(); super.onStop(); }
  @Override protected void onDestroy(){ if(tts != null) tts.shutdown(); web.destroy(); super.onDestroy(); }

  /* ---------- diktiranje: Androidov prozor za govor ---------- */
  private void listen(){
    Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
      .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
      .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "hr-HR")
      .putExtra(RecognizerIntent.EXTRA_PROMPT, "Recite namirnicu")
      .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
    try{ startActivityForResult(i, SPEAK); }
    catch(ActivityNotFoundException e){ web.evaluateJavascript("window.zdHeardFail && zdHeardFail()", null); }
  }
  @Override protected void onActivityResult(int code, int result, Intent d){
    if(code != SPEAK || result != RESULT_OK || d == null) return;
    ArrayList<String> r = d.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
    if(r != null && !r.isEmpty()) web.evaluateJavascript("window.zdHeard && zdHeard(" + JSONObject.quote(r.get(0)) + ")", null);
  }

  /* ---------- podsjetnik ---------- */
  /** "ok" postavljen, "pitam" Android pita za dopuštenje (odgovor stiže u zdReminded), "iskljuceno" obavijesti su isključene */
  private String remind(String list, long at){
    if(list == null || !Podsjetnik.ID.matcher(list).matches() || at < System.currentTimeMillis()) return "greska";
    Podsjetnik.channel(this);
    if(Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED){
      pendingList = list; pendingAt = at;
      runOnUiThread(new Runnable(){ @Override public void run(){ requestPermissions(new String[]{ "android.permission.POST_NOTIFICATIONS" }, NOTIF); } });
      return "pitam";
    }
    if(!Podsjetnik.allowed(this)) return "iskljuceno";
    Podsjetnik.set(this, list, at);
    return Podsjetnik.askExact(this) ? "tocno" : "ok";     // "tocno": postavljen, a stranica nudi dopuštenje za točno vrijeme
  }
  @Override public void onRequestPermissionsResult(int code, String[] perms, int[] res){
    if(code != NOTIF) return;
    boolean ok = res.length > 0 && res[0] == PackageManager.PERMISSION_GRANTED && pendingList != null && Podsjetnik.allowed(this);
    if(ok) Podsjetnik.set(this, pendingList, pendingAt);
    pendingList = null;
    js("window.zdReminded && zdReminded(" + ok + "," + (ok && Podsjetnik.askExact(this)) + ")");
  }
  /** Androidov ekran "Alarmi i podsjetnici" za ovu aplikaciju (Android 12+). */
  private void exactSettings(){
    Podsjetnik.askedExact(this);
    if(Build.VERSION.SDK_INT < 31) return;
    try{ startActivity(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + getPackageName()))); }
    catch(ActivityNotFoundException e){ /* nema tog ekrana */ }
  }
  private void notifSettings(){
    Intent i = Build.VERSION.SDK_INT >= 26
      ? new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName())
      : new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName()));
    try{ startActivity(i); }catch(ActivityNotFoundException e){ /* nema postavki */ }
  }

  /* ---------- nova verzija: apk.json → gumb na stranici → preuzimanje → Androidov prozor "Ažuriraj" ---------- */
  private int versionCode(){
    try{ return getPackageManager().getPackageInfo(getPackageName(), 0).versionCode; }catch(PackageManager.NameNotFoundException e){ return 0; }
  }
  private void js(final String code){ runOnUiThread(new Runnable(){ @Override public void run(){ if(!isDestroyed()) web.evaluateJavascript(code, null); } }); }
  private void state(String msg, boolean busy){ js("window.zdUpdateState && zdUpdateState(" + JSONObject.quote(msg) + "," + busy + ")"); }
  private static HttpURLConnection get(String url) throws IOException {
    HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
    c.setConnectTimeout(10000); c.setReadTimeout(20000); c.setUseCaches(false);
    if(c.getResponseCode() != 200){ c.disconnect(); throw new IOException("HTTP " + c.getResponseCode()); }
    return c;
  }
  private void checkUpdate(){
    ready = true;
    if(checking || downloading) return;
    checking = true;
    new Thread("provjera-verzije"){ @Override public void run(){
      try{
        HttpURLConnection c = get(UPD + "apk.json?t=" + System.currentTimeMillis());
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        try(InputStream in = c.getInputStream()){ byte[] buf = new byte[4096]; for(int n; (n = in.read(buf)) > 0 && b.size() < 65536;) b.write(buf, 0, n); }
        JSONObject j = new JSONObject(b.toString("UTF-8"));
        lastOk = System.currentTimeMillis();
        if(j.optInt("v") > versionCode() && !downloading){ updateInfo = j.toString(); js("window.zdUpdate && zdUpdate(" + updateInfo + ")"); }
      }catch(Exception e){ /* nema interneta: ponovi se kod idućeg povratka na ekran */ }
      finally{ checking = false; }
    } }.start();
  }
  private void update(){
    if(downloading) return;
    downloading = true;
    new Thread("preuzimanje"){ @Override public void run(){
      File part = new File(getCacheDir(), "upd.part"), apk = Apk.file(MainActivity.this);
      try{
        state("Preuzimam novu verziju…", true);
        HttpURLConnection c = get(UPD + "za-ducan.apk?t=" + System.currentTimeMillis());
        long total = c.getContentLength(), got = 0; int shown = -1;
        try(InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(part)){
          byte[] buf = new byte[16384];
          for(int n; (n = in.read(buf)) > 0;){
            out.write(buf, 0, n); got += n;
            int pct = total > 0 ? (int)(got * 100 / total) : -1;
            if(pct / 10 != shown / 10){ shown = pct; state("Preuzimam novu verziju… " + pct + " %", true); }
          }
        }
        PackageInfo pi = getPackageManager().getPackageArchiveInfo(part.getPath(), 0);
        if(pi == null || !getPackageName().equals(pi.packageName)) throw new IOException("nije APK ove aplikacije");
        if(pi.versionCode <= versionCode()) throw new NotNewer();
        if(!part.renameTo(apk)) throw new IOException("rename");
        runOnUiThread(new Runnable(){ @Override public void run(){
          state("Dodirni Ažuriraj u prozoru koji se otvorio.", false);
          try{
            startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(Apk.URI, Apk.TYPE).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
            installerShown = true;
          }catch(ActivityNotFoundException e){ state("Ovaj mobitel ne može instalirati aplikaciju.", false); }
        } });
      }catch(NotNewer e){
        part.delete();
        state("Nova verzija još nije spremna za preuzimanje. Pokušaj malo kasnije.", false);
      }catch(Exception e){
        part.delete();
        state("Preuzimanje nije uspjelo. Provjeri internet pa dodirni ovdje ponovno.", false);
      }finally{ downloading = false; }
    } }.start();
  }

  /* ---------- pozivi sa stranice ---------- */
  private final class Bridge {
    @JavascriptInterface public int version(){ return versionCode(); }
    @JavascriptInterface public String versionName(){
      try{ return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; }catch(PackageManager.NameNotFoundException e){ return ""; }
    }
    @JavascriptInterface public boolean has(String pkg){ return getPackageManager().getLaunchIntentForPackage(pkg) != null; }
    @JavascriptInterface public boolean speak(String text){
      if(ttsState < 0) return false;
      if(ttsState == 0){ pendingSpeech = text; return true; }     // govor se još pali: pročita čim bude spreman
      tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "popis");
      return true;
    }
    @JavascriptInterface public void keepOn(final boolean on){ runOnUiThread(new Runnable(){ @Override public void run(){
      if(on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
      else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    } }); }
    @JavascriptInterface public void checkUpdate(){ MainActivity.this.checkUpdate(); }
    @JavascriptInterface public void update(){ MainActivity.this.update(); }
    /** Poslati popis: Androidov izbornik (WhatsApp, Viber, Gmail, SMS…). */
    @JavascriptInterface public void share(final String title, final String text){ runOnUiThread(new Runnable(){ @Override public void run(){
      Intent s = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text).putExtra(Intent.EXTRA_SUBJECT, title);
      startActivity(Intent.createChooser(s, "Pošalji popis"));
    } }); }
    /* podsjetnik: vrijeme u ms (JS broj) */
    @JavascriptInterface public String remind(String list, double at){ return MainActivity.this.remind(list, (long) at); }
    @JavascriptInterface public void unremind(String list){ if(list != null && Podsjetnik.ID.matcher(list).matches()) Podsjetnik.cancel(MainActivity.this, list); }
    @JavascriptInterface public String reminders(){ return Podsjetnik.all(MainActivity.this); }
    @JavascriptInterface public void state(String json){ Podsjetnik.state(MainActivity.this, json); }
    @JavascriptInterface public void exactSettings(){ runOnUiThread(new Runnable(){ @Override public void run(){ MainActivity.this.exactSettings(); } }); }
    @JavascriptInterface public void exactNo(){ Podsjetnik.askedExact(MainActivity.this); }
    @JavascriptInterface public void notifSettings(){ runOnUiThread(new Runnable(){ @Override public void run(){ MainActivity.this.notifSettings(); } }); }
    @JavascriptInterface public void listen(){ runOnUiThread(new Runnable(){ @Override public void run(){ MainActivity.this.listen(); } }); }
  }
}
