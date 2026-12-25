# python3 tools/sheet.py out.png cellHeight file1 file2 ...
import sys
from PIL import Image
o,h,*fs=sys.argv[1:];h=int(h);I=[Image.open(f).convert('RGB') for f in fs];I=[i.resize((i.width*h//i.height,h)) for i in I]
W=Image.new('RGB',(sum(i.width+4 for i in I),h));x=0
for i in I: W.paste(i,(x,0));x+=i.width+4
W.save(o)
