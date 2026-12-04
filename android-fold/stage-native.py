from pathlib import Path
import re,sys,shutil
stage=Path(sys.argv[1]).resolve()
project=stage.parents[1]
assert (project/'assets'/'index.html').is_file()
java=project/'src'/'app'/'shaderoutes'/'MainActivity.java'
dest=stage/'app'/'src'
(dest/'main'/'AndroidManifest.xml').write_text('<manifest/>',encoding='utf8')
def replaceonce(s,a,b):
 if s.count(a)!=1:raise RuntimeError('anchor count changed: '+a)
 return s.replace(a,b,1)
s=java.read_text(encoding='utf8')
if '"/adaptive.js"' not in s and '"/adaptive.css"' not in s:
 s=replaceonce(s,'            case "/index.html":', '            case "/adaptive.js": case "/adaptive.css": return true;\n            case "/index.html":')
elif ('"/adaptive.js"' in s)!=('"/adaptive.css"' in s):
 raise RuntimeError('native adaptive route allowlist contains just one of two assets')
s=replaceonce(s,'    private WebView web;','    private WebView web;\n    private FoldPostureBridge foldPosture;')
s=replaceonce(s,'        web.setWebViewClient(new WebViewClient() {','''        web.setWebViewClient(new WebViewClient() {
            @Override public void onPageStarted(WebView v,String url,android.graphics.Bitmap icon){
                if(foldPosture!=null)foldPosture.pageLoading();
            }
            @Override public void onPageFinished(WebView v,String url){
                final Uri page=Uri.parse(url==null?"":url);
                if(foldPosture!=null&&"https".equals(page.getScheme())&&HOST.equals(page.getHost())&&"/index.html".equals(page.getPath()))
                    foldPosture.pageFinished();
            }''')
s=replaceonce(s,'        setContentView(web);','        setContentView(web);\n        foldPosture=new FoldPostureBridge(this,web);')
s=replaceonce(s,'    @Override protected void onPause(){','''    @Override protected void onStart(){
        super.onStart();
        if(foldPosture!=null)foldPosture.start();
    }
    @Override protected void onStop(){
        if(foldPosture!=null)foldPosture.stop();
        super.onStop();
    }
    @Override protected void onPause(){''')
s=replaceonce(s,'    @Override protected void onDestroy(){','    @Override protected void onDestroy(){\n        if(foldPosture!=null){foldPosture.destroy();foldPosture=null;}')
(dest/'main'/'java'/'app'/'shaderoutes'/'MainActivity.java').write_text(s,encoding='utf8')
for fl,src in [('canvas','AndroidManifest.xml'),('gl','AndroidManifest.gl.xml')]:
 d=dest/fl; d.mkdir(parents=True,exist_ok=True)
 manifest=(project/src).read_text(encoding='utf8')
 manifest=re.sub(r'\s+package="[^"]+"|\s+android:version(?:Code|Name)="[^"]+"|<uses-sdk\s+[^>]*/>','',manifest)
 (d/'AndroidManifest.xml').write_text(manifest,encoding='utf8')
gl=stage/'generated-gl'
shutil.copytree(project/'assets',gl,dirs_exist_ok=True)
shutil.copytree(project/'gl-assets',gl,dirs_exist_ok=True)
html=gl/'index.html'
html.write_text(
 html.read_text(encoding='utf8').replace("connect-src 'self';","connect-src 'self' blob:;").replace("worker-src 'self';","worker-src 'self' blob:;").replace("img-src 'self' data:;","img-src 'self' data: blob:;"),
 encoding='utf8')
(gl/'variant.js').write_text('window.SHADE_GL = true;\n',encoding='ascii')
print('Staged Java lifecycle, both manifests and GL assets; production files read only.')

