package app.shaderoutes;

import android.app.Activity;
import android.graphics.Rect;
import android.view.View;
import android.webkit.WebView;
import androidx.core.util.Consumer;
import androidx.window.java.layout.WindowInfoTrackerCallbackAdapter;
import androidx.window.layout.DisplayFeature;
import androidx.window.layout.FoldingFeature;
import androidx.window.layout.WindowInfoTracker;
import androidx.window.layout.WindowLayoutInfo;
import org.json.JSONException;
import org.json.JSONObject;

final class FoldPostureBridge {
    private final Activity activity;
    private final WebView web;
    private final Consumer<WindowLayoutInfo> listener = this::onLayout;
    private final View.OnLayoutChangeListener sizeListener=(v,l,t,r,b,ol,ot,or,ob)->publish(false);
    private WindowInfoTrackerCallbackAdapter tracker;
    private WindowLayoutInfo latest;
    private boolean started, subscribed, available, pageReady, destroyed;
    private String sent;

    FoldPostureBridge(Activity activity, WebView web){
        this.activity=activity;this.web=web;web.addOnLayoutChangeListener(sizeListener);
    }

    void start(){
        if(destroyed||started)return;
        started=true;latest=null;sent=null;
        try{
            if(tracker==null)tracker=new WindowInfoTrackerCallbackAdapter(WindowInfoTracker.getOrCreate(activity));
            available=true;
            tracker.addWindowLayoutInfoListener(activity,activity::runOnUiThread,listener);
            subscribed=true;
        }catch(RuntimeException|LinkageError ignored){
            available=false;subscribed=false;latest=null;
        }
        publish(false);
    }

    void stop(){
        if(!started)return;
        started=false;latest=null;sent=null;
        if(subscribed){
            try{tracker.removeWindowLayoutInfoListener(listener);}catch(RuntimeException|LinkageError ignored){}
            subscribed=false;
        }
    }

    void destroy(){
        stop();
        destroyed=true;pageReady=false;web.removeOnLayoutChangeListener(sizeListener);
    }

    void pageLoading(){pageReady=false;sent=null;}
    void pageFinished(){
        pageReady=true;publish(true);
    }

    private void onLayout(WindowLayoutInfo info){
        if(!started||destroyed)return;
        latest=info;
        publish(false);
    }

    private FoldPostureGeometry.Bounds toWeb(FoldingFeature folding,boolean horizontal,int[] offset,int w,int h){
        final Rect box=folding.getBounds();
        return FoldPostureGeometry.local(new FoldPostureGeometry.Bounds(box.left,box.top,box.right,box.bottom),offset[0],offset[1],w,h,horizontal);
    }

    private void publish(boolean force){
        if(!started||!pageReady||destroyed||activity.isDestroyed())return;
        final int w=web.getWidth(),h=web.getHeight();
        final float density=web.getResources().getDisplayMetrics().density;
        if(w<=0||h<=0||density<=0||!Float.isFinite(density))return;
        final int[] offset=new int[2];web.getLocationInWindow(offset);
        String state="UNKNOWN",orientation="UNKNOWN",reason=available?(latest==null?"awaiting_layout":"no_feature"):"unavailable";
        FoldPostureGeometry.Bounds bounds=null;
        int priority=-1;
        if(latest!=null)for(DisplayFeature f:latest.getDisplayFeatures()){
            if(!(f instanceof FoldingFeature))continue;
            final FoldingFeature fold=(FoldingFeature)f;
            final boolean horizontal=FoldingFeature.Orientation.HORIZONTAL.equals(fold.getOrientation());
            final boolean vertical=FoldingFeature.Orientation.VERTICAL.equals(fold.getOrientation());
            final boolean half=FoldingFeature.State.HALF_OPENED.equals(fold.getState());
            final boolean flat=FoldingFeature.State.FLAT.equals(fold.getState());
            if(!horizontal&&!vertical||!half&&!flat)continue;
            final FoldPostureGeometry.Bounds local=toWeb(fold,horizontal,offset,w,h);
            if(local==null){if(bounds==null)reason="outside_webview";continue;}
            final int score=half&&horizontal?3:half?2:horizontal?1:0;
            if(score<=priority)continue;
            priority=score;bounds=local;
            orientation=horizontal?"HORIZONTAL":"VERTICAL";
            state=half?"HALF_OPENED":"FLAT";reason="feature";
        }
        try{
            final JSONObject payload=new JSONObject();
            payload.put("state",state);payload.put("orientation",orientation);
            payload.put("reason",reason);payload.put("unit","dp");
            payload.put("viewport",new JSONObject().put("width",w/(double)density).put("height",h/(double)density));
            payload.put("bounds",bounds==null?JSONObject.NULL:new JSONObject()
                .put("left",bounds.left/(double)density).put("top",bounds.top/(double)density)
                .put("right",bounds.right/(double)density).put("bottom",bounds.bottom/(double)density));
            final String body=payload.toString();
            if(!force&&body.equals(sent))return;
            sent=body;
            web.evaluateJavascript("if(typeof window.shadeFoldPosture==='function')window.shadeFoldPosture("+JSONObject.quote(body)+")",null);
        }catch(JSONException ignored){}
    }
}
