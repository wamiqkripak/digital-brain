package com.digitalbrain.app;

import android.content.*;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;
import android.util.Base64;
import androidx.work.*;
import com.getcapacitor.*;
import com.getcapacitor.annotation.*;
import java.util.*;
import java.util.concurrent.TimeUnit;
import java.io.*;

@CapacitorPlugin(name="BrainGallery",permissions={
  @Permission(alias="legacy",strings={"android.permission.READ_EXTERNAL_STORAGE"}),
  @Permission(alias="images",strings={"android.permission.READ_MEDIA_IMAGES"}),
  @Permission(alias="selected",strings={"android.permission.READ_MEDIA_IMAGES","android.permission.READ_MEDIA_VISUAL_USER_SELECTED"})
})
public class BrainGallery extends Plugin{
    private SharedPreferences prefs(){return GalleryWorker.prefs(getContext());}
    private Set<String> pending(){return new HashSet<>(prefs().getStringSet("pending",Collections.emptySet()));}
    @PluginMethod public void enable(PluginCall call){
        if(GalleryWorker.granted(getContext()))allowed(call);
        else requestPermissionForAlias(Build.VERSION.SDK_INT>=34?"selected":Build.VERSION.SDK_INT>=33?"images":"legacy",call,"allowed");
    }
    @PermissionCallback private void allowed(PluginCall call){
        if(!GalleryWorker.granted(getContext())){call.reject("Photo access was not granted.");return;}
        if(!prefs().getBoolean("enabled",false))prefs().edit().putBoolean("enabled",true).putLong("last",System.currentTimeMillis()/1000).apply();
        PeriodicWorkRequest request=new PeriodicWorkRequest.Builder(GalleryWorker.class,15,TimeUnit.MINUTES).build();
        WorkManager.getInstance(getContext()).enqueueUniquePeriodicWork(GalleryWorker.NAME,ExistingPeriodicWorkPolicy.KEEP,request);
        status(call);
    }
    @PluginMethod public void disable(PluginCall call){
        synchronized(GalleryWorker.class){prefs().edit().clear().apply();}
        WorkManager.getInstance(getContext()).cancelUniqueWork(GalleryWorker.NAME);status(call);
    }
    @PluginMethod public void history(PluginCall call){
        synchronized(GalleryWorker.class){
            if(!prefs().getBoolean("enabled",false)||!GalleryWorker.granted(getContext())){
                call.reject("Enable photo access first.");return;
            }
            prefs().edit().putLong("last",0).putLong("id",0).apply();
        }
        status(call);
    }
    @PluginMethod public void status(PluginCall call){
        getBridge().execute(()->{
            try{
                GalleryWorker.scan(getContext());
                JSObject result=new JSObject(); result.put("enabled",prefs().getBoolean("enabled",false));
                result.put("access",GalleryWorker.granted(getContext()));result.put("scan",prefs().getLong("scan",0));
                result.put("ids",new JSArray(new ArrayList<>(pending())));call.resolve(result);
            }catch(Exception e){call.reject("Gallery scan failed. Recheck photo permissions.");}
        });
    }
    @PluginMethod public void read(PluginCall call){
        String id=call.getString("id","");
        if(!pending().contains(id)){call.reject("Item unavailable.");return;}
        try{
            Uri uri=ContentUris.withAppendedId(MediaStore.Images.Media.EXTERNAL_CONTENT_URI,Long.parseLong(id));
            ContentResolver resolver=getContext().getContentResolver();
            String type=resolver.getType(uri);
            try(InputStream in=resolver.openInputStream(uri);ByteArrayOutputStream out=new ByteArrayOutputStream()){
                int n;byte[] buf=new byte[16384];while((n=in.read(buf))!=-1){if(out.size()+n>10485760)throw new IOException();out.write(buf,0,n);}
                JSObject o=new JSObject();o.put("type",type);o.put("data",Base64.encodeToString(out.toByteArray(),Base64.NO_WRAP));call.resolve(o);
            }
        }catch(Exception e){call.reject("Photo was moved or access has changed.");}
    }
    @PluginMethod public void acknowledge(PluginCall call){
        synchronized(GalleryWorker.class){
            Set<String> ids=pending();JSArray a=call.getArray("ids",new JSArray());
            for(int i=0;i<a.length();i++)ids.remove(a.optString(i));
            prefs().edit().putStringSet("pending",ids).apply();
        }
        call.resolve();
    }
}
