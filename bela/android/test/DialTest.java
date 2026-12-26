package hr.bela.igra;

import java.io.*;
import java.util.*;
import java.util.concurrent.atomic.*;

/** Spajanje na stol: drugi pokušaj, odustajanje u svakom trenutku i brz prelazak na drugi stol. */
public class DialTest {
  static final class Sock implements Closeable { final String to; volatile boolean closed; Sock(String to){ this.to = to; } public void close(){ closed = true; synchronized(this){ notifyAll(); } } }
  /** plan: za svaki pokušaj koliko traje (ms) i uspije li. */
  static final class Fake implements Dial.Line<Sock> {
    final String to; final int[] ms; final boolean[] ok; final List<Sock> made = Collections.synchronizedList(new ArrayList<>()), done = Collections.synchronizedList(new ArrayList<>()); final AtomicInteger bad = new AtomicInteger();
    Fake(String to, int[] ms, boolean... ok){ this.to = to; this.ms = ms; this.ok = ok; }
    public Sock make(){ Sock s = new Sock(to); made.add(s); return s; }
    public void connect(Sock s) throws IOException {
      int i = made.indexOf(s); long end = System.nanoTime() + ms[i] * 1000000L;
      synchronized(s){ while(!s.closed && System.nanoTime() < end) try{ s.wait(1); }catch(InterruptedException e){ throw new IOException(e); } }
      if(s.closed || !ok[i]) throw new IOException("ne ide");
    }
    public void done(Sock s){ done.add(s); }
    public void failed(){ bad.incrementAndGet(); }
  }
  static void is(Object a, Object b, String t){ if(!Objects.equals(a, b)) throw new Error(t + ": " + a + " ≠ " + b); }
  static void nap(int ms) throws Exception { Thread.sleep(ms); }
  public static void main(String[] a) throws Exception {
    Dial d = new Dial(60); int[] q = { 5, 5 };
    Fake f = new Fake("A", q, true, true); d.start(f); nap(50); is(f.done.size() + " " + f.made.size() + " " + f.bad, "1 1 0", "odmah"); is(f.done.get(0).closed, false, "veza ostaje");
    d.cancel(); is(f.done.get(0).closed, false, "gotovu vezu dalje vodi Hub");
    f = new Fake("A", q, false, true); d.start(f); nap(200); is(f.done.size() + " " + f.made.size() + " " + f.bad, "1 2 0", "iz drugog pokušaja"); is(f.made.get(0).closed, true, "prva je zatvorena");
    f = new Fake("A", q, false, false); d.start(f); nap(200); is(f.done.size() + " " + f.made.size() + " " + f.bad, "0 2 1", "ne uspije");
    f = new Fake("A", new int[]{ 100, 5 }, true, true); d.start(f); nap(30); d.cancel(); nap(200); is(f.done.size() + " " + f.made.size() + " " + f.bad, "0 1 0", "odustao dok se spaja"); is(f.made.get(0).closed, true, "zatvorena");
    f = new Fake("A", q, false, true); d.start(f); nap(35); d.cancel(); nap(200); is(f.done.size() + " " + f.made.size() + " " + f.bad, "0 1 0", "odustao između dva pokušaja");
    f = new Fake("A", q, false, true); Fake g = new Fake("B", new int[]{ 100, 5 }, true, true); d.start(f); nap(35); d.start(g); nap(300);
    is(f.done.size() + " " + f.made.size(), "0 1", "stari stol"); is(g.done.size() + " " + g.made.size() + " " + g.bad, "1 1 0", "novi stol");
    Random r = new Random(1); Dial k = new Dial(3); int late = 0, got = 0;
    for(int n = 0; n < 1500; n++){                 // odustajanje u nasumičnom trenutku: kad se cancel() vrati, ništa se više ne smije spojiti
      f = new Fake("A", new int[]{ r.nextInt(3), r.nextInt(3) }, r.nextBoolean(), true); k.start(f); long w = r.nextInt(8000000), t = System.nanoTime(); while(System.nanoTime() - t < w) Thread.yield();
      k.cancel(); int was = f.done.size(); got += was; if(n % 5 == 0){ nap(8); if(f.done.size() != was) late++; }
      for(Sock s : new ArrayList<>(f.made)) if(!f.done.contains(s) && !s.closed){ nap(8); is(s.closed, true, "zaboravljena veza"); }
    }
    is(late, 0, "spojeno nakon odustajanja"); if(got < 100 || got > 1400) throw new Error("premalo različitih slučajeva: " + got);
    System.out.println("Spajanje: sve provjere prošle.");
  }
}
