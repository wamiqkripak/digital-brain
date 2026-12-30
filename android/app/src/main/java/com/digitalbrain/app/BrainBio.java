package com.digitalbrain.app;

import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import java.security.KeyStore;
import java.nio.charset.StandardCharsets;

@CapacitorPlugin(name="BrainBio")
public class BrainBio extends Plugin {
    private static final String KEY="brain.v2.biometric";
    private boolean active;
    private SharedPreferences prefs(){return getContext().getSharedPreferences(KEY,0);}
    private KeyStore store() throws Exception {KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);return ks;}
    @PluginMethod public void status(PluginCall call){
        JSObject obj=new JSObject();
        obj.put("available",BiometricManager.from(getContext()).canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG)==BiometricManager.BIOMETRIC_SUCCESS);
        obj.put("enabled",prefs().contains("secret"));call.resolve(obj);
    }
    @PluginMethod public void disable(PluginCall call){
        try{store().deleteEntry(KEY);prefs().edit().clear().apply();call.resolve();}
        catch(Exception e){call.reject("Unable to clear biometric key.");}
    }
    @PluginMethod public void enroll(PluginCall call){prompt(call,true);}
    @PluginMethod public void read(PluginCall call){prompt(call,false);}
    private void prompt(PluginCall call,boolean enrolling){
        getActivity().runOnUiThread(()->{
            if(active){call.reject("Unlock in progress.");return;}
            active=true;
            try{
                Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
                if(enrolling){
                    KeyGenerator gen=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
                    gen.init(new KeyGenParameterSpec.Builder(KEY,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
                      .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                      .setKeySize(256).setUserAuthenticationRequired(true).setInvalidatedByBiometricEnrollment(true).build());
                    cipher.init(Cipher.ENCRYPT_MODE,gen.generateKey());
                }else{
                    cipher.init(Cipher.DECRYPT_MODE,store().getKey(KEY,null),new GCMParameterSpec(128,Base64.decode(prefs().getString("iv",""),Base64.NO_WRAP)));
                }
                BiometricPrompt prompt=new BiometricPrompt(getActivity(),ContextCompat.getMainExecutor(getContext()),new BiometricPrompt.AuthenticationCallback(){
                    @Override public void onAuthenticationError(int code,CharSequence error){active=false;call.reject("Biometric check stopped. Use your passphrase.");}
                    @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result){
                        active=false;
                        try{
                            Cipher c=result.getCryptoObject().getCipher();
                            JSObject data=new JSObject();
                            if(enrolling){
                                byte[] encrypted=c.doFinal(call.getString("secret").getBytes(StandardCharsets.UTF_8));
                                prefs().edit().putString("iv",Base64.encodeToString(c.getIV(),Base64.NO_WRAP)).putString("secret",Base64.encodeToString(encrypted,Base64.NO_WRAP)).apply();
                            }else{
                                data.put("secret",new String(c.doFinal(Base64.decode(prefs().getString("secret",""),Base64.NO_WRAP)),StandardCharsets.UTF_8));
                            }
                            call.resolve(data);
                        }catch(Exception e){call.reject("Unlock with your passphrase and re-enable biometrics.");}
                    }
                });
                prompt.authenticate(new BiometricPrompt.PromptInfo.Builder().setTitle(enrolling?"Enable biometric unlock":"Unlock Digital Brain")
                  .setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG).setNegativeButtonText("Cancel").build(),new BiometricPrompt.CryptoObject(cipher));
            }catch(Exception e){active=false;call.reject("Use your passphrase. Strong biometric authentication is unavailable.");}
        });
    }
}
