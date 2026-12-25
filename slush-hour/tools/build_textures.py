"""Original tileable textures from filtered noise. usage: python3 build_textures.py outdir"""
import numpy as np, sys
from PIL import Image
O=sys.argv[1]; rng=np.random.default_rng(7)
def noise(n,lo,hi,p=1.0):
    f=np.fft.fftfreq(n)*n; r=np.hypot(*np.meshgrid(f,f)); m=(r>=lo)&(r<=hi); a=np.zeros((n,n)); a[m]=1/r[m]**p
    x=np.real(np.fft.ifft2(np.fft.fft2(rng.normal(size=(n,n)))*a)); return (x-x.mean())/x.std()
def nrm(h,s):
    dx=(np.roll(h,-1,1)-np.roll(h,1,1))*s; dy=(np.roll(h,-1,0)-np.roll(h,1,0))*s
    v=np.stack([-dx,dy,np.ones_like(h)],-1); v/=np.linalg.norm(v,axis=-1,keepdims=True); return v*.5+.5
def save(a,n,q=88):
    a=np.clip(a,0,1) if a.dtype!=np.uint8 else a; Image.fromarray((a*255).astype('uint8')).save(f'{O}/{n}.webp',quality=q,method=6)
N=512
save(nrm(noise(N,2,40,1.5)*.9+noise(N,30,220,.6)*.12,1.6),'snow_n')
g=noise(N,60,256,.2); crack=np.abs(noise(N,2,30,1.2)); crack=np.exp(-(crack/.018)**2)
save(nrm(g*.35+noise(N,3,30,1.4)*.3-crack*1.2,.9),'asphalt_n')
a=.17+.022*noise(N,2,18,1.2)+.03*g-.07*crack; save(np.stack([a,a*1.0,a*1.03],-1),'asphalt_c')
# yellow-grey London stock brick, Flemish-ish bond
def brick(n,cols,rows,c1,c2,mort,name):
    y,x=np.mgrid[0:n,0:n]/n; r=np.floor(y*rows).astype(int); fy=y*rows%1; X=(x*cols+(r%2)*.5)%cols; c=np.floor(X).astype(int); fx=X%1
    j=np.minimum(np.minimum(fx,1-fx)*n/cols, np.minimum(fy,1-fy)*n/rows); m=np.clip((j-1.1)/1.6,0,1)
    k=rng.random((rows,cols))[r,c]; k2=rng.random((rows,cols))[r,c]
    col=np.array(c1)*(1-k[...,None])+np.array(c2)*k[...,None]; col*= (.72+.4*k2)[...,None]*(1+.09*noise(n,20,200,.5))[...,None]
    soot=np.clip(1-.13*np.clip(noise(n,1,8,1.4),0,3),.55,1)[...,None]
    save((col*m[...,None]+np.array(mort)*(1-m[...,None]))*soot,name+'_c'); save(nrm(m*2.2+noise(n,30,220,.5)*.25*m,.9),name+'_n')
brick(512,8,24,(.56,.45,.31),(.42,.33,.25),(.40,.38,.35),'brick')
brick(512,8,24,(.50,.20,.14),(.36,.14,.11),(.42,.38,.35),'redbrick')
# ashlar portland stone
n=512;y,x=np.mgrid[0:n,0:n]/n;r=np.floor(y*6).astype(int);fy=y*6%1;X=(x*3+(r%2)*.5)%3;fx=X%1;c=np.floor(X).astype(int)
j=np.minimum(np.minimum(fx,1-fx)*n/3,np.minimum(fy,1-fy)*n/6);m=np.clip(j/2.4,0,1);k=rng.random((6,3))[r,c]
s=(.66+.05*k+.03*noise(n,2,14,1.3)+.015*noise(n,40,200,.4))*(.75+.25*m);save(np.stack([s,s*.965,s*.89],-1),'stone_c');save(nrm(m*1.8+noise(n,20,200,.7)*.3,.8),'stone_n')
# paving slabs
c=np.floor(X).astype(int);y,x=np.mgrid[0:n,0:n]/n;r=np.floor(y*4).astype(int);fy=y*4%1;X=(x*3+(r%2)*.5)%3;fx=X%1
j=np.minimum(np.minimum(fx,1-fx)*n/3,np.minimum(fy,1-fy)*n/4);m=np.clip(j/2.,0,1);k=rng.random((4,3))[r,np.floor(X).astype(int)]
s=(.36+.06*k+.02*noise(n,2,20,1.2)+.015*noise(n,40,220,.3))*(.6+.4*m);save(np.stack([s,s*.985,s*.95],-1),'slab_c')
# nylon wrinkles for the puffer: short gathers pulled in at each seam
w=noise(N,6,70,1.0);w2=noise(N,3,24,1.2);yy=np.mgrid[0:N,0:N][0]/N;env=.35+.65*np.abs(np.cos(np.pi*yy*4))**3
save(nrm((np.abs(w)*env+.5*np.abs(w2))*1.1,1.5),'nylon_n')
save(nrm(noise(256,60,128,.1)*.5+noise(256,2,20,1.4)*.8,.8),'cloth_n')
Image.fromarray((np.clip(np.stack([noise(256,1,12,1.3),noise(256,3,40,1.1),noise(256,10,100,.6),noise(256,40,128,.1)],-1)*.18+.5,0,1)*255).astype('uint8')).save(O+'/noise.png')
