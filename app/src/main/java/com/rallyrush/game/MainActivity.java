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
        v.addJavascriptInterface(new ReportBridge(), "RRNativeReports");
        v.loadUrl(ENTRY);
        if (!foreground) v.onPause();
    }
    private static final int PICK_REPORT_FOLDER = 6601;
    private android.net.Uri reportFolder;
    private boolean pickingReportFolder;
    private final java.util.concurrent.ExecutorService reportWriter = java.util.concurrent.Executors.newSingleThreadExecutor();
    private void reportStatus(String message) {
        runOnUiThread(() -> { if(game!=null) game.evaluateJavascript("window.RRDiagnostics?.saveStatus("+org.json.JSONObject.quote(message)+")",null); });
    }
    private final class ReportBridge {
        @JavascriptInterface public void chooseFolder() {
            runOnUiThread(() -> {
                if(pickingReportFolder) return;
                try {
                    android.content.Intent i = new android.content.Intent(android.content.Intent.ACTION_OPEN_DOCUMENT_TREE);
                    i.addFlags(android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION | android.content.Intent.FLAG_GRANT_WRITE_URI_PERMISSION | android.content.Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
                    pickingReportFolder=true;
                    startActivityForResult(i,PICK_REPORT_FOLDER);
                } catch(Exception e) { pickingReportFolder=false; reportStatus("Folder picker unavailable"); }
            });
        }
        @JavascriptInterface public String folder() {
            return getPreferences(MODE_PRIVATE).getString("reportFolder","");
        }
        @JavascriptInterface public void save(String json) {
            if(json==null || json.length()>4000000) { reportStatus("Report too large"); return; }
            String folder=folder();
            if(folder.isEmpty()) { reportStatus("Choose a folder first"); return; }
            reportWriter.execute(() -> {
                android.net.Uri file=null;
                try {
                    android.net.Uri tree=android.net.Uri.parse(folder);
                    android.net.Uri parent=android.provider.DocumentsContract.buildDocumentUriUsingTree(tree,android.provider.DocumentsContract.getTreeDocumentId(tree));
                    String name="RallyRush-Diagnostic-"+System.currentTimeMillis()+".json";
                    file=android.provider.DocumentsContract.createDocument(getContentResolver(),parent,"application/json",name);
                    if(file==null) throw new IOException("Cannot create report");
                    try(java.io.OutputStream out=getContentResolver().openOutputStream(file,"w")) {
                        if(out==null) throw new IOException("Cannot open report");
                        out.write(json.getBytes(java.nio.charset.StandardCharsets.UTF_8));
                    }
                    reportStatus("Saved: "+name);
                } catch(Exception e) {
                    if(file!=null) try { android.provider.DocumentsContract.deleteDocument(getContentResolver(),file); } catch(Exception ignored){}
                    reportStatus("Save failed. Check folder access and free space.");
                }
            });
        }
    }
    @Override protected void onActivityResult(int request,int result,android.content.Intent data) {
        super.onActivityResult(request,result,data);
        if(request!=PICK_REPORT_FOLDER) return;
        pickingReportFolder=false;
        if(result!=RESULT_OK || data==null || data.getData()==null) { reportStatus("Folder selection cancelled"); return; }
        try {
            android.net.Uri uri=data.getData();
            int flags=data.getFlags() & (android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION | android.content.Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            if((flags & android.content.Intent.FLAG_GRANT_WRITE_URI_PERMISSION)==0) throw new SecurityException();
            getContentResolver().takePersistableUriPermission(uri,flags);
            getPreferences(MODE_PRIVATE).edit().putString("reportFolder",uri.toString()).apply();
            reportStatus("Folder selected: "+android.provider.DocumentsContract.getTreeDocumentId(uri));
        } catch(Exception e) { reportStatus("Folder permission not granted"); }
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
    @Override protected void onDestroy() { reportWriter.shutdown(); disposeGame(); super.onDestroy(); }
}
