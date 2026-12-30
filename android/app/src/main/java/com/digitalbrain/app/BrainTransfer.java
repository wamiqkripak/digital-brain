package com.digitalbrain.app;

import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import androidx.work.*;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.*;
import java.util.*;
import java.util.concurrent.TimeUnit;

@CapacitorPlugin(name="BrainTransfer")
public class BrainTransfer extends Plugin {
    static final String BASE=BuildConfig.SUPABASE_URL;
    static final int MAX=49152000;
    static boolean slot(String s){
        return s!=null && s.matches("[0-9a-f-]{36}/auto-[a-zA-Z0-9_-]{22}_[0-9a-f-]{36}\\.brain");
    }
    static boolean valid(String id,String url,String key,long until){
        return slot(id) && url!=null && url.startsWith(BASE+"/storage/v1/object/upload/sign/brain-v3/"+id+"?token=")
            && url.length()<6000 && key!=null && key.matches("sb_publishable_[a-zA-Z0-9_-]+")
            && until>System.currentTimeMillis() && until<=System.currentTimeMillis()+7200000L;
    }
    private static final class Stage {
        File part; String slot,url,key; long until;
    }
    private final Map<String,Stage> staging=new HashMap<>();
    static File directory(android.content.Context c){
        File d=new File(c.getNoBackupFilesDir(),"brain-uploads"); d.mkdirs();return d;
    }
    static String work(String id){return "brain-"+id.substring(id.lastIndexOf('/')+1);}
    @Override public void load(){
        File[] files=directory(getContext()).listFiles();
        if(files!=null)for(File f:files)if(f.lastModified()<System.currentTimeMillis()-7200000L)f.delete();
    }
    @PluginMethod public void openLogin(PluginCall call){
        try{
            String url=call.getString("url");
            if(url==null||!url.startsWith(BASE+"/auth/v1/authorize?"))throw new IOException();
            Uri u=Uri.parse(url);
            if(!"google".equals(u.getQueryParameter("provider")) ||
               !"com.digitalbrain.app://auth/callback".equals(u.getQueryParameter("redirect_to")) ||
               u.getQueryParameter("code_challenge")==null)throw new IOException();
            getActivity().startActivity(new Intent(Intent.ACTION_VIEW,u).addCategory(Intent.CATEGORY_BROWSABLE));
            call.resolve();
        }catch(Exception e){call.reject("Unable to open Google.");}
    }
    @PluginMethod public synchronized void begin(PluginCall call){
        try{
            Stage s=new Stage();
            s.slot=call.getString("id");s.url=call.getString("signed");s.key=call.getString("publishable");
            s.until=call.getData().getLong("until");
            if(!valid(s.slot,s.url,s.key,s.until)||staging.size()>=3)throw new IOException();
            String ticket=UUID.randomUUID().toString();
            s.part=File.createTempFile("tmp-",".part",directory(getContext()));
            staging.put(ticket,s);
            JSObject result=new JSObject();result.put("ticket",ticket);call.resolve(result);
        }catch(Exception e){call.reject("Upload not prepared.");}
    }
    @PluginMethod public synchronized void append(PluginCall call){
        try{
            Stage s=staging.get(call.getString("ticket"));
            byte[] bytes=Base64.decode(call.getString("chunk"),Base64.NO_WRAP);
            if(s==null||bytes.length>196608||s.part.length()+bytes.length>MAX)throw new IOException();
            try(FileOutputStream out=new FileOutputStream(s.part,true)){out.write(bytes);}
            call.resolve();
        }catch(Exception e){call.reject("Chunk unavailable.");}
    }
    @PluginMethod public synchronized void discard(PluginCall call){
        Stage s=staging.remove(call.getString("ticket"));if(s!=null)s.part.delete();call.resolve();
    }
    @PluginMethod public synchronized void finish(PluginCall call){
        try{
            String ticket=call.getString("ticket");
            Stage s=staging.get(ticket);
            if(s==null||s.part.length()!=call.getData().getLong("size")||!valid(s.slot,s.url,s.key,s.until))throw new IOException();
            try(DataInputStream in=new DataInputStream(new FileInputStream(s.part))){if(in.readInt()!=0x42524e31)throw new IOException();}
            String name=work(s.slot);
            File job=new File(directory(getContext()),name+".job");
            File tmp=new File(directory(getContext()),ticket+".tmp");
            try(DataOutputStream out=new DataOutputStream(new BufferedOutputStream(new FileOutputStream(tmp)));
                InputStream in=new FileInputStream(s.part)){
                out.writeUTF(ticket);out.writeUTF(s.slot);out.writeUTF(s.url);out.writeUTF(s.key);out.writeLong(s.until);
                byte[] buffer=new byte[65536];int count;
                while((count=in.read(buffer))!=-1)out.write(buffer,0,count);
            }
            if(!tmp.renameTo(job))throw new IOException();
            OneTimeWorkRequest req=new OneTimeWorkRequest.Builder(UploadWorker.class)
             .setInputData(new Data.Builder().putString("slot",name).putString("ticket",ticket).build())
             .setConstraints(new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
             .setInitialDelay(15,TimeUnit.SECONDS).setBackoffCriteria(BackoffPolicy.EXPONENTIAL,20,TimeUnit.SECONDS).build();
            WorkManager.getInstance(getContext()).enqueueUniqueWork(name,ExistingWorkPolicy.REPLACE,req);
            call.resolve();
        }catch(Exception e){call.reject("Background upload not scheduled.");}
    }
    @PluginMethod public void cancel(PluginCall call){
        String id=call.getString("id");
        if(!slot(id)){call.reject("Invalid slot");return;}
        String name=work(id);
        WorkManager.getInstance(getContext()).cancelUniqueWork(name);
        new File(directory(getContext()),name+".job").delete();
        call.resolve();
    }
}
