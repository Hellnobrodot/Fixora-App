from playwright.sync_api import sync_playwright
import subprocess,json,base64,pathlib
P=pathlib.Path
with sync_playwright() as w:
 b=w.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 p=b.new_page()
 p.set_content('<canvas id="canvas" width="480" height="256"></canvas><canvas id="sparks" width="160" height="160"></canvas><img id="sheet" src="data:image/png;base64,'+base64.b64encode(P("assets/service-scenes.png").read_bytes()).decode()+'">')
 p.add_script_tag(path='/tmp/lottie.js')
 p.add_script_tag(path='design/mail/scenes.js')
 p.evaluate('data=>{window.fx=lottie.loadAnimation({animationData:data,renderer:"canvas",rendererSettings:{context:sparks.getContext("2d")},autoplay:false})}',json.loads(P("assets/workbench-sparks.json").read_text()))
 for key in 'privacy mail login invite shield study friends parcel sale money lesson chat heart @0 @1 @2 @3 @4 @5 @6 @7 @8 @9 @10 @11'.split():
  proc=subprocess.Popen(['ffmpeg','-loglevel','error','-y','-threads','1','-f','image2pipe','-framerate','12.5','-i','-','-filter_complex_threads','1','-filter_complex','split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:diff_mode=rectangle','-loop','0','supabase/templates/art/'+key.replace('@','bench')+'.gif'],stdin=subprocess.PIPE)
  for i in range(30):
   data=p.evaluate('([k,i])=>{fx.goToAndStop(i*2.4,true);frame(k,i);return canvas.toDataURL().split(",")[1]}',[key,i])
   proc.stdin.write(base64.b64decode(data))
  proc.stdin.close();assert proc.wait()==0
 b.close()
