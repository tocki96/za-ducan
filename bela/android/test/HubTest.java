package hr.bela.igra;

import java.net.*;
import java.util.*;
import java.util.concurrent.*;

/** Domaćin i tri gosta preko pravih veza (TCP umjesto Bluetootha): redoslijed, slova, velike poruke, prekid, ponovni ulazak. */
public class HubTest {
  static final class Log implements Hub.Events {
    final BlockingQueue<String> q = new LinkedBlockingQueue<>(); final Map<Integer, List<String>> got = new ConcurrentHashMap<>();
    public void open(int id, String n){ got.put(id, Collections.synchronizedList(new ArrayList<>())); q.add("open " + id); }
    public void message(int id, String t){ got.get(id).add(t); q.add("msg " + id); }
    public void closed(int id){ q.add("closed " + id); }
    String next() throws Exception { String s = q.poll(5, TimeUnit.SECONDS); if(s == null) throw new Error("ništa nije stiglo"); return s; }
    void until(String x) throws Exception { while(!next().equals(x)); }
  }
  static void is(Object a, Object b){ if(!Objects.equals(a, b)) throw new Error(a + " ≠ " + b); }
  static int join(Hub h, int port) throws Exception { Socket s = new Socket("127.0.0.1", port); return h.add(s, s.getInputStream(), s.getOutputStream(), "x"); }
  public static void main(String[] a) throws Exception {
    ServerSocket ss = new ServerSocket(0); Log hl = new Log(); Hub host = new Hub(hl); int port = ss.getLocalPort();
    Thread acc = new Thread(() -> { try{ while(true){ Socket s = ss.accept(); host.add(s, s.getInputStream(), s.getOutputStream(), "gost"); } }catch(Exception e){} }); acc.setDaemon(true); acc.start();
    Log[] gl = new Log[3]; Hub[] g = new Hub[3];
    for(int i = 0; i < 3; i++){ gl[i] = new Log(); g[i] = new Hub(gl[i]); is(join(g[i], port), 1); hl.until("open " + (i + 1)); }
    char[] big = new char[60000]; Arrays.fill(big, 'ž'); String B = new String(big);
    for(int n = 0; n < 500; n++) for(int i = 0; i < 3; i++){ host.send(i + 1, n == 250 ? B : "Žir → Štef " + n); g[i].send(1, "gost " + i + " potez " + n); }
    for(int i = 0; i < 3; i++) for(int n = 0; n < 500; n++) gl[i].until("msg 1");
    for(int n = 0; n < 1500; n++) while(!hl.next().startsWith("msg"));
    for(int i = 0; i < 3; i++) for(int n = 0; n < 500; n++){ is(gl[i].got.get(1).get(n), n == 250 ? B : "Žir → Štef " + n); is(hl.got.get(i + 1).get(n), "gost " + i + " potez " + n); }
    g[1].drop(1); is(gl[1].next(), "closed 1"); hl.until("closed 2"); is(host.count(), 2);
    host.send(2, "u prazno"); g[1].drop(1);
    is(join(g[1], port), 2); hl.until("open 4"); host.send(4, "opet"); gl[1].until("msg 2");
    host.dropAll(); for(int i = 0; i < 3; i++) gl[i].until("closed " + (i == 1 ? 2 : 1));
    Thread.sleep(200); List<String> rest = new ArrayList<>(hl.q); is(Collections.frequency(rest, "closed 1") , 1); is(host.count(), 0); is(rest.size(), 3);
    System.out.println("Veze: sve provjere prošle.");
  }
}
