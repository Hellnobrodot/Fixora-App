from playwright.sync_api import sync_playwright
import base64,subprocess
with sync_playwright() as w:
 b=w.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader'])
 for i,name in enumerate(['sky','iris','tide']):
  p=b.new_page();p.add_script_tag(path='/tmp/three.js');p.add_script_tag(path='design/mail/silver.js');p.evaluate(f'setup({i})')
  cmd=['ffmpeg','-loglevel','error','-y','-threads','1','-f','image2pipe','-framerate','16.67','-i','-','-filter_complex_threads','1','-filter_complex','split[a][b];[a]palettegen[p];[b][p]paletteuse=dither=bayer:diff_mode=rectangle','-loop','0','supabase/templates/art/'+name+'.gif']
  proc=subprocess.Popen(cmd,stdin=subprocess.PIPE)
  for j in range(40):
   frame=base64.b64decode(p.evaluate(f'draw({i},{j})'))
   if j==0:open('/tmp/'+name+'.png','wb').write(frame)
   proc.stdin.write(frame)
  proc.stdin.close();assert proc.wait()==0;p.close()
 b.close()
