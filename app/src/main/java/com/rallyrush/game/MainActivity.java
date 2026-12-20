package com.rallyrush.game;

import android.app.Activity;
import android.app.AlertDialog;
import android.os.Bundle;
import android.os.Build;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.*;
import android.widget.FrameLayout;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Collections;

/** Native lifecycle and offline asset host; game renderer remains WebGL. */
public final class MainActivity extends Activity {
    private static final String HOST = "rallyrush.local";
    private static final String ENTRY = "https://" + HOST + "/index.html";
    private WebView game;
    private FrameLayout root;
    private boolean foreground;
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        root = new FrameLayout(this);
        root.setBackgroundColor(0xff101820);
        setContentView(root);
        immersive();
        createGame();
    }
    private void immersive() {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) { c.hide(WindowInsets.Type.systemBars()); c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE); }
        } else getWindow().getDecorView().setSystemUiVisibility(5894);
    }
    private void createGame() {
        disposeGame(); root.removeAllViews();
        WebView v = new WebView(this); game = v;
        v.setBackgroundColor(0xff101820);
        v.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings s = v.getSettings();
        s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false); s.setAllowContentAccess(false);
        s.setBlockNetworkLoads(false); s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setMediaPlaybackRequiresUserGesture(true);
        s.setSupportMultipleWindows(false); s.setJavaScriptCanOpenWindowsAutomatically(false);
        v.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest r) { return !allowed(r); }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest r) {
                if (!allowed(r) || !"GET".equals(r.getMethod())) return denied();
                String p = r.getUrl().getPath();
                if (p == null || !p.startsWith("/") || p.contains("..") || p.contains("\\")) return denied();
                p = p.substring(1); if (p.isEmpty()) p = "index.html";
                if (!p.equals("index.html") && !p.startsWith("resources/")) return denied();
                String mime = p.endsWith(".html") ? "text/html" : p.endsWith(".js") ? "application/javascript" : p.endsWith(".jpg") ? "image/jpeg" : p.endsWith(".png") ? "image/png" : p.endsWith(".wav") ? "audio/wav" : "application/octet-stream";
                try { return new WebResourceResponse(mime, mime.equals("text/html") || mime.equals("application/javascript") ? "UTF-8" : null, getAssets().open(p)); }
                catch (IOException e) { return denied(); }
            }
            @Override public void onReceivedError(WebView view, WebResourceRequest r, WebResourceError e) { if (r.isForMainFrame() && game == view) showRecovery("Game could not load"); }
            @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) { if (game == view) showRecovery("Graphics process stopped. Restart the game."); return true; }
        });
        root.addView(v, new FrameLayout.LayoutParams(-1,-1));
        v.loadUrl(ENTRY);
        if (!foreground) v.onPause();
    }
    private static boolean allowed(WebResourceRequest r) { return "https".equals(r.getUrl().getScheme()) && HOST.equals(r.getUrl().getHost()) && (r.getUrl().getPort() == -1 || r.getUrl().getPort() == 443); }
    private static WebResourceResponse denied() { return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", Collections.emptyMap(), new ByteArrayInputStream(new byte[0])); }
    private void disposeGame() { if (game != null) { WebView old = game; game = null; root.removeView(old); old.destroy(); } }
    private void showRecovery(String message) {
        disposeGame(); root.removeAllViews();
        LinearLayout panel = new LinearLayout(this); panel.setOrientation(LinearLayout.VERTICAL); panel.setGravity(android.view.Gravity.CENTER);
        TextView text = new TextView(this); text.setText(message); text.setTextColor(0xffffffff); panel.addView(text);
        Button retry = new Button(this); retry.setText("Restart RallyRush"); retry.setOnClickListener(v -> createGame()); panel.addView(retry);
        root.addView(panel, new FrameLayout.LayoutParams(-1,-1));
    }
    private void pauseGame() { if (game != null) game.evaluateJavascript("window.pauseRally?.();window.dispatchEvent(new Event('blur'));", null); }
    @Override protected void onPause() { foreground=false; pauseGame(); if(game!=null) game.onPause(); super.onPause(); }
    @Override protected void onResume() { super.onResume(); foreground=true; if(game!=null) game.onResume(); immersive(); }
    @Override public void onWindowFocusChanged(boolean focus) { super.onWindowFocusChanged(focus); if(focus) immersive(); else pauseGame(); }
    @Override public void onBackPressed() { pauseGame(); new AlertDialog.Builder(this).setTitle("RallyRush").setMessage("Exit game?").setNegativeButton("Continue",(d,w)->immersive()).setPositiveButton("Exit",(d,w)->finish()).show(); }
    @Override protected void onDestroy() { disposeGame(); super.onDestroy(); }
}
