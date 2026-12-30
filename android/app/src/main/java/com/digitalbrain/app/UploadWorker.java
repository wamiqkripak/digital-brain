package com.digitalbrain.app;
import android.content.Context;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import java.io.*;
import java.net.URL;
import javax.net.ssl.HttpsURLConnection;

public class UploadWorker extends Worker {
    public UploadWorker(Context context, WorkerParameters params){super(context,params);}
    @Override public Result doWork(){
        String slot=getInputData().getString("slot"),ticket=getInputData().getString("ticket");
        if(slot==null||ticket==null||!slot.matches("brain-auto-[a-zA-Z0-9_-]+\\.brain"))return Result.failure();
        File job=new File(BrainTransfer.directory(getApplicationContext()),slot+".job");
        if(!job.exists())return Result.success();
        HttpsURLConnection conn=null;
        boolean cleanup=false;
        try(DataInputStream in=new DataInputStream(new BufferedInputStream(new FileInputStream(job)))){
            if(!ticket.equals(in.readUTF()))return Result.success();
            String id=in.readUTF(),address=in.readUTF(),key=in.readUTF();long until=in.readLong();
            if(!BrainTransfer.valid(id,address,key,until)||!slot.equals(BrainTransfer.work(id))){
                cleanup=true;return Result.failure();
            }
            conn=(HttpsURLConnection)new URL(address).openConnection();
            conn.setConnectTimeout(12000);conn.setReadTimeout(50000);conn.setInstanceFollowRedirects(false);
            conn.setRequestMethod("PUT");conn.setDoOutput(true);
            conn.setRequestProperty("Content-Type","application/octet-stream");
            conn.setRequestProperty("apikey",key);conn.setRequestProperty("x-upsert","true");
            conn.setRequestProperty("Cache-Control","max-age=0");conn.setChunkedStreamingMode(65536);
            try(OutputStream out=conn.getOutputStream()){
                byte[] buffer=new byte[65536];int n;
                while((n=in.read(buffer))!=-1){
                    if(isStopped())return Result.retry();
                    out.write(buffer,0,n);
                }
            }
            int status=conn.getResponseCode();
            if(status>=500||status==429||status==408)return Result.retry();
            cleanup=true;
            return status>=200&&status<300?Result.success():Result.failure();
        }catch(IOException e){return getRunAttemptCount()<10?Result.retry():Result.failure();}
        finally{
            if(conn!=null)conn.disconnect();
            if(cleanup&&!isStopped()){
                try(DataInputStream check=new DataInputStream(new FileInputStream(job))){
                    if(ticket.equals(check.readUTF()))job.delete();
                }catch(IOException ignored){}
            }
        }
    }
}
