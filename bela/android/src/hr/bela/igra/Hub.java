package hr.bela.igra;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.Closeable;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.LinkedBlockingQueue;

/** Otvorene veze s drugim mobitelima. Jedna poruka je jedan redak UTF-8 teksta. Bez Androida, pa se može testirati na računalu. */
final class Hub {
  interface Events { void open(int id, String name); void message(int id, String text); void closed(int id); }

  private static final int MAX = 256 * 1024;
  private static final byte[] END = new byte[0];

  private static final class Link { Closeable socket; OutputStream out; final LinkedBlockingQueue<byte[]> queue = new LinkedBlockingQueue<byte[]>(); }

  private final Events events;
  private final Map<Integer, Link> links = new HashMap<Integer, Link>();
  private int last = 0;

  Hub(Events events){ this.events = events; }

  int add(Closeable socket, InputStream in, OutputStream out, String name){
    final Link l = new Link(); l.socket = socket; l.out = out;
    final InputStream input = new BufferedInputStream(in);
    final int id;
    synchronized(links){ id = ++last; links.put(id, l); }
    events.open(id, name);
    Thread w = new Thread("bela-salje-" + id){ @Override public void run(){ write(id, l); } };
    Thread r = new Thread("bela-prima-" + id){ @Override public void run(){ read(id, l, input); } };
    w.setDaemon(true); r.setDaemon(true); w.start(); r.start();
    return id;
  }

  int count(){ synchronized(links){ return links.size(); } }

  void send(int id, String text){
    Link l; synchronized(links){ l = links.get(id); }
    if(l != null) l.queue.add((text.replace('\n', ' ') + "\n").getBytes(java.nio.charset.StandardCharsets.UTF_8));
  }

  /** Zatvara vezu. Ako je već zatvorena, ne radi ništa; closed() se zato javlja točno jednom. */
  void drop(int id){
    Link l; synchronized(links){ l = links.remove(id); }
    if(l == null) return;
    l.queue.add(END);
    try{ l.socket.close(); }catch(IOException e){ /* već zatvoreno */ }
    events.closed(id);
  }

  void dropAll(){
    ArrayList<Integer> ids; synchronized(links){ ids = new ArrayList<Integer>(links.keySet()); }
    for(int id : ids) drop(id);
  }

  private void write(int id, Link l){
    try{
      for(byte[] b; (b = l.queue.take()) != END;){ l.out.write(b); l.out.flush(); }
    }catch(IOException e){ drop(id); }catch(InterruptedException e){ drop(id); }
  }

  private void read(int id, Link l, InputStream in){
    ByteArrayOutputStream line = new ByteArrayOutputStream();
    try{
      for(int c; (c = in.read()) >= 0;){
        if(c != '\n'){ if(line.size() >= MAX) break; line.write(c); continue; }
        String text = new String(line.toByteArray(), java.nio.charset.StandardCharsets.UTF_8); line.reset();
        if(!text.isEmpty()) events.message(id, text);
      }
    }catch(IOException e){ /* veza je pukla */ }
    drop(id);
  }
}
