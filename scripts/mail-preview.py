"""Build inert Brelap samples. SMTP is opt-in and uses one secret destination."""
import os,json,re,sys,time,smtplib,ssl,html
from email.message import EmailMessage
from pathlib import Path
from string import ascii_letters
root=Path(__file__).resolve().parents[1]/'supabase/templates'
subjects=json.loads((root/'subjects.json').read_text())
events=json.loads((root/'events.json').read_text())
keys=list(subjects)[:6]+list(events)+list(subjects)[6:]
send='--send' in sys.argv
out=Path('mail-preview')
out.mkdir(exist_ok=True)
pages=[];messages=[]
def address(name):
 v=os.environ.get(name,'').strip()
 if not re.fullmatch(r'[A-Za-z0-9._+%-]+@[A-Za-z0-9.-]+\.[a-zA-Z]{2,}',v):raise SystemExit('Missing or invalid '+name)
 return v
sender=address('SMTP_USER') if send else 'sender@example.invalid'
recipient=address('BRELAP_TEST_TO') if send else 'test@example.invalid'
for i,k in enumerate(keys,1):
 title=(subjects|events)[k]
 h=(root/(k+'.html')).read_text()
 h=re.sub(r'href="[^"]*"','',h).replace('{{ .Token }}','DEMO 123').replace('{{amount}}','GH₵ 250').replace('{{reference}}','DEMO-012').replace('{{company_address}}','Sample address')
 if '{{' in h:raise ValueError(k)
 h=re.sub('(<body[^>]*>)',r'\1<center style="padding:12px;background:white;color:#214681;font:14px Arial">TEST ONLY · Sample data · Links disabled</center>',h)
 page=h.split('<body',1)[1].split('>',1)[1].split('</body>')[0]
 pages.append(f'<details name="emails" id="email{i}" {"open" if i==1 else ""}><summary>{i:02} &nbsp; {html.escape(title)}</summary>'+page.replace('<img ','<img loading="lazy" ')+'</details>')
 msg=EmailMessage()
 msg['From']='Brelap <'+sender+'>'
 msg['To']=recipient
 msg['Subject']=f'[TEST {i:02}/47] '+title
 msg.set_content('Brelap sample only. No account or transaction was changed.')
 msg.add_alternative(h,subtype='html')
 (out/f'{i:02}-{k}.eml').write_bytes(msg.as_bytes())
 messages.append(msg)
if len(messages)!=47:raise ValueError('Unexpected template count')
(out/'Brelap.html').write_text('''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Brelap email previews</title><style>body{font:16px Arial;background:#eef3fa;color:#162844;margin:12px auto;max-width:620px}summary{padding:16px;cursor:pointer;font-weight:bold}details{background:white;margin:6px;border-radius:14px;overflow:hidden}details[open] summary{color:#1253c8}h2,p{padding:0 14px}</style><h2>Brelap</h2><p>Tap a subject to preview. Images require internet access.</p>'''+''.join(pages)+'</html>')
print('Prepared 47 previews')
if send:
 password=os.environ.get('SMTP_PASS','').replace(' ','')
 if not password:raise SystemExit('Missing SMTP_PASS')
 first=int(os.environ.get('START_AT','1'))
 if not 1<=first<=47:raise SystemExit('Invalid start number')
 with smtplib.SMTP_SSL('smtp.gmail.com',465,timeout=40,context=ssl.create_default_context()) as client:
  try:
   client.login(sender,password)
   for i in range(first,46):
    client.send_message(messages[i-1])
    print('SMTP accepted',i,flush=True)
    if i<47:time.sleep(4)
  except smtplib.SMTPException as exc:raise SystemExit(type(exc).__name__+' — check sender and Gmail limits')
