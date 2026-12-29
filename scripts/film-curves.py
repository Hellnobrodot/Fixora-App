from pathlib import Path
import subprocess
p=Path('plugins/liveEffects')
s='''package com.fixora.effects;
// RGB lookup tables sampled from FFmpeg's curves filter using a neutral 8-bit ramp.
// Regenerate with scripts/film-curves.py.
final class FilmCurves {
    static int[][] get(String name) {
        switch(name) {
'''
for mode in ['cross_process','vintage','strong_contrast','lighter','negative','color_negative','darker','increase_contrast','linear_contrast','medium_contrast']:
 b=subprocess.check_output(['ffmpeg','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s','256x1','-i','pipe:0','-vf','curves=preset='+mode,'-f','rawvideo','-pix_fmt','rgb24','pipe:1'],input=bytes(i//3 for i in range(768)))
 assert len(b)==768
 s+='            case "'+mode+'": return new int[][] {\n'+''.join('                {'+','.join(map(str,b[i::3]))+'},\n' for i in range(3))+'            };\n'
(p/'FilmCurves.java').write_text(s+'''            default: return null;
        }
    }
}
''')
