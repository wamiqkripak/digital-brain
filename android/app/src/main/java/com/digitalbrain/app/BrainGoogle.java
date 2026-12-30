package com.digitalbrain.app;

import android.app.Activity;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.auth.api.identity.*;
import com.google.android.gms.common.api.Scope;
import java.util.*;

@CapacitorPlugin(name="BrainGoogle")
public class BrainGoogle extends Plugin {
    private ActivityResultLauncher<IntentSenderRequest> launcher;
    private PluginCall pending;
    @Override public void load(){
        launcher=getActivity().registerForActivityResult(new ActivityResultContracts.StartIntentSenderForResult(), result->{
            if(pending==null)return;
            if(result.getResultCode()!=Activity.RESULT_OK){fail("Google access cancelled.");return;}
            try{complete(Identity.getAuthorizationClient(getActivity()).getAuthorizationResultFromIntent(result.getData()));}
            catch(Exception e){fail("Google authorization failed. Check the Android OAuth registration.");}
        });
    }
    private void fail(String message){
        if(pending!=null){pending.reject(message);pending=null;}
    }
    private void complete(AuthorizationResult result){
        if(pending==null)return;
        try{
            if(result.hasResolution()){
                if(!pending.getBoolean("interactive", false)){fail("Reconnect Google to continue.");return;}
                launcher.launch(new IntentSenderRequest.Builder(result.getPendingIntent()).build());
            }else if(result.getAccessToken()!=null){
                JSObject data=new JSObject();data.put("token",result.getAccessToken());
                pending.resolve(data);pending=null;
            }else fail("No Google access granted.");
        }catch(Exception e){fail("Could not open the Google permission screen.");}
    }
    @PluginMethod public void authorize(PluginCall call){
        getActivity().runOnUiThread(()->{
            if(pending!=null){call.reject("Another Google prompt is open.");return;}
            String scope;
            switch(call.getString("service","")){
                case "both":case "gmail":scope="gmail.readonly";break;
                case "drive":scope="drive.readonly";break;
                case "backup":scope="drive.appdata";break;
                default:call.reject("Unsupported Google permission.");return;
            }
            pending=call;
            List<Scope> requested=new ArrayList<>();
            requested.add(new Scope("https://www.googleapis.com/auth/"+scope));
            if("both".equals(call.getString("service")))requested.add(new Scope("https://www.googleapis.com/auth/drive.readonly"));
            AuthorizationRequest.Builder builder=AuthorizationRequest.builder().setRequestedScopes(requested);
            String email=call.getString("email","");
            if(!email.isEmpty())builder.setAccount(new android.accounts.Account(email,"com.google"));
            AuthorizationRequest request=builder.build();
            Identity.getAuthorizationClient(getActivity()).authorize(request)
                .addOnSuccessListener(this::complete)
                .addOnFailureListener(e->fail("Google authorization unavailable. Check Play services and the package plus certificate registration."));
        });
    }
}
