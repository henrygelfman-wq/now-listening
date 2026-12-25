#!/bin/bash
# sheet.sh out.png cols w h files...
python3 - "$@" <<'P'
import sys; from PIL import Image
o,c,w,h=sys.argv[1],*map(int,sys.argv[2:5]); f=sys.argv[5:]; r=(len(f)+c-1)//c; s=Image.new('RGB',(c*w,r*h))
for i,n in enumerate(f): s.paste(Image.open(n).convert('RGB').resize((w,h),Image.LANCZOS),((i%c)*w,(i//c)*h))
s.save(o)
P
