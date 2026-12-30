package com.digitalbrain.app;

import android.content.*;
import android.database.Cursor;
import android.provider.MediaStore;
import android.os.Build;
import android.content.pm.PackageManager;
import androidx.core.content.ContextCompat;
import androidx.work.*;
import java.util.*;

public class GalleryWorker extends Worker {
    static final String NAME="brain-gallery-v2";
    static SharedPreferences prefs(Context c){return c.getSharedPreferences(NAME,0);}
    public GalleryWorker(Context context,WorkerParameters parameters){super(context,parameters);}
    static boolean granted(Context c){
        String permission=Build.VERSION.SDK_INT>=33?"android.permission.READ_MEDIA_IMAGES":"android.permission.READ_EXTERNAL_STORAGE";
        return ContextCompat.checkSelfPermission(c,permission)==PackageManager.PERMISSION_GRANTED ||
         (Build.VERSION.SDK_INT>=34&&ContextCompat.checkSelfPermission(c,"android.permission.READ_MEDIA_VISUAL_USER_SELECTED")==PackageManager.PERMISSION_GRANTED);
    }
    static synchronized void scan(Context c){
        SharedPreferences p=prefs(c);
        if(!p.getBoolean("enabled",false)||!granted(c))return;
        Set<String> queue=new HashSet<>(p.getStringSet("pending",Collections.emptySet()));
        long last=p.getLong("last",0),id=p.getLong("id",0);
        String filter="(date_added > ? OR (date_added = ? AND _id > ?)) AND mime_type IN ('image/png','image/jpeg','image/webp') AND _size>0 AND _size<=10485760";
        try(Cursor cr=c.getContentResolver().query(MediaStore.Images.Media.EXTERNAL_CONTENT_URI,new String[]{"_id","date_added"},filter,new String[]{""+last,""+last,""+id},"date_added ASC, _id ASC")){
            if(cr==null)return;
            while(queue.size()<500&&cr.moveToNext()){
                id=cr.getLong(0);last=cr.getLong(1);
                queue.add(""+id);
            }
        }
        p.edit().putStringSet("pending",queue).putLong("last",last).putLong("id",id).putLong("scan",System.currentTimeMillis()).apply();
    }
    @Override public Result doWork(){
        try{scan(getApplicationContext());return Result.success();}
        catch(Exception e){return Result.retry();}
    }
}
