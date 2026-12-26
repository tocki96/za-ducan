package hr.zaducan.popis;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;

/** Daje preuzetu novu verziju (cache/upd.apk) Androidovom instalacijskom programu. Nije izvezen: pristup samo uz dopuštenje iz namjere. */
public class Apk extends ContentProvider {
  static final Uri URI = Uri.parse("content://hr.zaducan.popis.apk/za-ducan.apk");
  static final String TYPE = "application/vnd.android.package-archive";
  static File file(Context c){ return new File(c.getCacheDir(), "upd.apk"); }

  @Override public boolean onCreate(){ return true; }
  @Override public String getType(Uri u){ return TYPE; }
  @Override public ParcelFileDescriptor openFile(Uri u, String mode) throws FileNotFoundException {
    return ParcelFileDescriptor.open(file(getContext()), ParcelFileDescriptor.MODE_READ_ONLY);
  }
  @Override public Cursor query(Uri u, String[] cols, String sel, String[] args, String sort){
    if(cols == null) cols = new String[]{ OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE };
    MatrixCursor c = new MatrixCursor(cols); Object[] row = new Object[cols.length];
    for(int i = 0; i < cols.length; i++)
      row[i] = OpenableColumns.DISPLAY_NAME.equals(cols[i]) ? "za-ducan.apk" : OpenableColumns.SIZE.equals(cols[i]) ? file(getContext()).length() : null;
    c.addRow(row); return c;
  }
  @Override public Uri insert(Uri u, ContentValues v){ return null; }
  @Override public int delete(Uri u, String s, String[] a){ return 0; }
  @Override public int update(Uri u, ContentValues v, String s, String[] a){ return 0; }
}
