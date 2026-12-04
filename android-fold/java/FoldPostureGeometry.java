package app.shaderoutes;

final class FoldPostureGeometry {
    private FoldPostureGeometry() {}

    static final class Bounds {
        final int left, top, right, bottom;
        Bounds(int l,int t,int r,int b){left=l;top=t;right=r;bottom=b;}
    }

    static Bounds local(Bounds fold,int x,int y,int w,int h,boolean horizontal) {
        if(fold==null||w<=0||h<=0||fold.left>fold.right||fold.top>fold.bottom)return null;
        final long l=(long)fold.left-x,t=(long)fold.top-y,r=(long)fold.right-x,b=(long)fold.bottom-y;
        // Some hinges are a mathematical line, so Android Rect.isEmpty() would discard them.
        if(horizontal){
            if(t<=0||b>=h||b-t>=h/3.0||r<=0||l>=w)return null;
            if((Math.min(r,w)-Math.max(0,l))*10L<9L*w)return null;
        }else{
            if(l<=0||r>=w||r-l>=w/3.0||b<=0||t>=h)return null;
            if((Math.min(b,h)-Math.max(0,t))*10L<9L*h)return null;
        }
        return new Bounds((int)Math.max(0,l),(int)Math.max(0,t),(int)Math.min(w,r),(int)Math.min(h,b));
    }
}
