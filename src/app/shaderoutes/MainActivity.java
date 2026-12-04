package app.shaderoutes;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.*;
import org.json.JSONObject;
import java.io.*;
import java.net.*;
import javax.net.ssl.HttpsURLConnection;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

public final class MainActivity extends Activity {
    private static final String HOST="appassets.androidplatform.net";
    private static final int PICK=31, EXPORT_AREA=34;
    private String pendingAreaExport;
    private WebView web;
    private long lastUiFeedback;
    private long exitBackAt=-1, queuedBackAt=-1;
    private int backGeneration=0;
    private boolean backCheckPending=false;
    private android.widget.Toast exitToast;
    private void resetBackExit() {
        backGeneration++;
        backCheckPending=false;
        queuedBackAt=-1;
        exitBackAt=-1;
        if(exitToast!=null){exitToast.cancel();exitToast=null;}
    }
    private void handleAndroidBack() {
        handleBackAt(android.os.SystemClock.elapsedRealtime());
    }
    private void handleBackAt(long pressedAt) {
        if(isFinishing()||isDestroyed())return;
        if(backCheckPending){queuedBackAt=pressedAt;return;}
        final int generation=backGeneration;
        if(web==null){finish();return;}
        backCheckPending=true;
        web.evaluateJavascript("typeof window.shadeHandleBack==='function' && window.shadeHandleBack()===true", result->{
            if(generation!=backGeneration||isFinishing()||isDestroyed())return;
            backCheckPending=false;
            final long queued=queuedBackAt;
            queuedBackAt=-1;
            if("true".equals(result)){resetBackExit();}
            else if(exitBackAt>=0&&pressedAt-exitBackAt<=2000){resetBackExit();finish();return;}
            else{
                exitBackAt=pressedAt;
                if(exitToast!=null)exitToast.cancel();
                exitToast=android.widget.Toast.makeText(this,"Ещё раз «Назад» для выхода",android.widget.Toast.LENGTH_SHORT);
                exitToast.show();
            }
            if(queued>=0)handleBackAt(queued);
        });
    }
    @Override public void onBackPressed(){handleAndroidBack();}
    @android.annotation.TargetApi(33)
    private static final class BackApi33 {
        static void register(Activity activity,Runnable action){
            activity.getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,action::run);
        }
    }
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        pendingAreaExport=state==null?null:state.getString("exportArea");
        areaOwner=new java.lang.ref.WeakReference<>(this);
        getWindow().setStatusBarColor(Color.rgb(20,40,37));
        getWindow().setNavigationBarColor(Color.rgb(20,40,37));
        web=new WebView(this);
        web.setBackgroundColor(Color.rgb(20,40,37));
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.addJavascriptInterface(bridge,"Shade");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return true;}
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
                Uri u=r.getUrl();
                if(!"https".equals(u.getScheme())||!HOST.equals(u.getHost()))return new WebResourceResponse("text/plain","UTF-8",new ByteArrayInputStream(new byte[0]));
                String path=u.getPath();
                try {
                    if("/user/preview.json".equals(path)){
                        byte[] p=preview;
                        return new WebResourceResponse("application/json","UTF-8",new ByteArrayInputStream(p==null?"null".getBytes(StandardCharsets.UTF_8):p));
                    }
                    if(path!=null&&path.matches("/user/r[0-9a-f]{16}[.]json")){
                        File f=new File(new File(getFilesDir(),"regions"),path.substring(6));
                        return new WebResourceResponse("application/json","UTF-8",f.isFile()?new FileInputStream(f):new ByteArrayInputStream("null".getBytes(StandardCharsets.UTF_8)));
                    }
                    if("/user/area.json".equals(path)){
                        File f=new File(getFilesDir(),"area.json");
                        if(!f.isFile()) return new WebResourceResponse("application/json","UTF-8",new ByteArrayInputStream("null".getBytes(StandardCharsets.UTF_8)));
                        return new WebResourceResponse("application/json","UTF-8",new FileInputStream(f));
                    }
                    if (!isBundledAsset(path,"app.shaderoutes.gl".equals(getPackageName()))) return null;
                    String mime=path.endsWith(".ttf")?"font/ttf":path.endsWith(".html")?"text/html":path.endsWith(".js")?"application/javascript":path.endsWith(".css")?"text/css":path.endsWith(".gif")?"image/gif":path.endsWith(".png")?"image/png":path.endsWith(".webp")?"image/webp":"application/json";
                    return new WebResourceResponse(mime,(mime.startsWith("image/")||mime.startsWith("font/"))?null:"UTF-8",getAssets().open(path.substring(1)));
                } catch(IOException e){return null;}
            }
        });
        setContentView(web);
        web.setOnTouchListener((v,e)->{if(e.getActionMasked()==android.view.MotionEvent.ACTION_DOWN)resetBackExit();return false;});
        if(android.os.Build.VERSION.SDK_INT>=33)BackApi33.register(this,this::handleAndroidBack);
        web.loadUrl("https://"+HOST+"/index.html");
    }
    static boolean isBundledAsset(String path,boolean gl) {
        if (path==null) return false;
        if (path.matches("/eva-(calm|wink|warm|night|happy|think)[.](gif|png)")) return true;
        switch(path) {
            case "/index.html": case "/navigation-search.js": case "/app.js": case "/styles.css": case "/lubertsy.json":
            case "/engine.js": case "/map-worker.js": case "/map-style.js": case "/sheet.js":
            case "/gps-marker-meshes.js": case "/gps-marker-eva.js": case "/gps-markers.js":
            case "/gps-marker-full.png": case "/gps-marker-portrait.webp":
            case "/adaptive.css": case "/adaptive.js": case "/map-themes.js": case "/map-light.js": case "/compass.js": case "/gps.js": case "/terrain.js": case "/abkhazia.json": case "/mashuk.json": case "/zheleznovodsk.json": case "/tiergarten.json": case "/zaryadye.json": case "/galitsky.json":
            case "/fonts/Ubuntu-Regular.ttf": case "/fonts/Ubuntu-Medium.ttf":
            case "/fonts/Ubuntu-Bold.ttf": case "/fonts/Ubuntu-Italic.ttf":
            case "/variant.js": case "/eva-egg.js": return true;
            case "/shadow-union.js": case "/polygon-clipping.js": case "/gl.js": case "/maplibre-gl.js": case "/maplibre-gl.css": case "/gl-terrain.js": return gl;
            default: return false;
        }
    }
    private void event(String fn,String arg) {
        runOnUiThread(()->{if(!isDestroyed()){String target="window["+JSONObject.quote(fn)+"]";web.evaluateJavascript("if(typeof "+target+"==='function')"+target+"("+JSONObject.quote(arg)+")",null);}});
    }
    private byte[] read(InputStream in,int limit) throws IOException {
        try(InputStream src=in;ByteArrayOutputStream b=new ByteArrayOutputStream()){
            byte[] t=new byte[32768]; int n; while((n=src.read(t))>=0){ if(b.size()+n>limit)throw new IOException("too large");b.write(t,0,n); } return b.toByteArray();
        }
    }

    private static final int GPS_PERMISSION=32;
    private static final long MAX_FIX_AGE_NANOS=15_000_000_000L;
    private boolean tracking=false,gpsForeground=false,gpsPermissionPending=false,gpsStartAfterPermission=false;
    private android.location.Location bestFix;
    private final java.util.Set<String> subscribedProviders=new java.util.HashSet<>();
    private final android.os.Handler locationHandler=new android.os.Handler(android.os.Looper.getMainLooper());
    private final android.location.LocationListener locationListener=new android.location.LocationListener(){
        @Override public void onLocationChanged(android.location.Location fix){acceptFix(fix);}
        @Override public void onProviderEnabled(String provider){}
        @Override public void onProviderDisabled(String provider){
            if(!tracking)return;
            android.location.LocationManager manager=locationManager();
            if(manager!=null)for(String used:subscribedProviders){
                try{if(manager.isProviderEnabled(used))return;}catch(RuntimeException ignored){}
            }
            locationError("Источники геопозиции выключены. Включи их и снова нажми на кнопку.");
        }
        @Override public void onStatusChanged(String provider,int status,Bundle extras){}
    };
    private final Runnable locationTimeout=()->{
        if(tracking&&bestFix==null)locationError("Не удалось найти геопозицию. Выйди на открытое место и попробуй снова.");
    };
    private final Runnable gpsWaitHint=()->{
        if(tracking&&bestFix==null)gpsStatus("searching","Жду сигнал GPS. Без сети первая точка может появиться не сразу.");
    };
    private android.location.LocationManager locationManager(){
        return (android.location.LocationManager)getSystemService(LOCATION_SERVICE);
    }
    private boolean permitted(String p){return checkSelfPermission(p)==android.content.pm.PackageManager.PERMISSION_GRANTED;}
    private boolean fineLocation(){return permitted(android.Manifest.permission.ACCESS_FINE_LOCATION);}
    private boolean anyLocation(){return fineLocation()||permitted(android.Manifest.permission.ACCESS_COARSE_LOCATION);}
    private void gpsStatus(String state,String message){
        try{
            event("gpsStatus",new JSONObject().put("state",state).put("message",message).toString());
        }catch(org.json.JSONException ignored){}
    }
    private void locationError(String message){
        stopLocation();
        gpsStatus("error",message);
        event("gpsError",message);
    }
    private void locate(){
        if(!gpsForeground)return;
        if(!anyLocation()){
            if(gpsPermissionPending)return;
            gpsPermissionPending=true;
            requestPermissions(new String[]{android.Manifest.permission.ACCESS_FINE_LOCATION,android.Manifest.permission.ACCESS_COARSE_LOCATION},GPS_PERMISSION);
            return;
        }
        startLocation();
    }
    private static boolean recent(android.location.Location fix){
        if(fix==null||!worldPoint(fix.getLatitude(),fix.getLongitude()))return false;
        long age=android.os.SystemClock.elapsedRealtimeNanos()-fix.getElapsedRealtimeNanos();
        return age>=0&&age<=MAX_FIX_AGE_NANOS;
    }
    private static float confidence(android.location.Location fix){
        return fix.hasAccuracy()&&Float.isFinite(fix.getAccuracy())&&fix.getAccuracy()>=0?fix.getAccuracy():Float.POSITIVE_INFINITY;
    }
    private static Object gpsNumber(boolean known,float v){
        return known&&Float.isFinite(v)&&v>=0?Double.valueOf(v):JSONObject.NULL;
    }
    private void publishFix(android.location.Location fix){
        try{
            float accuracy=confidence(fix);
            float bearing=fix.getBearing();
            Object bearingValue=fix.hasBearing()&&Float.isFinite(bearing)?Double.valueOf(((bearing%360)+360)%360):JSONObject.NULL;
            event("gpsFix",new JSONObject().put("lat",fix.getLatitude()).put("lon",fix.getLongitude())
                .put("accuracy",Float.isFinite(accuracy)?accuracy:0)
                .put("speed",gpsNumber(fix.hasSpeed(),fix.getSpeed()))
                .put("speedAccuracy",gpsNumber(fix.hasSpeedAccuracy(),fix.getSpeedAccuracyMetersPerSecond()))
                .put("bearing",bearingValue)
                .put("bearingAccuracy",gpsNumber(fix.hasBearingAccuracy(),fix.getBearingAccuracyDegrees()))
                .put("time",fix.getTime()).toString());
        }catch(org.json.JSONException ignored){}
    }
    private void acceptFix(android.location.Location fix){
        if(!gpsForeground||!tracking||!recent(fix))return;
        if(bestFix!=null){
            long delta=fix.getElapsedRealtimeNanos()-bestFix.getElapsedRealtimeNanos();
            if(delta<=0)return;
            if(delta<8_000_000_000L&&confidence(fix)>Math.max(12,confidence(bestFix)*2))return;
        }
        boolean first=bestFix==null;
        bestFix=fix;
        if(compassWanted)rememberHeadingFix(fix);
        locationHandler.removeCallbacks(locationTimeout);
        locationHandler.removeCallbacks(gpsWaitHint);
        if(first)gpsStatus("active","");
        publishFix(fix);
    }
    static final class DirectionMath {
        static int[] screenAxes(int rotation){
            switch(rotation){
                case 1:return new int[]{android.hardware.SensorManager.AXIS_Y,android.hardware.SensorManager.AXIS_MINUS_X};
                case 2:return new int[]{android.hardware.SensorManager.AXIS_MINUS_X,android.hardware.SensorManager.AXIS_MINUS_Y};
                case 3:return new int[]{android.hardware.SensorManager.AXIS_MINUS_Y,android.hardware.SensorManager.AXIS_X};
                default:return new int[]{android.hardware.SensorManager.AXIS_X,android.hardware.SensorManager.AXIS_Y};
            }
        }
        static double azimuth(double magnetic,double declination){return ((magnetic+declination)%360+360)%360;}
    }
    private android.hardware.SensorManager compassSensors;
    private boolean compassWanted, compassRunning, compassFallback;
    private boolean courseWanted, courseOwnsGps, coursePermissionOnly;
    private boolean accelReady, magneticReady;
    private int magneticQuality;
    private int compassRotation=-1;
    private int[] compassAxes=DirectionMath.screenAxes(0);
    private long compassLastSent;
    private String compassState="";
    private final float[] compassMatrix=new float[9],screenMatrix=new float[9],compassAngles=new float[3];
    private final float[] compassAccel=new float[3],compassMagnetic=new float[3];
    private android.location.Location headingReferenceFix;
    private float headingDeclination;
    private long headingDeclinationAt;
    private static final long HEADING_REFERENCE_AGE=4*60*60*1000L;

    private void compassState(String state){
        if(state.equals(compassState))return;
        compassState=state;
        try{event("compassStatus",new JSONObject().put("state",state).toString());}catch(org.json.JSONException ignored){}
    }
    private boolean viableHeadingFix(android.location.Location fix,long now){
        if(fix==null||!worldPoint(fix.getLatitude(),fix.getLongitude())||Math.abs(fix.getLatitude())>82||
            !fix.hasAccuracy()||!Float.isFinite(fix.getAccuracy())||fix.getAccuracy()<0||fix.getAccuracy()>25000)return false;
        long age=now-fix.getTime();
        return age>=-1000&&age<=HEADING_REFERENCE_AGE;
    }
    private void rememberHeadingFix(android.location.Location fix){
        long now=System.currentTimeMillis();
        if(!viableHeadingFix(fix,now)||headingReferenceFix!=null&&fix.getTime()<headingReferenceFix.getTime())return;
        if(headingReferenceFix==null||headingReferenceFix.distanceTo(fix)>5000||now-headingDeclinationAt>HEADING_REFERENCE_AGE){
            float altitude=(float)(fix.hasAltitude()&&Double.isFinite(fix.getAltitude())?Math.max(-500,Math.min(9000,fix.getAltitude())):0);
            headingDeclination=new android.hardware.GeomagneticField((float)fix.getLatitude(),(float)fix.getLongitude(),altitude,now).getDeclination();
            headingDeclinationAt=now;
        }
        headingReferenceFix=new android.location.Location(fix);
    }
    private void cachedHeadingFix(){
        if(!anyLocation())return;
        long now=System.currentTimeMillis();
        if(viableHeadingFix(headingReferenceFix,now))return;
        android.location.LocationManager manager=locationManager();
        if(manager==null)return;
        android.location.Location best=null;
        try{
            for(String provider:manager.getProviders(true)){
                try{
                    android.location.Location f=manager.getLastKnownLocation(provider);
                    if(viableHeadingFix(f,now)&&(best==null||f.getTime()>best.getTime()))best=f;
                }catch(RuntimeException ignored){}
            }
        }catch(RuntimeException ignored){}
        if(best!=null)rememberHeadingFix(best);
    }
    private static void updateVector(float[] out,float[] sample,boolean recent){
        for(int i=0;i<3;i++)out[i]=recent?out[i]*.80f+sample[i]*.20f:sample[i];
    }
    private final android.hardware.SensorEventListener compassListener=new android.hardware.SensorEventListener(){
        @Override public void onAccuracyChanged(android.hardware.Sensor s,int accuracy){
            if(compassFallback&&s.getType()==android.hardware.Sensor.TYPE_MAGNETIC_FIELD)magneticQuality=accuracy;
        }
        @Override public void onSensorChanged(android.hardware.SensorEvent sample){
            if(!compassRunning||!compassWanted||!gpsForeground||sample.values.length<3)return;
            long now=android.os.SystemClock.elapsedRealtime();
            if(compassFallback){
                if(sample.sensor.getType()==android.hardware.Sensor.TYPE_ACCELEROMETER){
                    updateVector(compassAccel,sample.values,accelReady);accelReady=true;
                }else if(sample.sensor.getType()==android.hardware.Sensor.TYPE_MAGNETIC_FIELD){
                    updateVector(compassMagnetic,sample.values,magneticReady);magneticReady=true;magneticQuality=sample.accuracy;
                }
                if(!accelReady||!magneticReady||now-compassLastSent<100)return;
                compassLastSent=now;
                if(!android.hardware.SensorManager.getRotationMatrix(compassMatrix,null,compassAccel,compassMagnetic)){
                    compassState("unstable");return;
                }
                publishCompass(magneticQuality,false);
            }else{
                if(now-compassLastSent<100)return;
                compassLastSent=now;
                android.hardware.SensorManager.getRotationMatrixFromVector(compassMatrix,sample.values);
                float estimate=sample.values.length>4?sample.values[4]:-1f;
                publishCompass(sample.accuracy,Float.isFinite(estimate)&&estimate>Math.PI/4);
            }
        }
    };
    private void publishCompass(int accuracy,boolean poorEstimate){
        if(accuracy==android.hardware.SensorManager.SENSOR_STATUS_UNRELIABLE||poorEstimate){compassState("calibrate");return;}
        android.view.Display display=android.os.Build.VERSION.SDK_INT>=30?getDisplay():getWindowManager().getDefaultDisplay();
        int rotation=display==null?0:display.getRotation();
        if(rotation!=compassRotation){compassRotation=rotation;compassAxes=DirectionMath.screenAxes(rotation);}
        if(!android.hardware.SensorManager.remapCoordinateSystem(compassMatrix,compassAxes[0],compassAxes[1],screenMatrix)){
            compassState("unstable");return;
        }
        if(Math.hypot(screenMatrix[1],screenMatrix[4])<.20){compassState("tilt");return;}
        android.hardware.SensorManager.getOrientation(screenMatrix,compassAngles);
        double magnetic=Math.toDegrees(compassAngles[0]);
        if(!Double.isFinite(magnetic)){compassState("unstable");return;}
        long now=System.currentTimeMillis();
        boolean trueNorth=anyLocation()&&Float.isFinite(headingDeclination)&&viableHeadingFix(headingReferenceFix,now);
        double heading=DirectionMath.azimuth(magnetic,trueNorth?headingDeclination:0);
        compassState="active";
        try{
            event("compassFix",new JSONObject().put("heading",heading).put("reference",trueNorth?"true":"magnetic")
                .put("low",accuracy==android.hardware.SensorManager.SENSOR_STATUS_ACCURACY_LOW).put("time",now).toString());
        }catch(org.json.JSONException ignored){}
    }
    private void startCompass(){
        if(!compassWanted||!gpsForeground||compassRunning)return;
        cachedHeadingFix();
        compassSensors=(android.hardware.SensorManager)getSystemService(SENSOR_SERVICE);
        if(compassSensors==null){compassState("unavailable");return;}
        compassState("waiting");compassLastSent=0;compassFallback=false;
        try{
            for(int type:new int[]{android.hardware.Sensor.TYPE_ROTATION_VECTOR,android.hardware.Sensor.TYPE_GEOMAGNETIC_ROTATION_VECTOR}){
                android.hardware.Sensor s=compassSensors.getDefaultSensor(type);
                if(s!=null&&compassSensors.registerListener(compassListener,s,100000,locationHandler)){
                    compassRunning=true;return;
                }
            }
            android.hardware.Sensor a=compassSensors.getDefaultSensor(android.hardware.Sensor.TYPE_ACCELEROMETER);
            android.hardware.Sensor m=compassSensors.getDefaultSensor(android.hardware.Sensor.TYPE_MAGNETIC_FIELD);
            accelReady=false;magneticReady=false;magneticQuality=0;compassFallback=true;
            if(a!=null&&m!=null&&compassSensors.registerListener(compassListener,a,100000,locationHandler)&&
                compassSensors.registerListener(compassListener,m,100000,locationHandler)){
                compassRunning=true;return;
            }
        }catch(RuntimeException ignored){}
        stopCompass();compassState("unavailable");
    }
    private void stopCompass(){
        if(compassSensors!=null)try{compassSensors.unregisterListener(compassListener);}catch(RuntimeException ignored){}
        compassSensors=null;compassRunning=false;compassFallback=false;
    }
    private void setCourseSubscription(boolean wanted,boolean prompt){
        courseWanted=wanted;
        if(!wanted){
            if(courseOwnsGps){courseOwnsGps=false;if(tracking)dismissGps();}
            return;
        }
        if(tracking||!gpsForeground)return;
        courseOwnsGps=true;
        if(prompt){
            if(!anyLocation())coursePermissionOnly=true;
            locate();
        }else if(anyLocation())startLocation();
    }

    private void scheduleLocationWait(){
        locationHandler.removeCallbacks(locationTimeout);
        locationHandler.removeCallbacks(gpsWaitHint);
        locationHandler.postDelayed(locationTimeout,75_000L);
        locationHandler.postDelayed(gpsWaitHint,20_000L);
    }
    private void startLocation(){
        if(!gpsForeground)return;
        if(!anyLocation()){locationError("Разрешение на геопозицию не дано.");return;}
        if(tracking){
            if(recent(bestFix)){gpsStatus("active","");publishFix(bestFix);}
            else{
                bestFix=null;
                gpsStatus("searching","Ищу свежую геопозицию…");scheduleLocationWait();
            }
            return;
        }
        android.location.LocationManager lm=locationManager();
        if(lm==null||(android.os.Build.VERSION.SDK_INT>=28&&!lm.isLocationEnabled())){
            locationError("Включи геопозицию Android и нажми кнопку ещё раз.");return;
        }
        boolean fine=fineLocation();
        bestFix=null;tracking=true;subscribedProviders.clear();
        gpsStatus("searching",fine?"Ищу геопозицию…":"Ищу примерную геопозицию. Для работы GPS без сети разреши точную.");
        // Satellite GPS remains available without data when precise location is allowed.
        // Network fixes can fill the gap indoors, but do not replace a recent, more precise fix.
        java.util.ArrayList<String> providers=new java.util.ArrayList<>();
        if(fine)providers.add(android.location.LocationManager.GPS_PROVIDER);
        providers.add(android.location.LocationManager.NETWORK_PROVIDER);
        if(!fine&&android.os.Build.VERSION.SDK_INT>=31)providers.add(android.location.LocationManager.FUSED_PROVIDER);
        android.location.Location cached=null;
        for(String provider:providers)try{
            if(!lm.isProviderEnabled(provider))continue;
            lm.requestLocationUpdates(provider,1000L,2f,locationListener);
            subscribedProviders.add(provider);
            android.location.Location candidate=lm.getLastKnownLocation(provider);
            if(recent(candidate)&&(cached==null||confidence(candidate)<confidence(cached)))cached=candidate;
        }catch(RuntimeException ignored){}
        if(subscribedProviders.isEmpty()){
            locationError(fine?"Геопозиция недоступна. Проверь настройки Android."
                :"Нет источника примерной геопозиции. Для GPS без сети разреши точную геопозицию в настройках приложения.");return;
        }
        if(cached!=null)acceptFix(cached);
        if(bestFix==null)scheduleLocationWait();
    }
    private void stopLocation(){
        locationHandler.removeCallbacks(locationTimeout);
        locationHandler.removeCallbacks(gpsWaitHint);
        android.location.LocationManager lm=locationManager();
        if(tracking&&lm!=null)try{lm.removeUpdates(locationListener);}catch(RuntimeException ignored){}
        tracking=false;bestFix=null;subscribedProviders.clear();
    }
    private void dismissGps(){
        gpsStartAfterPermission=false;
        stopLocation();
        gpsStatus("stopped","Геопозиция выключена.");
    }
    @Override protected void onPause(){
        resetBackExit();
        gpsForeground=false;
        stopCompass();
        if(compassWanted)compassState("paused");
        if(tracking){
            stopLocation();
            gpsStatus("paused","Геопозиция на паузе. Для продолжения снова нажми кнопку.");
        }
        super.onPause();
    }
    @Override protected void onDestroy(){
        stopCompass();
        stopLocation();
        if(areaOwner.get()==this)areaOwner=new java.lang.ref.WeakReference<>(null);
        super.onDestroy();
    }
    @Override protected void onResume(){
        super.onResume();
        gpsForeground=true;
        if(gpsStartAfterPermission){
            gpsStartAfterPermission=false;startLocation();
        }else if(courseWanted&&anyLocation())startLocation();
        startCompass();
    }
    @Override public void onRequestPermissionsResult(int request,String[] permissions,int[] results){
        super.onRequestPermissionsResult(request,permissions,results);
        if(request!=GPS_PERMISSION)return;
        boolean requested=gpsPermissionPending;
        gpsPermissionPending=false;
        boolean skipCourse=coursePermissionOnly&&!courseWanted;
        coursePermissionOnly=false;
        if(!requested||skipCourse)return;
        if(!anyLocation())locationError("Разрешение на геопозицию не дано.");
        else if(gpsForeground)startLocation();
        else gpsStartAfterPermission=true;
    }


    private static final int PICK_AREA=33, MAX_AREA_BYTES=25000000, MAX_POINTS=105000, MAX_WAYS=30000;
    private static final String AREA_HINT=" Можно выбрать «Импорт карты» и открыть файл без интернета.";
    private static volatile byte[] preview;
    private final Bridge bridge=new Bridge();

    private static class AreaException extends IOException {
        AreaException(String message){super(message);}
    }
    private static class HugeArea extends IOException {}
    private static final class OsmAreaTooLarge extends AreaException {
        OsmAreaTooLarge(String message){super(message);}
    }
    // The chooser sends a geographic rectangle; bound the actual dimensions, not just degrees.
    static final class RegionTiles {
        static final int MAX_TILES=4;
        static final double MAX_EDGE=3280, MAX_AREA=10250000, DIRECT_EDGE=2450, TILE_EDGE=1650;
        static double width(double[] b){return (b[3]-b[1])*111319.49*Math.cos(Math.toRadians((b[0]+b[2])/2));}
        static double height(double[] b){return (b[2]-b[0])*111132.92;}
        static boolean valid(double[] b){
            if(b==null||b.length!=4)return false;
            for(double d:b)if(!Double.isFinite(d))return false;
            if(b[0]<-82||b[2]>82||b[1]<-180||b[3]>180||b[0]>=b[2]||b[1]>=b[3])return false;
            double w=width(b),h=height(b);
            return w>=1&&h>=1&&w<=MAX_EDGE&&h<=MAX_EDGE&&w*h<=MAX_AREA;
        }
        static boolean wantsTiles(double[] b){return Math.max(width(b),height(b))>DIRECT_EDGE;}
        static boolean canSplit(double[] b){return Math.max(width(b),height(b))>TILE_EDGE;}
        static java.util.List<double[]> plan(double[] b,boolean forceTiles){
            if(!valid(b))throw new IllegalArgumentException("Invalid offline area");
            int cols=1,rows=1;
            if(forceTiles||wantsTiles(b)){
                cols=(int)Math.ceil(width(b)/TILE_EDGE);
                rows=(int)Math.ceil(height(b)/TILE_EDGE);
            }
            if(cols*rows>MAX_TILES)throw new IllegalArgumentException("Too many offline map tiles");
            java.util.ArrayList<double[]> tiles=new java.util.ArrayList<>(cols*rows);
            for(int r=0;r<rows;r++)for(int c=0;c<cols;c++){
                double south=b[0]+(b[2]-b[0])*r/rows,north=r+1==rows?b[2]:b[0]+(b[2]-b[0])*(r+1)/rows;
                double west=b[1]+(b[3]-b[1])*c/cols,east=c+1==cols?b[3]:b[1]+(b[3]-b[1])*(c+1)/cols;
                tiles.add(new double[]{south,west,north,east});
            }
            return tiles;
        }
        static URL url(double[] b) throws MalformedURLException {
            if(!valid(b))throw new IllegalArgumentException("Invalid offline area");
            return new URL(String.format(Locale.US,"https://api.openstreetmap.org/api/0.6/map?bbox=%.6f,%.6f,%.6f,%.6f",b[1],b[0],b[3],b[2]));
        }
    }
    static final class AreaFeatureMerge<T>{
        private static final class Feature<T>{
            final int vertices,tags; final T row;
            Feature(int v,int t,T x){vertices=v;tags=t;row=x;}
        }
        private static final java.util.regex.Pattern OSM_ID=java.util.regex.Pattern.compile("-?[0-9]{1,19}");
        private final java.util.LinkedHashMap<String,Feature<T>> rows=new java.util.LinkedHashMap<>();
        private final int objectCap,vertexCap;
        private int vertices;
        AreaFeatureMerge(int objects,int verts){objectCap=objects;vertexCap=verts;}
        void add(String type,String id,int detail,int tags,T row) throws IOException {
            if(detail<1||row==null||!("way".equals(type)||"node".equals(type))||id==null||!OSM_ID.matcher(id).matches())return;
            String key=type+":"+id;
            Feature<T> old=rows.get(key);
            if(old!=null&&(old.vertices>detail||old.vertices==detail&&old.tags>=tags))return;
            long candidate=(long)vertices+detail-(old==null?0:old.vertices);
            if((old==null&&rows.size()>=objectCap)||candidate>vertexCap)throw new HugeArea();
            rows.put(key,new Feature<>(detail,tags,row));vertices=(int)candidate;
        }
        java.util.List<T> values(){
            java.util.ArrayList<T> out=new java.util.ArrayList<>(rows.size());
            for(Feature<T> entry:rows.values())out.add(entry.row);
            return out;
        }
    }

    private static boolean boundsOK(double[] b){
        return RegionTiles.valid(b)||b!=null&&b.length==4&&Double.isFinite(b[0])&&Double.isFinite(b[1])&&Double.isFinite(b[2])&&Double.isFinite(b[3])
            &&b[0]>=-82&&b[2]<=82&&b[1]>=-180&&b[3]<=180&&b[0]<b[2]&&b[1]<b[3]
            &&b[2]-b[0]<=0.08&&b[3]-b[1]<=0.15;
    }
    private static String boundsKey(double[] b){return String.format(Locale.US,"%.6f,%.6f,%.6f,%.6f",b[1],b[0],b[3],b[2]);}
    private static org.json.JSONArray boundsJSON(double[] b) throws org.json.JSONException {
        org.json.JSONArray a=new org.json.JSONArray();for(double n:b)a.put(n);return a;
    }
    private static double[] jsonBounds(org.json.JSONArray a) throws Exception {
        if(a.length()!=4)throw new AreaException("Неверные границы участка.");
        double[] b={a.getDouble(0),a.getDouble(1),a.getDouble(2),a.getDouble(3)};
        if(!boundsOK(b))throw new AreaException("Неверные границы или слишком большой участок. Нужен небольшой район.");
        return b;
    }
    private static boolean worldPoint(double lat,double lon){
        return Double.isFinite(lat)&&Double.isFinite(lon)&&lat>=-90&&lat<=90&&lon>=-180&&lon<=180;
    }

    private static final java.util.regex.Pattern METRES=java.util.regex.Pattern.compile("^([0-9]+(?:[.,][0-9]+)?)\\s*(?:m)?$",java.util.regex.Pattern.CASE_INSENSITIVE);
    private static final java.util.regex.Pattern FEET=java.util.regex.Pattern.compile("^([0-9]+(?:[.,][0-9]+)?)\\s*(?:ft|feet|foot)$",java.util.regex.Pattern.CASE_INSENSITIVE);
    private static final java.util.regex.Pattern FEET_INCHES=java.util.regex.Pattern.compile("^([0-9]+)'\\s*(?:([0-9]+(?:[.,][0-9]+)?)\\s*\\x22)?$");
    private static String greenType(JSONObject t){
        String n=t.optString("natural"), l=t.optString("landuse"), z=t.optString("leisure");
        if("wood".equals(n)||"forest".equals(l))return "wood";
        if("park".equals(z))return "park";
        if("garden".equals(z))return "garden";
        if("meadow".equals(l)||"grassland".equals(n))return "meadow";
        if("recreation_ground".equals(l)||"recreation_ground".equals(z))return "recreation";
        if("grass".equals(l)||"village_green".equals(l)||"grass".equals(t.optString("landcover")))return "grass";
        return "";
    }
    private static boolean usefulMapNode(JSONObject t){
        String number=t.optString("addr:housenumber").trim();
        return "tree".equals(t.optString("natural")) || (!number.isEmpty() && number.length()<=24);
    }
    private static boolean usefulWay(JSONObject t){
        String n=t.optString("natural");
        return t.has("building")||t.has("highway")||t.has("waterway")||"water".equals(n)||"tree_row".equals(n)||!greenType(t).isEmpty();
    }
    private static double number(String s){
        try{return Double.parseDouble(s.trim().replace(',','.'));}
        catch(NumberFormatException e){return Double.NaN;}
    }
    private static double taggedHeight(JSONObject t){
        String s=t.optString("height").trim();
        java.util.regex.Matcher m=METRES.matcher(s);
        if(m.matches())return number(m.group(1));
        m=FEET.matcher(s);
        if(m.matches())return number(m.group(1))*.3048;
        m=FEET_INCHES.matcher(s);
        if(m.matches())return number(m.group(1))*.3048+(m.group(2)==null?0:number(m.group(2))*.0254);
        return Double.NaN;
    }
    private static JSONObject wayElement(String id,org.json.JSONArray geometry,JSONObject tags) throws org.json.JSONException {
        JSONObject result=new JSONObject().put("type","way").put("id",id).put("geometry",geometry).put("tags",tags);
        String kind=greenType(tags);
        if(!kind.isEmpty())result.put("greenType",kind);
        if(tags.has("building")&&!"no".equals(tags.optString("building"))){
            double h=taggedHeight(tags);
            if(Double.isFinite(h)&&h>0&&h<=2000)result.put("h",h).put("heightSource","tag");
            else{
                double levels=number(tags.optString("building:levels"));
                h=levels*3.1+1;
                if(Double.isFinite(levels)&&levels>0&&h<=2000)result.put("h",h).put("heightSource","levels");
                else result.put("heightSource","unknown");
            }
        }
        return result;
    }
    private static class OsmWay {
        String id; java.util.ArrayList<String> refs=new java.util.ArrayList<>(); JSONObject tags=new JSONObject();
        OsmWay(String id){this.id=id;}
    }
    private JSONObject xmlMap(byte[] bytes,double[] requested) throws Exception {
        return xmlMap(bytes,requested,false);
    }
    private JSONObject xmlMap(byte[] bytes,double[] requested,boolean allowEmpty) throws Exception {
        org.xmlpull.v1.XmlPullParser x=android.util.Xml.newPullParser();
        x.setFeature("http://xmlpull.org/v1/doc/features.html#process-docdecl",false);
        x.setInput(new ByteArrayInputStream(bytes),"UTF-8");
        java.util.HashMap<String,JSONObject> points=new java.util.HashMap<>();
        java.util.ArrayList<OsmWay> ways=new java.util.ArrayList<>();
        org.json.JSONArray elements=new org.json.JSONArray();
        double[] bounds=null, seen={90,180,-90,-180};
        OsmWay way=null;
        JSONObject node=null, nodeTags=null;
        String nodeId=null;
        boolean root=false;
        int tagsSeen=0, refsSeen=0;
        for(int e=x.nextToken();e!=org.xmlpull.v1.XmlPullParser.END_DOCUMENT;e=x.nextToken()){
            if(e==org.xmlpull.v1.XmlPullParser.DOCDECL)throw new AreaException("Файлы OSM с DTD не поддерживаются.");
            String name=x.getName();int depth=x.getDepth();
            if(e==org.xmlpull.v1.XmlPullParser.START_TAG){
                if(depth==1){
                    if(!"osm".equals(name))throw new AreaException("Это не файл OpenStreetMap XML.");
                    root=true;
                }else if(depth==2&&"bounds".equals(name)&&requested==null){
                    bounds=new double[]{attrNumber(x,"minlat"),attrNumber(x,"minlon"),attrNumber(x,"maxlat"),attrNumber(x,"maxlon")};
                }else if(depth==2&&"node".equals(name)){
                    if(points.size()>=MAX_POINTS)throw new HugeArea();
                    double lat=attrNumber(x,"lat"),lon=attrNumber(x,"lon");
                    nodeId=x.getAttributeValue(null,"id");
                    if(nodeId!=null&&nodeId.length()<=30&&worldPoint(lat,lon)){
                        node=new JSONObject().put("lat",lat).put("lon",lon);
                        points.put(nodeId,node);
                    }
                }else if(depth==2&&"way".equals(name)){
                    if(ways.size()>=MAX_WAYS)throw new HugeArea();
                    String id=x.getAttributeValue(null,"id");if(id!=null&&id.length()<=30)way=new OsmWay(id);
                }else if(depth==3&&way!=null&&"nd".equals(name)){
                    if(++refsSeen>450000||way.refs.size()>=25000)throw new HugeArea();
                    String ref=x.getAttributeValue(null,"ref");if(ref!=null&&ref.length()<=30)way.refs.add(ref);
                }else if(depth==3&&(way!=null||node!=null)&&"tag".equals(name)){
                    if(++tagsSeen>650000)throw new HugeArea();
                    String k=x.getAttributeValue(null,"k"),v=x.getAttributeValue(null,"v");
                    if(k!=null&&v!=null&&k.length()<=120&&v.length()<=600){
                        if(way!=null)way.tags.put(k,v);
                        else{
                            if(nodeTags==null)nodeTags=new JSONObject();
                            nodeTags.put(k,v);
                        }
                    }
                }
            }else if(e==org.xmlpull.v1.XmlPullParser.END_TAG&&depth==2){
                if("way".equals(name)){
                    if(way!=null&&way.refs.size()>1&&usefulWay(way.tags))ways.add(way);
                    way=null;
                }else if("node".equals(name)){
                    if(node!=null&&nodeTags!=null&&usefulMapNode(nodeTags)){
                        double lat=node.getDouble("lat"),lon=node.getDouble("lon");include(seen,lat,lon);
                        elements.put(new JSONObject().put("type","node").put("id",nodeId).put("lat",lat).put("lon",lon).put("tags",nodeTags));
                    }
                    node=null;nodeTags=null;nodeId=null;
                }
            }
        }
        if(!root)throw new AreaException("Файл OpenStreetMap пуст.");
        for(OsmWay w:ways){
            org.json.JSONArray geometry=new org.json.JSONArray();
            for(String ref:w.refs){
                JSONObject p=points.get(ref);if(p==null)break;geometry.put(p);
            }
            if(geometry.length()!=w.refs.size())continue;
            for(int i=0;i<geometry.length();i++){
                JSONObject p=geometry.getJSONObject(i);include(seen,p.getDouble("lat"),p.getDouble("lon"));
            }
            JSONObject item=wayElement(w.id,geometry,w.tags);
            org.json.JSONArray refs=new org.json.JSONArray();for(String ref:w.refs)refs.put(ref);
            elements.put(item.put("nodes",refs));
        }
        if(!allowEmpty&&elements.length()==0)throw new AreaException("В участке нет подходящих объектов карты.");
        double[] b=requested!=null?requested:bounds!=null?bounds:seen;
        if(!boundsOK(b))throw new AreaException("Не найдены границы небольшого участка или участок слишком большой.");
        return new JSONObject().put("format","shaderoutes-area-v1").put("elements",elements).put("shadeBounds",boundsJSON(b));
    }
    private static double attrNumber(org.xmlpull.v1.XmlPullParser x,String key){
        String s=x.getAttributeValue(null,key);return s==null?Double.NaN:Double.parseDouble(s);
    }
    private static void include(double[] b,double lat,double lon){
        b[0]=Math.min(b[0],lat);b[1]=Math.min(b[1],lon);
        b[2]=Math.max(b[2],lat);b[3]=Math.max(b[3],lon);
    }

    private static JSONObject jsonMap(String text) throws Exception {
        JSONObject raw=new JSONObject(text);
        String format=raw.optString("format","");
        if(!format.isEmpty()&&!"shaderoutes-area-v1".equals(format))throw new AreaException("Версия файла карты не поддерживается.");
        double[] b=jsonBounds(raw.getJSONArray("shadeBounds"));
        org.json.JSONArray from=raw.getJSONArray("elements"), result=new org.json.JSONArray();
        if(from.length()>MAX_POINTS)throw new HugeArea();
        int total=0;
        for(int i=0;i<from.length();i++){
            JSONObject o=from.optJSONObject(i);if(o==null)continue;
            JSONObject t=o.optJSONObject("tags");if(t==null)continue;
            String type=o.optString("type"),id=o.optString("id",Integer.toString(i));
            if(id.length()>40)continue;
            JSONObject safeTags=new JSONObject();
            for(java.util.Iterator<String> it=t.keys();it.hasNext();){
                String k=it.next();Object v=t.opt(k);
                if(k.length()<=120&&v instanceof String&&((String)v).length()<=600)safeTags.put(k,v);
                else if(v instanceof Number&&("height".equals(k)||"building:levels".equals(k)||"addr:housenumber".equals(k)))safeTags.put(k,String.valueOf(v));
            }
            if("node".equals(type)&&usefulMapNode(safeTags)){
                double lat=o.optDouble("lat"),lon=o.optDouble("lon");
                if(worldPoint(lat,lon))result.put(new JSONObject().put("type","node").put("id",id).put("lat",lat).put("lon",lon).put("tags",safeTags));
            }else if("way".equals(type)&&usefulWay(safeTags)){
                org.json.JSONArray geom=o.optJSONArray("geometry");
                if(geom==null||geom.length()<2)continue;
                if(geom.length()>25000||(total+=geom.length())>450000)throw new HugeArea();
                org.json.JSONArray clean=new org.json.JSONArray();
                for(int j=0;j<geom.length();j++){
                    JSONObject p=geom.optJSONObject(j);if(p==null)break;
                    double lat=p.optDouble("lat"),lon=p.optDouble("lon");if(!worldPoint(lat,lon))break;
                    clean.put(new JSONObject().put("lat",lat).put("lon",lon));
                }
                if(clean.length()==geom.length()){
                    JSONObject item=wayElement(id,clean,safeTags);
                    org.json.JSONArray supplied=o.optJSONArray("nodes");
                    if(supplied!=null&&supplied.length()==clean.length()){
                        org.json.JSONArray refs=new org.json.JSONArray();
                        for(int j=0;j<supplied.length();j++){
                            String ref=supplied.optString(j,"");
                            if(!ref.matches("-?[0-9]{1,29}"))break;
                            refs.put(ref);
                        }
                        if(refs.length()==clean.length())item.put("nodes",refs);
                    }
                    result.put(item);
                }
            }
        }
        if(result.length()==0)throw new AreaException("В файле нет подходящих объектов карты.");
        return new JSONObject().put("format","shaderoutes-area-v1").put("elements",result).put("shadeBounds",boundsJSON(b));
    }

    private void saveRegion(AreaJob job,JSONObject obj,String source,String name) throws Exception {
        double[] b=jsonBounds(obj.getJSONArray("shadeBounds"));
        byte[] md=java.security.MessageDigest.getInstance("SHA-256").digest(boundsKey(b).getBytes(StandardCharsets.UTF_8));
        StringBuilder regionId=new StringBuilder("r");
        for(int i=0;i<8;i++)regionId.append(String.format(Locale.US,"%02x",md[i]&255));
        String id=regionId.toString();
        JSONObject catalog=new JSONObject().put("id",id).put("center",String.format(Locale.US,"%.5f, %.5f",(b[0]+b[2])/2,(b[1]+b[3])/2))
            .put("source",source).put("name",name).put("bounds",boundsJSON(b)).put("revision",java.util.UUID.randomUUID().toString());
        JSONObject saved=new JSONObject().put("catalog",catalog).put("shadeBounds",obj.getJSONArray("shadeBounds"))
            .put("format",obj.optString("format","shaderoutes-area-v1")).put("elements",obj.getJSONArray("elements"));
        byte[] raw=saved.toString().getBytes(StandardCharsets.UTF_8);
        if(raw.length>MAX_AREA_BYTES)throw new HugeArea();
        File dir=new File(getFilesDir(),"regions");
        if(!dir.isDirectory()&&!dir.mkdir())throw new IOException("regions");
        File target=new File(dir,id+".json");
        File tmp=File.createTempFile("area-",".new",dir);
        try{
            try(FileOutputStream out=new FileOutputStream(tmp)){out.write(raw);out.getFD().sync();}
            synchronized(AREA_LOCK){
                verifyRunning(job);
                android.system.Os.rename(tmp.getAbsolutePath(),target.getAbsolutePath());job.committed=true;
            }
        }finally{if(tmp.isFile())tmp.delete();}
        areaEvent("areaCatalog",catalog.toString());
    }
    private String areaName(Uri uri){
        try(android.database.Cursor c=getContentResolver().query(uri,new String[]{android.provider.OpenableColumns.DISPLAY_NAME},null,null,null)){
            if(c!=null&&c.moveToFirst()){
                String v=c.getString(0);
                if(v!=null){
                    v=v.replaceFirst("(?i)([.]shade[.]json|[.]osm|[.]json)$","").trim();
                    return v.substring(0,Math.min(55,v.length()));
                }
            }
        }catch(RuntimeException ignored){}
        return "";
    }

    private File transferStage(){return new File(getFilesDir(),"pending-area.payload");}
    private File transferTile(int i){return new File(getFilesDir(),"pending-area-tile-"+i+".json");}
    private void clearTransferFiles(){
        new android.util.AtomicFile(transferStage()).delete();
        for(int i=0;i<RegionTiles.MAX_TILES;i++)new android.util.AtomicFile(transferTile(i)).delete();
    }
    private android.content.SharedPreferences transferPrefs(){return getSharedPreferences("area-transfer",MODE_PRIVATE);}
    private static final Object AREA_LOCK=new Object();
    private static volatile AreaJob activeArea;
    private static volatile java.lang.ref.WeakReference<MainActivity> areaOwner=new java.lang.ref.WeakReference<>(null);
    private boolean areaPicker;
    private static class AreaJob {
        final String kind;
        final double[] bounds;
        final boolean save, grant;
        final Uri uri;
        volatile long received=0,total=-1;
        volatile String state="queued",message="";
        volatile boolean cancelled,committed,segmented;
        volatile int tileCount,completedTiles;
        volatile HttpsURLConnection connection;
                AreaJob(String k,double[] b,boolean s,Uri u,boolean g){
            kind=k;bounds=b;save=s;uri=u;grant=g;
            segmented="download".equals(k)&&RegionTiles.valid(b)&&RegionTiles.wantsTiles(b);
        }
        JSONObject toJson() throws org.json.JSONException{
            return new JSONObject().put("kind",kind).put("bounds",bounds==null?JSONObject.NULL:boundsJSON(bounds))
                .put("save",save).put("uri",uri==null?JSONObject.NULL:uri.toString()).put("grant",grant).put("segmented",segmented);
        }
        JSONObject status() throws org.json.JSONException {
            return new JSONObject().put("kind",kind).put("state",state).put("received",received).put("total",total)
                .put("message",message).put("bounds",bounds==null?JSONObject.NULL:boundsJSON(bounds)).put("tileCount",tileCount).put("completedTiles",completedTiles);
        }
    }
    private static class CancelledArea extends IOException {}
    private void verifyRunning(AreaJob j) throws CancelledArea{if(j.cancelled)throw new CancelledArea();}
    private void areaEvent(String fn,String arg){
        MainActivity owner=areaOwner.get();
        if(owner!=null)owner.event(fn,arg);
    }
    private void status(AreaJob j,String state,String message){
        j.state=state;j.message=message;
        try{areaEvent("areaTransfer",j.status().toString());}catch(org.json.JSONException ignored){}
    }
    private AreaJob pendingArea(){
        try{
            String s=transferPrefs().getString("pending",null);
            if(s==null)return null;
            JSONObject o=new JSONObject(s);
            String kind=o.getString("kind");
            if("download".equals(kind)){
                double[] b=jsonBounds(o.getJSONArray("bounds"));
                if(!RegionTiles.valid(b))return null;
                AreaJob j=new AreaJob(kind,b,o.optBoolean("save",true),null,false);
                j.segmented=j.segmented||o.optBoolean("segmented",false);
                return j;
            }
            if("import".equals(kind)){
                Uri u=Uri.parse(o.getString("uri"));
                if("content".equals(u.getScheme()))return new AreaJob(kind,null,true,u,o.optBoolean("grant",false));
            }
        }catch(Exception ignored){}
        return null;
    }
    private void releaseGrant(AreaJob j){
        if(j!=null&&j.grant&&j.uri!=null)
            try{getContentResolver().releasePersistableUriPermission(j.uri,Intent.FLAG_GRANT_READ_URI_PERMISSION);}
            catch(RuntimeException ignored){}
    }
    private void clearPending(AreaJob owner){
        transferPrefs().edit().remove("pending").commit();
        clearTransferFiles();releaseGrant(owner);
    }
    private void submitArea(AreaJob job,boolean resume){
        synchronized(AREA_LOCK){
            if(activeArea!=null){
                if(job.uri!=null&&!job.uri.equals(activeArea.uri))releaseGrant(job);
                areaEvent("nativeError","Дождись текущей операции с картой.");return;
            }
            if(!resume){
                AreaJob old=pendingArea();
                // A new explicit selection replaces only the pending operation, never the saved maps.
                clearTransferFiles();
                if(old!=null&&old.uri!=null&&!old.uri.equals(job.uri))releaseGrant(old);
                try{
                    if(!transferPrefs().edit().putString("pending",job.toJson().toString()).commit())
                        throw new IOException("pending");
                }catch(Exception e){releaseGrant(job);areaEvent("nativeError","Не удалось запомнить операцию с картой.");return;}
            }
            activeArea=job;
        }
        status(job,"queued",resume?"Продолжаю подготовку участка.":"Участок поставлен в очередь.");
        new Thread(()->runArea(job),"shade-area-transfer").start();
    }
    private void resumeArea(){
        // Restoring a job is explicit: a fresh network request may be needed for an interrupted stream.
        synchronized(AREA_LOCK){
            if(activeArea!=null){showAreaStatus();return;}
            AreaJob j=pendingArea();
            if(j!=null)submitArea(j,true);else showAreaStatus();
        }
    }
    private void cancelArea(){
        AreaJob idleJob=null;
        HttpsURLConnection stop=null;
        synchronized(AREA_LOCK){
            AreaJob j=activeArea;
            if(j!=null){
                if(j.committed)return;
                j.cancelled=true;
                transferPrefs().edit().remove("pending").commit();
                stop=j.connection;
                status(j,"cancelling","Отменяю операцию…");
            }else{
                idleJob=pendingArea();if(idleJob!=null)clearPending(idleJob);
            }
        }
        if(stop!=null)stop.disconnect();
        if(idleJob!=null)status(idleJob,"cancelled","Операция отменена. Сохранённые карты не затронуты.");
    }
    private void showAreaStatus(){
        synchronized(AREA_LOCK){
            try{
                AreaJob j=activeArea;
                if(j!=null){areaEvent("areaTransfer",j.status().toString());return;}
                j=pendingArea();
                if(j!=null){
                    j.state="paused";
                    j.message=j.segmented?"Готовые части сохранены. Незавершённая часть скачивается заново.":transferStage().isFile()?"Данные на устройстве. Продолжи обработку без скачивания."
                        :"Операция прервана. Продолжи, чтобы повторить загрузку или чтение.";
                    areaEvent("areaTransfer",j.status().toString());
                }else areaEvent("areaTransfer",new JSONObject().put("state","idle").put("received",0).put("total",-1).toString());
            }catch(org.json.JSONException ignored){}
        }
    }
    private void stageArea(AreaJob j,InputStream in,long total) throws Exception {
        if(in==null)throw new IOException("no stream");
        android.util.AtomicFile part=new android.util.AtomicFile(transferStage());
        FileOutputStream out=null;
        j.total=total>0?total:-1;
        try(InputStream src=new BufferedInputStream(in)){
            if(total>MAX_AREA_BYTES)throw new HugeArea();
            verifyRunning(j);
            status(j,"downloading","import".equals(j.kind)?"Читаю файл карты…":"Скачиваю данные OpenStreetMap…");
            out=part.startWrite();
            byte[] b=new byte[32768];int n;long last=0;
            while((n=src.read(b))!=-1){
                verifyRunning(j);
                if(j.received+n>MAX_AREA_BYTES)throw new HugeArea();
                out.write(b,0,n);j.received+=n;
                long now=android.os.SystemClock.elapsedRealtime();
                if(now-last>=240){last=now;status(j,"downloading",j.message);}
            }
            if("download".equals(j.kind)&&total>0&&j.received!=total)throw new EOFException("incomplete");
            verifyRunning(j);part.finishWrite(out);out=null;
        }finally{if(out!=null)part.failWrite(out);}
    }
    private static final int MAX_TILE_BYTES=16000000, MAX_TILED_BYTES=48000000, MAX_TILE_CACHE_BYTES=20000000;
    private static final long TILE_DEADLINE_MS=125000L;
    private HttpsURLConnection osmConnection(double[] bounds) throws IOException {
        HttpsURLConnection c=(HttpsURLConnection)RegionTiles.url(bounds).openConnection();
        c.setConnectTimeout(10000);c.setReadTimeout(32000);c.setInstanceFollowRedirects(false);
        c.setRequestProperty("User-Agent","ShadeRoutes/0.4 (interactive OpenStreetMap extract)");
        c.setRequestProperty("Accept","application/xml, text/xml, application/osm+xml");
        return c;
    }
    private void verifyOsmResponse(HttpsURLConnection c) throws IOException {
        int response=c.getResponseCode();
        if(response==400||response==413)throw new OsmAreaTooLarge("OSM отклонил размер или плотность участка ("+response+"). Попробуй меньший участок.");
        if(response==429||response==509)throw new AreaException("OSM ограничил загрузку ("+response+"). Попробуй позже.");
        if(response>=500)throw new AreaException("Сервер OSM сейчас недоступен ("+response+"). Попробуй позже.");
        if(response!=200)throw new AreaException("OSM не прислал карту (HTTP "+response+").");
    }
    private void fetchStage(AreaJob j) throws Exception {
        HttpsURLConnection c=osmConnection(j.bounds);
        j.connection=c;
        try{
            verifyRunning(j);verifyOsmResponse(c);
            // Android may transparently decompress responses and remove the corresponding length.
            stageArea(j,c.getInputStream(),c.getContentLengthLong());
        }finally{j.connection=null;c.disconnect();}
    }
    private String tileProgress(AreaJob j){return "OpenStreetMap: часть "+(j.completedTiles+1)+" из "+j.tileCount;}
    private byte[] fetchTile(AreaJob j,double[] b) throws Exception{
        final long deadline=android.os.SystemClock.elapsedRealtime()+TILE_DEADLINE_MS;
        HttpsURLConnection c=osmConnection(b);
        j.connection=c;
        try{
            verifyRunning(j);verifyOsmResponse(c);
            long expected=c.getContentLengthLong();
            if(expected>MAX_TILE_BYTES||expected>0&&j.received+expected>MAX_TILED_BYTES)throw new HugeArea();
            byte[] buffer=new byte[32768];
            try(InputStream in=new BufferedInputStream(c.getInputStream());ByteArrayOutputStream out=new ByteArrayOutputStream()){
                long last=0;int n;
                while((n=in.read(buffer))!=-1){
                    verifyRunning(j);
                    if(n+out.size()>MAX_TILE_BYTES||j.received+n>MAX_TILED_BYTES)throw new HugeArea();
                    out.write(buffer,0,n);j.received+=n;
                    long now=android.os.SystemClock.elapsedRealtime();
                    if(now>deadline)throw new SocketTimeoutException("Offline tile deadline");
                    if(now-last>=240){last=now;status(j,"downloading",tileProgress(j));}
                }
                if(expected>0&&out.size()!=expected)throw new EOFException("incomplete tile");
                verifyRunning(j);
                return out.toByteArray();
            }
        }finally{j.connection=null;c.disconnect();}
    }
    private JSONObject validTileCheckpoint(android.util.AtomicFile f,AreaJob j,double[] tile,long budget) throws HugeArea {
        try{
            byte[] bytes;try(InputStream in=f.openRead()){if(f.getBaseFile().length()>budget)throw new HugeArea();bytes=read(in,MAX_TILE_BYTES);}
            JSONObject data=new JSONObject(new String(bytes,StandardCharsets.UTF_8));
            long transferred=data.optLong("transferBytes",-1);
            if(data.optInt("tileSchema",0)==1&&boundsKey(j.bounds).equals(data.optString("regionKey"))&&
                boundsKey(tile).equals(data.optString("tileKey"))&&transferred>0&&transferred<=MAX_TILE_BYTES&&
                data.optJSONArray("elements")!=null)return data;
            f.delete();
        }catch(HugeArea e){throw e;
        }catch(FileNotFoundException ignored){
        }catch(Exception e){f.delete();}
        return null;
    }
    private long commitTile(android.util.AtomicFile tile,JSONObject obj,AreaJob j,long budget) throws Exception{
        byte[] payload=obj.toString().getBytes(StandardCharsets.UTF_8);
        if(payload.length>MAX_TILE_BYTES||payload.length>budget)throw new HugeArea();
        FileOutputStream out=null;
        try{
            verifyRunning(j);out=tile.startWrite();out.write(payload);out.getFD().sync();
            verifyRunning(j);tile.finishWrite(out);out=null;
        }finally{if(out!=null)tile.failWrite(out);}
        return payload.length;
    }
    private void markTiled(AreaJob j) throws Exception {
        synchronized(AREA_LOCK){
            verifyRunning(j);j.segmented=true;
            if(!transferPrefs().edit().putString("pending",j.toJson().toString()).commit())throw new IOException("pending");
        }
    }
    private JSONObject tiledDownload(AreaJob j) throws Exception {
        java.util.List<double[]> tiles=RegionTiles.plan(j.bounds,true);
        j.tileCount=tiles.size();j.completedTiles=0;j.total=-1;j.received=0;
        long compactBytes=0;boolean fetched=false;
        AreaFeatureMerge<JSONObject> combined=new AreaFeatureMerge<>(45000,280000);
        status(j,"downloading",tileProgress(j));
        for(int i=0;i<tiles.size();i++){
            verifyRunning(j);
            double[] bounds=tiles.get(i);
            android.util.AtomicFile file=new android.util.AtomicFile(transferTile(i));
            JSONObject obj=validTileCheckpoint(file,j,bounds,MAX_TILE_CACHE_BYTES-compactBytes);
            if(obj==null){
                if(fetched)Thread.sleep(550);
                verifyRunning(j);status(j,"downloading",tileProgress(j));
                byte[] xml=fetchTile(j,bounds);
                fetched=true;
                status(j,"processing","Обработка части "+(i+1)+" из "+j.tileCount);
                obj=xmlMap(xml,bounds,true);
                obj.put("tileSchema",1).put("regionKey",boundsKey(j.bounds)).put("tileKey",boundsKey(bounds)).put("transferBytes",xml.length);
                compactBytes+=commitTile(file,obj,j,MAX_TILE_CACHE_BYTES-compactBytes);
            }else{
                j.received+=obj.getLong("transferBytes");
                compactBytes+=file.getBaseFile().length();
            }
            if(j.received>MAX_TILED_BYTES||compactBytes>MAX_TILE_CACHE_BYTES)throw new HugeArea();
            org.json.JSONArray input=obj.getJSONArray("elements");
            for(int k=0;k<input.length();k++){
                if((k&127)==0)verifyRunning(j);
                JSONObject feature=input.optJSONObject(k);
                if(feature==null)continue;
                org.json.JSONArray geom=feature.optJSONArray("geometry");
                JSONObject tags=feature.optJSONObject("tags");
                combined.add(feature.optString("type"),feature.optString("id"),geom!=null?geom.length():1,tags==null?0:tags.length(),feature);
            }
            j.completedTiles=i+1;
            status(j,"processing","Готово частей: "+j.completedTiles+" из "+j.tileCount);
        }
        org.json.JSONArray features=new org.json.JSONArray();
        for(JSONObject feature:combined.values())features.put(feature);
        if(features.length()==0)throw new AreaException("В участке нет подходящих объектов карты.");
        return new JSONObject().put("format","shaderoutes-area-v1").put("elements",features).put("shadeBounds",boundsJSON(j.bounds));
    }

    private long importSize(Uri uri){
        try(android.database.Cursor c=getContentResolver().query(uri,new String[]{android.provider.OpenableColumns.SIZE},null,null,null)){
            if(c!=null&&c.moveToFirst()&&!c.isNull(0))return c.getLong(0);
        }catch(RuntimeException ignored){}
        return -1;
    }
    private JSONObject parseArea(AreaJob j) throws Exception{
        byte[] bytes=read(new android.util.AtomicFile(transferStage()).openRead(),MAX_AREA_BYTES);
        int i=bytes.length>=3&&(bytes[0]&255)==239&&(bytes[1]&255)==187&&(bytes[2]&255)==191?3:0;
        while(i<bytes.length&&(bytes[i]==' '||bytes[i]=='\r'||bytes[i]=='\n'||bytes[i]=='\t'))i++;
        if(i>=bytes.length)throw new AreaException("Пустой файл карты.");
        if(bytes[i]=='{'&&"import".equals(j.kind))return jsonMap(new String(bytes,i,bytes.length-i,StandardCharsets.UTF_8));
        if(bytes[i]=='<')return xmlMap(bytes,j.bounds);
        throw new AreaException("Нужен распакованный файл .osm или .shade.json.");
    }
    private void runArea(AreaJob j){
        String error=null;
        boolean retain=true;
        try{
            JSONObject obj;
            if("download".equals(j.kind)&&j.segmented){
                obj=tiledDownload(j);
            }else{
                if(!transferStage().isFile()){
                    if("import".equals(j.kind)){
                        long size=importSize(j.uri);
                        if(size>MAX_AREA_BYTES)throw new HugeArea();
                        stageArea(j,getContentResolver().openInputStream(j.uri),size);
                    }else{
                        try{fetchStage(j);}
                        catch(OsmAreaTooLarge e){
                            if(!RegionTiles.canSplit(j.bounds))throw e;
                            markTiled(j);
                        }
                    }
                }else{j.received=transferStage().length();j.total=j.received;}
                if(j.segmented)obj=tiledDownload(j);
                else{
                    verifyRunning(j);status(j,"processing","Ищу дороги, здания и деревья:");
                    try{obj=parseArea(j);}
                    catch(Exception e){
                        // Invalid data is not useful as a resume point.
                        new android.util.AtomicFile(transferStage()).delete();
                        if(e instanceof AreaException||e instanceof HugeArea)throw e;
                        throw new AreaException("Файл получен, но из него не удалось собрать карту.");
                    }
                }
            }

            verifyRunning(j);status(j,"saving",j.save?"Сохраняю карту…":"Готовлю предварительный просмотр…");
            if(j.save)saveRegion(j,obj,j.kind,"import".equals(j.kind)?areaName(j.uri):"");
            else{
                byte[] raw=obj.toString().getBytes(StandardCharsets.UTF_8);
                if(raw.length>MAX_AREA_BYTES)throw new HugeArea();
                synchronized(AREA_LOCK){verifyRunning(j);preview=raw;j.committed=true;}
                areaEvent("areaPreview","Участок получен для просмотра.");
            }
            retain=false;
        }catch(CancelledArea e){retain=false;}
        catch(SocketTimeoutException e){error="OSM не ответил вовремя. Попробуй участок поменьше."+AREA_HINT;}
        catch(UnknownHostException|ConnectException e){error="Не получилось подключиться к OSM. Проверь сеть."+AREA_HINT;}
        catch(javax.net.ssl.SSLException e){error="Не удалось установить защищённое соединение с OSM."+AREA_HINT;}
        catch(HugeArea e){retain=false;error=j.segmented?"Район слишком плотный для офлайн-загрузки. Попробуй меньший участок."+AREA_HINT:"Данные карты слишком большие (лимит 25 МБ). Попробуй выбрать участок поменьше."+AREA_HINT;}
        catch(SecurityException|FileNotFoundException e){
            retain=false;error="Нет доступа к выбранному файлу карты. Выбери его заново.";
        }
        catch(AreaException e){
            error=e.getMessage()+("download".equals(j.kind)?AREA_HINT:"");
            if("import".equals(j.kind))retain=false;
        }
        catch(Exception e){error="Не удалось получить или сохранить карту. Сохранённые карты не изменены."+AREA_HINT;}
        finally{
            synchronized(AREA_LOCK){
                if(!retain||j.cancelled)clearPending(j);
                if(j.cancelled)status(j,"cancelled","Операция отменена. Сохранённые карты не затронуты.");
                else if(error!=null){
                    status(j,"error",error);areaEvent("nativeError",error);
                }else status(j,"complete",j.save?"Карта сохранена.":"Участок готов для просмотра.");
                if(activeArea==j)activeArea=null;
            }
        }
    }
    private void listNativeAreas(){
        new Thread(()->{
            try{
                org.json.JSONArray all=new org.json.JSONArray();
                File[] dirs=new File(getFilesDir(),"regions").listFiles((d,n)->n.matches("r[0-9a-f]{16}[.]json"));
                if(dirs!=null){
                    java.util.Arrays.sort(dirs,(a,b)->Long.compare(b.lastModified(),a.lastModified()));
                    for(File f:dirs)try{
                        JSONObject entry=catalogFile(f);
                        if(entry!=null)all.put(entry);
                    }catch(Exception ignored){}
                }
                areaEvent("areaList",all.toString());
            }catch(RuntimeException ignored){}
        },"shade-area-list").start();
    }
    private JSONObject catalogFile(File f) throws Exception {
        String id=f.getName().substring(0,17);
        try(android.util.JsonReader r=new android.util.JsonReader(new InputStreamReader(new FileInputStream(f),StandardCharsets.UTF_8))){
            r.beginObject();
            while(r.hasNext()){
                String k=r.nextName();
                if("catalog".equals(k)){
                    JSONObject meta=new JSONObject();
                    r.beginObject();
                    while(r.hasNext()){
                        String n=r.nextName();
                        if("bounds".equals(n)){
                            org.json.JSONArray b=new org.json.JSONArray();
                            r.beginArray();while(r.hasNext()&&b.length()<4)b.put(r.nextDouble());r.endArray();
                            meta.put(n,b);
                        }else if("name".equals(n)||"center".equals(n)||"source".equals(n)||"revision".equals(n))meta.put(n,r.nextString());
                        else r.skipValue();
                    }
                    r.endObject();
                    if(!meta.has("revision"))meta.put("revision",f.lastModified()+":"+f.length());
                    return meta.put("id",id);
                }
                if("shadeBounds".equals(k)){
                    org.json.JSONArray b=new org.json.JSONArray();
                    r.beginArray();while(r.hasNext()&&b.length()<4)b.put(r.nextDouble());r.endArray();
                    double[] q=jsonBounds(b);
                    return new JSONObject().put("id",id).put("bounds",b)
                        .put("center",String.format(Locale.US,"%.5f, %.5f",(q[0]+q[2])/2,(q[1]+q[3])/2))
                        .put("source","legacy").put("name","").put("revision",f.lastModified()+":"+f.length());
                }
                r.skipValue();
            }
        }
        return null;
    }
    private class Bridge {
        @JavascriptInterface public void uiFeedback(boolean haptic,boolean sound){
            runOnUiThread(()->{
                if(web==null||isDestroyed()||!web.hasWindowFocus())return;
                long at=android.os.SystemClock.elapsedRealtime();
                if(at-lastUiFeedback<45)return;
                lastUiFeedback=at;
                if(haptic)web.performHapticFeedback(android.view.HapticFeedbackConstants.CLOCK_TICK);
                if(sound)web.playSoundEffect(android.view.SoundEffectConstants.CLICK);
            });
        }
        @JavascriptInterface public void locate(){runOnUiThread(()->{courseOwnsGps=false;coursePermissionOnly=false;MainActivity.this.locate();});}
        @JavascriptInterface public void mapCompass(boolean wanted){
            runOnUiThread(()->{
                if(isDestroyed())return;
                compassWanted=wanted;
                if(wanted)startCompass();else{stopCompass();compassState("paused");}
            });
        }
        @JavascriptInterface public void mapCourse(boolean wanted,boolean prompt){
            runOnUiThread(()->{if(!isDestroyed())setCourseSubscription(wanted,prompt);});
        }
        @JavascriptInterface public void stopGps(){runOnUiThread(()->{courseWanted=false;courseOwnsGps=false;dismissGps();});}
        private void picker(int request){
            Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT);i.addCategory(Intent.CATEGORY_OPENABLE);i.setType("*/*");
            if(request==PICK_AREA)i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
            try{startActivityForResult(i,request);}
            catch(Exception e){
                if(request==PICK_AREA)areaPicker=false;
                areaEvent("nativeError","Не удалось открыть выбор файла.");
            }
        }
        @JavascriptInterface public void openGpx(){runOnUiThread(()->picker(PICK));}
        @JavascriptInterface public void importArea(){
            runOnUiThread(()->{
                if(areaPicker||activeArea!=null){areaEvent("nativeError","Дождись текущей операции с картой.");return;}
                areaPicker=true;picker(PICK_AREA);
            });
        }
        @JavascriptInterface public void download(double south,double west,double north,double east,boolean save){
            double[] b={south,west,north,east};
            if(!RegionTiles.valid(b)){areaEvent("nativeError","Неверные границы участка."+AREA_HINT);return;}
            submitArea(new AreaJob("download",b,save,null,false),false);
        }
        @JavascriptInterface public void areaStatus(){showAreaStatus();}
        @JavascriptInterface public void resumeArea(){MainActivity.this.resumeArea();}
        @JavascriptInterface public void cancelArea(){MainActivity.this.cancelArea();}
        @JavascriptInterface public void listAreas(){listNativeAreas();}
        @JavascriptInterface public void exportArea(String id){
            if(id==null||!id.matches("r[0-9a-f]{16}"))return;
            runOnUiThread(()->chooseAreaExport(id));
        }
        @JavascriptInterface public String getViewState(){return getSharedPreferences("camera",MODE_PRIVATE).getString("viewport","");}
        @JavascriptInterface public void setViewState(String view){
            if(view==null||view.length()>1024)return;
            try{
                JSONObject parsed=new JSONObject(view);
                if(!parsed.has("selection")||!parsed.has("pitch"))return;
                getSharedPreferences("camera",MODE_PRIVATE).edit().putString("viewport",view).apply();
            }catch(org.json.JSONException ignored){}
        }
    }
    @Override protected void onSaveInstanceState(Bundle out){
        super.onSaveInstanceState(out);
        if(pendingAreaExport!=null)out.putString("exportArea",pendingAreaExport);
    }
    private File areaExportFile(String id){
        if(id==null||!id.matches("r[0-9a-f]{16}"))return null;
        File f=new File(new File(getFilesDir(),"regions"),id+".json");
        return f.isFile()&&f.length()>0&&f.length()<=MAX_AREA_BYTES?f:null;
    }
    private void chooseAreaExport(String id){
        if(pendingAreaExport!=null||areaPicker)return;
        if(areaExportFile(id)==null){areaEvent("nativeError","Район не найден в памяти.");return;}
        pendingAreaExport=id;
        Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT);i.addCategory(Intent.CATEGORY_OPENABLE);i.setType("application/json");
        i.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
        i.putExtra(Intent.EXTRA_TITLE,"ShadeRoutes-"+id+".shade.json");
        try{startActivityForResult(i,EXPORT_AREA);}
        catch(RuntimeException e){pendingAreaExport=null;areaEvent("nativeError","Не удалось открыть выбор файла для экспорта.");}
    }
    private void writeAreaExport(String id,Uri destination){
        new Thread(()->{
            File f=areaExportFile(id);
            if(f==null){areaEvent("nativeError","Район не найден в памяти.");return;}
            try(InputStream in=new FileInputStream(f);OutputStream out=getContentResolver().openOutputStream(destination,"wt")){
                if(out==null)throw new IOException("document output");
                byte[] bytes=new byte[32768];int n;long total=0;
                while((n=in.read(bytes))!=-1){total+=n;if(total>MAX_AREA_BYTES)throw new IOException("size");out.write(bytes,0,n);}
                out.flush();
            }catch(Exception e){areaEvent("nativeError","Не удалось сохранить копию района.");return;}
            areaEvent("areaExported","");
        },"shade-area-export").start();
    }
    @Override protected void onActivityResult(int req,int result,Intent data){
        super.onActivityResult(req,result,data);
        if(req==EXPORT_AREA){
            String id=pendingAreaExport;pendingAreaExport=null;
            Uri destination=data==null?null:data.getData();
            if(result==RESULT_OK&&destination!=null&&"content".equals(destination.getScheme()))writeAreaExport(id,destination);
            return;
        }
        if(req==PICK_AREA){
            areaPicker=false;
            if(result!=RESULT_OK||data==null||data.getData()==null){showAreaStatus();return;}
            Uri u=data.getData();
            if(!"content".equals(u.getScheme())){areaEvent("nativeError","Выбери карту через системный список файлов.");return;}
            boolean grant=false;
            try{getContentResolver().takePersistableUriPermission(u,Intent.FLAG_GRANT_READ_URI_PERMISSION);grant=true;}
            catch(RuntimeException ignored){}
            submitArea(new AreaJob("import",null,true,u,grant),false);return;
        }
        if(req!=PICK||result!=RESULT_OK||data==null||data.getData()==null)return;
        Uri uri=data.getData();
        new Thread(()->{try{event("importGpx",new String(read(getContentResolver().openInputStream(uri),4000000),StandardCharsets.UTF_8));}
        catch(Exception e){event("nativeError","Не удалось прочитать GPX. Лимит файла: 4 МБ.");}},"shade-gpx").start();
    }
}
