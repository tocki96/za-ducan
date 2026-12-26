package hr.bela.igra;

import java.io.Closeable;
import java.io.IOException;

/** Spajanje na stol u dva pokušaja. Nakon cancel() ili novog start() stari se pokušaj više ne može spojiti, ni kad je upravo čekao. Bez Androida, pa se može testirati na računalu. */
final class Dial {
  interface Line<S extends Closeable> { S make() throws IOException; void connect(S s) throws IOException; void done(S s) throws IOException; void failed(); }

  private final int pause;
  private int run = 0;                  // redni broj spajanja koje još vrijedi
  private Closeable now;                // veza koja se upravo uspostavlja

  Dial(int pause){ this.pause = pause; }

  synchronized void cancel(){
    run++; Closeable c = now; now = null; notifyAll(); shut(c);
  }

  synchronized <S extends Closeable> void start(final Line<S> line){
    cancel(); final int me = run;
    Thread t = new Thread("bela-spaja"){ @Override public void run(){ dial(line, me); } };
    t.setDaemon(true); t.start();
  }

  private <S extends Closeable> void dial(Line<S> line, int me){
    for(int i = 0; i < 2; i++){
      S s = null;
      try{
        s = line.make();
        synchronized(this){ if(me != run){ shut(s); return; } now = s; }
        line.connect(s);
        synchronized(this){ if(me != run){ shut(s); return; } line.done(s); now = null; return; }
      }catch(IOException e){ shut(s); }
      synchronized(this){
        if(me == run) now = null;
        for(long end = System.currentTimeMillis() + pause, left; i == 0 && me == run && (left = end - System.currentTimeMillis()) > 0;) try{ wait(left); }catch(InterruptedException x){ return; }
        if(me != run) return;
      }
    }
    line.failed();
  }

  private static void shut(Closeable c){ if(c != null) try{ c.close(); }catch(IOException e){ /* već zatvoreno */ } }
}
