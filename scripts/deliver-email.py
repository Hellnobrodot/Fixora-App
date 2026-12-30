"""Trusted worker. Never print recipients, codes, message bodies or response bodies."""
import html, json, os, re, smtplib, ssl, sys, uuid
from email.message import EmailMessage
from email.utils import formatdate
from pathlib import Path
from urllib.request import Request, urlopen

project = 'epnlgpakpkydkcfhjohl'
api = 'https://api.supabase.com/v1/projects/' + project
base = 'https://' + project + '.supabase.co/functions/v1/brelap-mail'
root = Path(__file__).resolve().parents[1] / 'supabase/templates'
subjects = json.loads((root/'subjects.json').read_text()) | json.loads((root/'events.json').read_text())
business = os.getenv('BUSINESS_ADDRESS','').strip()
sender = os.getenv('SMTP_USER','').strip()
def call(endpoint, payload=None):
    req=Request(api+endpoint, data=json.dumps(payload).encode() if payload else None, headers={'Authorization':'Bearer '+os.environ['SUPABASE_ACCESS_TOKEN'],'Content-Type':'application/json'})
    with urlopen(req,timeout=40) as res:
        return json.load(res)
def sql(statement):
    return call('/database/query',{'query':statement})

def message(job):
    key=job['template']
    staff=key=='staff-response'
    if not staff and (key not in subjects or key in list(subjects)[:6]):raise ValueError('invalid event')
    subject='An update from Brelap support' if staff else subjects[key]
    ticket=str(uuid.UUID(job['ticket']))
    link=base+'?ticket='+ticket+'&action='
    values={k:link+'open' for k in ('action_url','repair_url','shop_url','academy_url')}
    values.update(preferences_url=link+'settings',unsubscribe_url=link+'unsubscribe',company_address=business,amount=job.get('amount'),reference=job.get('reference'))
    raw=(root/(key+'.html')).read_text()
    promo='{{unsubscribe_url}}' in raw
    def field(m):
        value=values[m[1]]
        if not value:raise ValueError('missing '+m[1])
        return html.escape(value,quote=True)
    body=re.sub(r'{{([a-z_]+)}}',field,raw)
    if '{{' in body:raise ValueError('unresolved template')
    recipient=job['recipient']
    if not re.fullmatch(r"[^\s,;<>@]+@[^\s,;<>@]+\.[^\s,;<>@]+",recipient):raise ValueError('bad address')
    msg=EmailMessage()
    msg['Subject']=subject
    msg['From']='Brelap <'+sender+'>'
    msg['To']=recipient
    msg['Date']=formatdate(localtime=False)
    msg['Message-ID']='<'+ticket+'@'+sender.split('@')[1]+'>'
    if promo:
        msg['List-Unsubscribe']='<'+link+'unsubscribe>'
        msg['List-Unsubscribe-Post']='List-Unsubscribe=One-Click'
    msg.set_content(subject+('\n'+job['reference'] if staff else '')+'\n'+link+'open'+'\nEmail preferences: '+link+'settings')
    msg.add_alternative(body,subtype='html')
    return msg

def validate():
    global business,sender
    old=business,sender
    business,sender='Sample address','sender@example.invalid'
    assert len(subjects)==45
    for key in list(subjects)[6:]:
        message(dict(template=key,ticket=str(uuid.uuid4()),amount='GHS 1.00',reference='A&B',recipient='sample@example.invalid')).as_bytes()
    business,sender=old
    print('Rendered all 39 non-Auth emails locally.')

def panel_invite(job):
    email=job['email']
    if not re.fullmatch(r"[^\s,;<>@]+@[^\s,;<>@]+[.][^\s,;<>@]+",email):raise ValueError('bad address')
    invitation=str(uuid.UUID(job['activation']))
    url='https://brelap-operations.minimarigold1024.chatgpt.site'
    msg=EmailMessage()
    msg['From']='Brelap Operations <'+sender+'>'
    msg['To']=email
    msg['Subject']='Set up your Brelap admin access'
    msg.set_content(f"Open {url} and choose Activate invitation. Your code is {invitation}. It expires 24 hours after issue. Use a unique password and an authenticator. Do not share the code.")
    msg.add_alternative(f"""<div style="font:16px Arial;color:#17345b;max-width:500px;padding:32px">
    <strong style="color:#2067eb">Brelap Operations</strong><h2>Set up staff access</h2>
    <p>Choose Activate invitation on the admin site. Enter this code within 24 hours of issue.</p>
    <p style="background:#eef4ff;padding:14px">{invitation}</p>
    <p><a href="{url}">Open Brelap Operations</a></p>
    <p>Use a unique password and scan your authenticator code privately. Never forward this message. Ignore it if you did not expect access.</p></div>""",subtype="html")
    return msg

def main():
    validate()
    if '--local' in sys.argv:return
    if not sender or not os.environ.get('SMTP_PASS'):raise ValueError('SMTP configuration')
    if '--check' in sys.argv:
        config=call('/config/auth')
        matches=[k for k in list(subjects)[:6] if (config.get('mailer_templates_'+k+'_content') or '').strip()==(root/(k+'.html')).read_text().strip()]
        print('Hosted Auth body matches:',len(matches),'of 6. SMTP configured:',bool(config.get('smtp_host')))
        print('Queue access:',sql('select count(*)::int as pending from private.brelap_mail where sent is null and not stopped')[0]['pending'])
        print('Business address configured:',bool(business))
        return
    sql('select private.mail_due()')
    jobs=sql('select * from private.claim_mail('+str(bool(business)).lower()+')')
    print('Claimed',len(jobs),'emails.')
    invites=sql("update private.operators set next_attempt=now()+interval '15 minutes' where sent_at is null and activation is not null and scope<>'removed' and expires>now() and next_attempt<=now() returning email,activation")
    if not jobs and not invites:return
    with smtplib.SMTP_SSL('smtp.gmail.com',465,context=ssl.create_default_context(),timeout=30) as smtp:
        smtp.login(sender,os.environ['SMTP_PASS'].replace(' ',''))
        for invitation in invites:
            try:
                smtp.send_message(panel_invite(invitation))
            except (smtplib.SMTPRecipientsRefused,ValueError):
                print('Invitation deferred')
                continue
            code=str(uuid.UUID(invitation['activation']))
            sql(f"update private.operators set sent_at=now() where activation='{code}' returning 1")
        for job in jobs:
            ticket,lease=(str(uuid.UUID(job[k])) for k in ('ticket','lock_id'))
            where=f"id='{ticket}' and lease='{lease}' and sent is null and not stopped"
            if not sql('select 1 from private.brelap_mail where '+where):continue
            try:
                smtp.send_message(message(job))
            except (smtplib.SMTPRecipientsRefused,ValueError):
                print('Delivery deferred:',job['template'])
                continue
            sql('update private.brelap_mail set sent=now(),lease=null where '+where+' returning 1')
            print('SMTP accepted:',job['template'])
if __name__=='__main__':
    try:main()
    except Exception as exc:raise SystemExit('Brelap email worker: '+type(exc).__name__+' '+str(getattr(exc,'code','')))
