package hr.zaducan.popis;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.Bundle;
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
import java.io.IOException;
import java.util.ArrayList;
import java.util.Locale;

/** Popis iz mape assets (www/), na adresi https://za-ducan.local/. Stranica Android vidi kao window.ZaDucan. */
@SuppressLint("SetJavaScriptEnabled")
public class MainActivity extends Activity {
  private static final String HOST = "za-ducan.local";
  private static final int SPEAK = 1;

  private WebView web;
  private TextToSpeech tts;
  private volatile int ttsState = 0;   // 0 čeka, 1 ima hrvatski glas, -1 nema

  @Override protected void onCreate(Bundle b){
    super.onCreate(b);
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
    web.loadUrl("https://" + HOST + "/index.html");            // popis je u localStorage, pa ga stranica sama vrati
    tts = new TextToSpeech(this, new TextToSpeech.OnInitListener(){
      @Override public void onInit(int s){
        if(s != TextToSpeech.SUCCESS){ ttsState = -1; return; }
        int l = tts.setLanguage(new Locale("hr", "HR"));
        ttsState = l == TextToSpeech.LANG_MISSING_DATA || l == TextToSpeech.LANG_NOT_SUPPORTED ? -1 : 1;
        tts.setSpeechRate(0.85f);
      }
    });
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

  /* ---------- pozivi sa stranice ---------- */
  private final class Bridge {
    @JavascriptInterface public int version(){
      try{ return getPackageManager().getPackageInfo(getPackageName(), 0).versionCode; }catch(PackageManager.NameNotFoundException e){ return 0; }
    }
    @JavascriptInterface public boolean has(String pkg){ return getPackageManager().getLaunchIntentForPackage(pkg) != null; }
    @JavascriptInterface public boolean speak(String text){
      if(ttsState < 0) return false;
      tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "popis");
      return true;
    }
    @JavascriptInterface public void keepOn(final boolean on){ runOnUiThread(new Runnable(){ @Override public void run(){
      if(on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
      else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    } }); }
    @JavascriptInterface public void listen(){ runOnUiThread(new Runnable(){ @Override public void run(){ MainActivity.this.listen(); } }); }
  }
}
