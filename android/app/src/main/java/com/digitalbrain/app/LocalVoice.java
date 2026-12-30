package com.digitalbrain.app;

import android.Manifest;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import com.getcapacitor.*;
import com.getcapacitor.annotation.*;
import java.util.ArrayList;

@CapacitorPlugin(name="LocalVoice",permissions=@Permission(alias="speech",strings={Manifest.permission.RECORD_AUDIO}))
public class LocalVoice extends Plugin {
    private SpeechRecognizer recognizer;
    private PluginCall pending;
    private static final String UNAVAILABLE = "Offline voice is unavailable. Install an English speech model on your device or type instead.";
    @PluginMethod public void listen(PluginCall call) {
        if (Build.VERSION.SDK_INT < 31 || !SpeechRecognizer.isOnDeviceRecognitionAvailable(getContext())) {
            call.reject(UNAVAILABLE); return;
        }
        if (getPermissionState("speech") != PermissionState.GRANTED) {
            requestPermissionForAlias("speech",call,"granted"); return;
        }
        start(call);
    }
    @PermissionCallback private void granted(PluginCall call) {
        if (getPermissionState("speech") == PermissionState.GRANTED) start(call);
        else call.reject("Microphone access denied. Type a search instead.");
    }
    private void finish(String text,String error) {
        PluginCall call=pending;
        pending=null;
        if (recognizer != null) { recognizer.destroy(); recognizer=null; }
        if (call==null) return;
        if (error!=null) { call.reject(error); return; }
        JSObject result=new JSObject(); result.put("text",text); call.resolve(result);
    }
    private void start(PluginCall call) {
        getActivity().runOnUiThread(()->{
            if (pending!=null) {call.reject("Voice search already active.");return;}
            pending=call;
            try {
                recognizer=SpeechRecognizer.createOnDeviceSpeechRecognizer(getContext());
                recognizer.setRecognitionListener(new RecognitionListener(){
                    public void onReadyForSpeech(Bundle b){}
                    public void onBeginningOfSpeech(){}
                    public void onRmsChanged(float f){}
                    public void onBufferReceived(byte[] buffer){}
                    public void onEndOfSpeech(){}
                    public void onPartialResults(Bundle b){}
                    public void onEvent(int e,Bundle b){}
                    public void onError(int e){finish(null,(e==7||e==6)?"Nothing heard. Please try again.":UNAVAILABLE);}
                    public void onResults(Bundle b){
                        ArrayList<String> values=b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                        if(values==null||values.isEmpty()) finish(null,"No speech detected.");
                        else finish(values.get(0),null);
                    }
                });
                Intent i=new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                i.putExtra(RecognizerIntent.EXTRA_LANGUAGE,"en-US");
                i.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE,true);
                recognizer.startListening(i);
            } catch(Exception e) { finish(null,UNAVAILABLE); }
        });
    }
    @Override protected void handleOnStop(){if(pending!=null) finish(null,"Voice search stopped.");}
}
