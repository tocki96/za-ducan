package hr.zaducan.popis;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Map;
import java.util.regex.Pattern;

/**
 * Podsjetnik za dućan: jedan po popisu, jednokratan. Vrijeme se pamti ovdje (SharedPreferences), jer Android
 * zaboravi zakazane alarme kad se mobitel ugasi; Ponovo ih nakon paljenja (i nakon ažuriranja aplikacije) postavi opet.
 * Stranica svaki put kad se popis promijeni pošalje sažetak (ime popisa i nekupljene namirnice), pa obavijest zna
 * što piše bez otvaranja stranice. Ako u tom trenutku više nema što kupiti, obavijesti nema.
 */
public class Podsjetnik extends BroadcastReceiver {
  static final String CHANNEL = "podsjetnik";
  static final Pattern ID = Pattern.compile("[A-Za-z0-9_-]{1,60}");
  private static final String ACTION = "hr.zaducan.popis.PODSJETNIK";

  static SharedPreferences prefs(Context c){ return c.getSharedPreferences("podsjetnici", Context.MODE_PRIVATE); }

  static void set(Context c, String list, long at){
    prefs(c).edit().putLong("r:" + list, at).apply();
    schedule(c, list, at);
  }
  static void cancel(Context c, String list){
    prefs(c).edit().remove("r:" + list).apply();
    ((AlarmManager) c.getSystemService(Context.ALARM_SERVICE)).cancel(alarm(c, list));
  }
  /** {"idPopisa": vrijeme u ms, …} */
  static String all(Context c){
    JSONObject o = new JSONObject();
    try{ for(Map.Entry<String, ?> e : prefs(c).getAll().entrySet()) if(e.getKey().startsWith("r:")) o.put(e.getKey().substring(2), e.getValue()); }
    catch(Exception e){ /* prazno */ }
    return o.toString();
  }
  static void state(Context c, String json){ if(json != null && json.length() < 200_000) prefs(c).edit().putString("stanje", json).apply(); }

  private static PendingIntent alarm(Context c, String list){
    Intent i = new Intent(c, Podsjetnik.class).setAction(ACTION).setData(Uri.parse("zaducan://podsjetnik/" + list)).putExtra("list", list);
    return PendingIntent.getBroadcast(c, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
  }
  private static void schedule(Context c, String list, long at){
    AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
    PendingIntent pi = alarm(c, list);
    // točno u minutu ako je dopušteno "Alarmi i podsjetnici" (Android 12+), inače Android smije i do sat vremena kasnije
    if(!exact(c)) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
    else am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
  }

  static boolean exact(Context c){ return Build.VERSION.SDK_INT < 31 || ((AlarmManager) c.getSystemService(Context.ALARM_SERVICE)).canScheduleExactAlarms(); }
  /** Treba li ponuditi "Alarmi i podsjetnici": kad nije dopušteno (i ako se izgubi), osim ako je rekla "Ne treba". */
  static boolean askExact(Context c){ return !exact(c) && !prefs(c).getBoolean("pitao_tocno", false); }
  static void askedExact(Context c){ prefs(c).edit().putBoolean("pitao_tocno", true).apply(); }
  /** Svi zakazani ponovno (nakon paljenja, ažuriranja, promjene dopuštenja za točno vrijeme). Propušteni stignu odmah,
   *  osim ako su stariji od 12 sati. */
  static void rescheduleAll(Context c){
    long now = System.currentTimeMillis();
    SharedPreferences p = prefs(c);
    for(Map.Entry<String, ?> e : p.getAll().entrySet()){
      if(!e.getKey().startsWith("r:") || !(e.getValue() instanceof Long)) continue;
      String list = e.getKey().substring(2); long at = (Long) e.getValue();
      if(at < now - 12 * 3600_000L) p.edit().remove(e.getKey()).apply();
      else schedule(c, list, Math.max(at, now + 5_000));
    }
  }

  static void channel(Context c){
    if(Build.VERSION.SDK_INT < 26) return;
    NotificationChannel ch = new NotificationChannel(CHANNEL, "Podsjetnik za dućan", NotificationManager.IMPORTANCE_HIGH);
    ch.setDescription("Podsjetnik koji postaviš na popisu");
    c.getSystemService(NotificationManager.class).createNotificationChannel(ch);
  }
  /** Smije li aplikacija sad pokazati obavijest (dopuštenje, obavijesti aplikacije, kanal podsjetnika). */
  static boolean allowed(Context c){
    NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
    if(!nm.areNotificationsEnabled()) return false;
    if(Build.VERSION.SDK_INT >= 26){ NotificationChannel ch = nm.getNotificationChannel(CHANNEL); if(ch != null && ch.getImportance() == NotificationManager.IMPORTANCE_NONE) return false; }
    return true;
  }

  @Override public void onReceive(Context c, Intent i){
    if(!ACTION.equals(i.getAction())) return;
    String list = i.getStringExtra("list");
    if(list == null || !ID.matcher(list).matches()) return;
    SharedPreferences p = prefs(c);
    long at = p.getLong("r:" + list, 0);
    if(at == 0) return;                                              // maknut u međuvremenu
    if(at > System.currentTimeMillis() + 60_000){ schedule(c, list, at); return; }   // promijenjen na kasnije
    p.edit().remove("r:" + list).apply();
    try{
      JSONObject o = new JSONObject(p.getString("stanje", "{}")).optJSONObject(list);
      if(o == null) return;                                          // popis obrisan
      JSONArray open = o.optJSONArray("o");
      if(open == null || open.length() == 0) return;                 // sve kupljeno: nema podsjetnika
      show(c, list, o.optString("n", "Moj popis"), open);
    }catch(Exception e){ /* ništa */ }
  }

  private static void show(Context c, String list, String name, JSONArray open) throws Exception {
    channel(c);
    StringBuilder all = new StringBuilder();
    int n = open.length(), k = Math.min(n, 12);
    for(int j = 0; j < k; j++) all.append(j > 0 ? ", " : "").append(open.getString(j));
    if(n > k) all.append(" i još ").append(n - k);
    Intent openList = new Intent(c, MainActivity.class).setAction(Intent.ACTION_VIEW).setData(Uri.parse("zaducan://popis/" + list))
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    PendingIntent tap = PendingIntent.getActivity(c, list.hashCode(), openList, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CHANNEL) : legacy(c);
    int icon = c.getResources().getIdentifier("obavijest", "drawable", c.getPackageName());   // bez R.java (izradi.sh ga ne slaže)
    b.setSmallIcon(icon != 0 ? icon : c.getApplicationInfo().icon).setColor(0xffffd400)
      .setContentTitle("Za dućan: " + name)
      .setContentText("Još za kupiti: " + n)
      .setStyle(new Notification.BigTextStyle().bigText("Još za kupiti: " + n + "\n" + all))
      .setCategory(Notification.CATEGORY_REMINDER)
      .setContentIntent(tap).setAutoCancel(true).setShowWhen(true);
    ((NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE)).notify(list.hashCode(), b.build());
  }
  @SuppressWarnings("deprecation")
  private static Notification.Builder legacy(Context c){
    return new Notification.Builder(c).setPriority(Notification.PRIORITY_HIGH).setDefaults(Notification.DEFAULT_ALL);
  }

  /** Nakon paljenja mobitela, ažuriranja aplikacije i kad se dopusti točno vrijeme: zakazani podsjetnici ponovno. */
  public static final class Ponovo extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i){ rescheduleAll(c); }
  }
}
