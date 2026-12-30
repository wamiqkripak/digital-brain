package com.digitalbrain.app;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(android.os.Bundle state) {
        registerPlugin(LocalVoice.class);
        registerPlugin(BrainBio.class);
        registerPlugin(BrainGoogle.class);
        registerPlugin(BrainTransfer.class);
        registerPlugin(BrainGallery.class);
        getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE);
        super.onCreate(state);
        android.webkit.WebView.setWebContentsDebuggingEnabled(false);
        getBridge().getWebView().getSettings().setAllowFileAccess(false);
    }
}
