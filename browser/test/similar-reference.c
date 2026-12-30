// Independent byte-by-byte overlap and union of intervals of distinct thresholds.
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef unsigned char sample;
typedef struct { sample *p; int mass; int ink; } Tile;
typedef struct { int32_t n,left,right,fixed,best,dx,dy,inkA,inkB,different,outline,same; } Row;
static const int sizes[]={24,36,48,72,96};

static Row inspect(int n, Tile u, Tile v) {
    sample *a=u.p,*b=v.p;
    Row r={n,u.mass,v.mass,0,-1,0,0,u.ink,v.ink,0,0,0};
    // If two alpha values differ, exactly the cutoffs strictly above
    // the lower value and up to the higher one can distinguish them.
    int high[256]={0};
    for(int i=0;i<n*n;i++) {
        int x=a[i],y=b[i];
        r.different+=x!=y;
        r.outline+=(x>=128)!=(y>=128);
        int low=x<y?x:y;
        int h=x>y?x:y;
        high[low]=high[low]>h?high[low]:h;
    }
    int end=0;
    for(int t=0;t<255;t++){
        if(high[t]>end)end=high[t];
        if(end<=t) r.same++;
    }
    // Unpadded rows, all offsets, prefer the closest translation on a tie.
    for(int y=-4;y<=4;y++) for(int x=-4;x<=4;x++){
        const int dist=x*x+y*y;
        if(576*dist>n*n) continue;
        int area=0, step=abs(x);
        for(int row=0;row<n-abs(y);row++) {
            const sample *s=a+(row+(y>0?y:0))*n+(x>0?x:0);
            const sample *t=b+(row+(y<0?-y:0))*n+(x<0?-x:0);
            for(int col=0;col<n-step;col++)
                area+=(s[col]<t[col]?s[col]:t[col]);
        }
        if(!dist) r.fixed=area;
        if(area>r.best || (area==r.best && dist<r.dx*r.dx+r.dy*r.dy)) {
            r.dx=x;r.dy=y;r.best=area;
        }
    }
    return r;
}

// The JS test writes SDK tiles in density order (24, 36, 48, 72, 96).
// Emit one little-endian row per pair and density on x86-64 or arm64.
int main(int argc, char** argv) {
    if(argc!=4 || sizeof(Row)!=48) return 1;
    int count=atoi(argv[1]);
    if(count<2 || count>4096) return 1;
    FILE *fp=fopen(argv[2],"rb"), *out=fopen(argv[3],"wb");
    if(!fp || !out) return 2;
    Tile *tiles=calloc(5*count,sizeof(Tile));
    for(int i=0;i<5*count;i++) {
        Tile *a=tiles+i;
        int n=sizes[i%5];
        a->p=malloc(n*n);
        if(fread(a->p,1,n*n,fp)!=(size_t)(n*n)) return 3;
        for(int k=0;k<n*n;k++) {
            a->mass+=a->p[k];a->ink+=a->p[k]>=128;
        }
    }
    if(getc(fp)!=EOF) return 4;
    fclose(fp);
    for(int i=0;i<count;i++) for(int j=i+1;j<count;j++) for(int k=0;k<5;k++) {
        Row r=inspect(sizes[k],tiles[5*i+k],tiles[5*j+k]);
        if(fwrite(&r,sizeof(r),1,out)!=1) return 5;
    }
    for(int i=0;i<5*count;i++) free(tiles[i].p);
    free(tiles);
    return fclose(out);
}
