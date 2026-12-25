package hr.bela.igra;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothClass;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothServerSocket;
import android.bluetooth.BluetoothSocket;
import android.content.ActivityNotFoundException;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.UUID;

/** Prikazuje igru iz mape assets i drži Bluetooth veze. Igra se poziva kao window.BelaBT, a događaji stižu u window.btEvent (net.js). */
@SuppressLint({"MissingPermission", "SetJavaScriptEnabled"})
public class MainActivity extends Activity implements Hub.Events {
  private static final String HOME = "https://bela.local/";
  private static final String LATEST = "https://tocki96.github.io/za-ducan/bela/verzija.json";
  private static final UUID TABLE = UUID.fromString("6f0c1f0e-7b1d-4b52-9d6a-5b1e5a0be1a1");
  private static final int PERMS = 1, ENABLE = 2, VISIBLE = 3;
  private static final int HOST = 1, SCAN = 2, JOIN = 3;

  private WebView web;
  private BluetoothAdapter bt;
  private final Hub hub = new Hub(this);
  private BluetoothServerSocket server;
  private volatile BluetoothSocket joining;
  private int job = 0;                 // što se nastavlja nakon dopuštenja i uključivanja Bluetootha
  private String target = "";
  private boolean listening = false;

  private final BroadcastReceiver found = new BroadcastReceiver(){
    @Override public void onReceive(Context c, Intent i){
      if(BluetoothAdapter.ACTION_DISCOVERY_FINISHED.equals(i.getAction())) emit("scanned", 0, "");
      else { BluetoothDevice d = i.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE); if(d != null) seen(d); }
    }
  };

  @Override protected void onCreate(Bundle b){
    super.onCreate(b);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    BluetoothManager m = (BluetoothManager) getSystemService(Context.BLUETOOTH_SERVICE);
    bt = m == null ? null : m.getAdapter();
    web = new WebView(this);
    web.setBackgroundColor(0xff0f5637);
    web.getSettings().setJavaScriptEnabled(true);
    web.getSettings().setDomStorageEnabled(true);
    web.getSettings().setMediaPlaybackRequiresUserGesture(false);
    web.getSettings().setTextZoom(100);
    web.addJavascriptInterface(new Bridge(), "BelaBT");
    web.setWebViewClient(new WebViewClient(){
      @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r){ return asset(r.getUrl()); }
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r){
        if("bela.local".equals(r.getUrl().getHost())) return false;
        try{ startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); }catch(ActivityNotFoundException e){ /* nema preglednika */ }
        return true;
      }
    });
    setContentView(web);
    web.loadUrl(HOME + "index.html");
  }

  /** Datoteke igre iz aplikacije. S interneta se čita samo broj zadnje verzije. */
  private WebResourceResponse asset(Uri u){
    if(LATEST.equals(u.toString())) return null;            // null: dohvati s interneta
    String p = u.getPath() == null ? "" : u.getPath().replaceFirst("^/+", "");
    if("bela.local".equals(u.getHost())) try{
      String t = p.endsWith(".html") ? "text/html" : p.endsWith(".js") ? "text/javascript" : p.endsWith(".webp") ? "image/webp" : p.endsWith(".png") ? "image/png"
        : p.endsWith(".woff2") ? "font/woff2" : p.endsWith(".webmanifest") ? "application/manifest+json" : "text/plain";
      return new WebResourceResponse(t, t.startsWith("text") ? "utf-8" : null, getAssets().open("www/" + p));
    }catch(IOException e){ /* nema je: 404 ispod */ }
    WebResourceResponse none = new WebResourceResponse("text/plain", "utf-8", new ByteArrayInputStream(new byte[0]));
    none.setStatusCodeAndReasonPhrase(404, "Not Found");
    return none;
  }

  @Override public void onWindowFocusChanged(boolean on){
    super.onWindowFocusChanged(on);
    if(on) web.setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
      | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
  }

  @Override public void onBackPressed(){
    web.evaluateJavascript("window.onBack ? onBack() : false", new ValueCallback<String>(){
      @Override public void onReceiveValue(String v){ if(!"true".equals(v)) moveTaskToBack(true); }
    });
  }

  @Override protected void onDestroy(){ stopAll(); web.destroy(); super.onDestroy(); }

  /* ---------- pozivi iz igre ---------- */
  private final class Bridge {
    @JavascriptInterface public int sdk(){ return Build.VERSION.SDK_INT; }
    @JavascriptInterface public void host(){ ui(new Runnable(){ @Override public void run(){ begin(HOST); } }); }
    @JavascriptInterface public void scan(){ ui(new Runnable(){ @Override public void run(){ begin(SCAN); } }); }
    @JavascriptInterface public void join(final String a){ ui(new Runnable(){ @Override public void run(){ target = a; begin(JOIN); } }); }
    @JavascriptInterface public void stop(){ ui(new Runnable(){ @Override public void run(){ stopAll(); } }); }
    @JavascriptInterface public void send(int id, String text){ hub.send(id, text); }
    @JavascriptInterface public void drop(int id){ hub.drop(id); }
    /** Poziv za stol preko interneta: otvori izbor kome ga poslati. */
    @JavascriptInterface public void share(final String t){ ui(new Runnable(){ @Override public void run(){
      startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, t), null));
    } }); }
  }
  private void ui(Runnable r){ runOnUiThread(r); }

  private void emit(final String type, final int id, final String data){
    ui(new Runnable(){ @Override public void run(){
      if(!isDestroyed()) web.evaluateJavascript("window.btEvent && btEvent(" + JSONObject.quote(type) + "," + id + "," + JSONObject.quote(data == null ? "" : data) + ")", null);
    } });
  }
  @Override public void open(int id, String name){ emit("open", id, name); }
  @Override public void message(int id, String text){ emit("msg", id, text); }
  @Override public void closed(int id){ emit("closed", id, ""); }

  /* ---------- dopuštenja, uključivanje, pa posao ---------- */
  private void begin(int what){
    job = what;
    if(bt == null){ emit("fail", 0, "none"); return; }
    String[] need = Build.VERSION.SDK_INT >= 31
      ? new String[]{ Manifest.permission.BLUETOOTH_CONNECT, Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_ADVERTISE }
      : what == SCAN ? new String[]{ Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION } : new String[0];
    for(String p : need) if(checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED){ requestPermissions(need, PERMS); return; }
    enabled();
  }
  private void enabled(){
    if(bt.isEnabled()) work();
    else startActivityForResult(new Intent(BluetoothAdapter.ACTION_REQUEST_ENABLE), ENABLE);
  }
  @Override public void onRequestPermissionsResult(int code, String[] p, int[] r){
    if(code != PERMS) return;
    boolean ok = r.length > 0; for(int x : r) ok &= x == PackageManager.PERMISSION_GRANTED;
    if(ok) enabled(); else emit("fail", 0, "perm");
  }
  @Override protected void onActivityResult(int code, int result, Intent d){
    if(code == ENABLE){ if(result == RESULT_OK) work(); else emit("fail", 0, "off"); }
  }
  private void work(){
    try{
      if(job == HOST) openTable(); else if(job == SCAN) search(); else if(job == JOIN) connect();
    }catch(RuntimeException e){ emit("fail", 0, job == HOST ? "host" : job == SCAN ? "scan" : "join"); }
  }

  /* ---------- domaćin ---------- */
  private void openTable(){
    if(server == null){
      try{ server = bt.listenUsingInsecureRfcommWithServiceRecord("Bela", TABLE); }catch(IOException e){ emit("fail", 0, "host"); return; }
      final BluetoothServerSocket s = server;
      Thread t = new Thread("bela-stol"){ @Override public void run(){
        while(true) try{
          BluetoothSocket c = s.accept();
          if(hub.count() >= 6) c.close(); else attach(c);
        }catch(IOException e){ return; }            // stol je zatvoren
      } };
      t.setDaemon(true); t.start();
    }
    emit("hosting", 0, bt.getName());
    // Vidljivost pet minuta. Ako je igrač odbije, i dalje se mogu spojiti već upareni mobiteli.
    startActivityForResult(new Intent(BluetoothAdapter.ACTION_REQUEST_DISCOVERABLE).putExtra(BluetoothAdapter.EXTRA_DISCOVERABLE_DURATION, 300), VISIBLE);
  }
  private void attach(BluetoothSocket c) throws IOException {
    String n = c.getRemoteDevice().getName();
    hub.add(c, c.getInputStream(), c.getOutputStream(), n == null ? "" : n);
  }

  /* ---------- gost ---------- */
  private void search(){
    if(!listening){
      IntentFilter f = new IntentFilter(BluetoothDevice.ACTION_FOUND);
      f.addAction(BluetoothDevice.ACTION_NAME_CHANGED); f.addAction(BluetoothAdapter.ACTION_DISCOVERY_FINISHED);
      if(Build.VERSION.SDK_INT >= 33) registerReceiver(found, f, Context.RECEIVER_EXPORTED); else registerReceiver(found, f);
      listening = true;
    }
    for(BluetoothDevice d : bt.getBondedDevices()) seen(d);
    if(bt.isDiscovering()) bt.cancelDiscovery();
    if(!bt.startDiscovery()) emit("fail", 0, "scan");
  }
  /** U popis ide sve što ima ime, osim slušalica, televizora, satova i slično. Neki mobiteli ne prijave svoju vrstu, pa i oni ostaju. */
  private void seen(BluetoothDevice d){
    BluetoothClass c = d.getBluetoothClass(); int k = c == null ? BluetoothClass.Device.Major.UNCATEGORIZED : c.getMajorDeviceClass();
    if(d.getName() == null || (k != BluetoothClass.Device.Major.PHONE && k != BluetoothClass.Device.Major.COMPUTER && k != BluetoothClass.Device.Major.UNCATEGORIZED && k != BluetoothClass.Device.Major.MISC)) return;
    try{ emit("seen", 0, new JSONObject().put("a", d.getAddress()).put("n", d.getName()).toString()); }catch(JSONException e){ throw new RuntimeException(e); }
  }
  private void connect(){
    bt.cancelDiscovery();                             // traženje usporava i ruši spajanje
    hub.dropAll();
    final BluetoothDevice d = bt.getRemoteDevice(target);
    Thread t = new Thread("bela-spaja"){ @Override public void run(){
      for(int i = 0; i < 2; i++){
        BluetoothSocket s = null;
        try{
          s = d.createInsecureRfcommSocketToServiceRecord(TABLE); joining = s; s.connect();
          if(joining != s){ s.close(); return; }       // u međuvremenu je odustao
          joining = null; attach(s); return;
        }catch(IOException e){
          if(s != null) try{ s.close(); }catch(IOException x){ /* svejedno */ }
          if(joining != s) return;
          try{ Thread.sleep(600); }catch(InterruptedException x){ return; }
        }
      }
      joining = null; emit("fail", 0, "join");
    } };
    t.setDaemon(true); t.start();
  }

  private void stopAll(){
    BluetoothSocket j = joining; joining = null;
    if(j != null) try{ j.close(); }catch(IOException e){ /* svejedno */ }
    if(server != null){ try{ server.close(); }catch(IOException e){ /* svejedno */ } server = null; }
    if(listening){ unregisterReceiver(found); listening = false; try{ bt.cancelDiscovery(); }catch(SecurityException e){ /* dopuštenje oduzeto */ } }
    hub.dropAll();
  }
}
