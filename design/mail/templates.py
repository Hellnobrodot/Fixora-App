from pathlib import Path
import json
D=Path('supabase/templates')
subjects=json.loads((D/'subjects.json').read_text())
auth="""confirmation|mail|Verify your email|Enter this code in Brelap to finish creating your account. You can also use the button below.|Verify my email
recovery|privacy|Reset your password|Enter this code on the password reset screen. Then choose a password you don’t use anywhere else.|
magic_link|login|Sign in to Brelap|Open this link on the device where you requested it. It works once.|Sign in
invite|invite|You’re invited to Brelap|Join the community to find local repairers, buy parts and learn from people who work on devices every day.|Accept invitation
email_change|chat|Confirm your new email|Only confirm if you asked to change the email address on your Brelap account.|Confirm email change
reauthentication|shield|Is this you?|Enter this code in Brelap to confirm your identity before changing your account settings.|"""
events="""welcome|friends|Welcome to Brelap!|Your email is verified. Start with a device you own. Choose its model and tell us what needs fixing, or browse parts and save a listing for later.|Explore Brelap
first-purchase|parcel|Your first purchase!|Thanks for shopping with Brelap. Open My orders to find your tracking ID, follow delivery and message the seller.|Track my order
first-job|bench0|Your first repair job!|You’ve accepted your first request. Send the customer a quote and wait for approval before you start work.|Open repair orders
first-fix|bench2|One device back in action|Congratulations on your first successful repair. Share the completion report with your customer and agree on collection.|View repair report
monetization|money|You’re eligible for monetization|Congratulations! You’ve met the audience, views and verification requirements. Open Monetization in Studio and choose Open business suite to review setup.|Open Monetization
teaching|lesson|Your first paid enrolment!|Someone has bought a place in your class. Check the schedule and tell your students which tools to bring.|Manage my class
first-sale|sale|You made your first sale!|Check payment in Vendor orders before handing over the package. The buyer’s delivery details are already on the order.|View vendor orders
approved|bench3|Your shop is approved|Add your shop banner and operating area. Then publish your first product with photos, price and available quantity.|Set up my shop
repairer|bench1|You’re an approved repairer|Show customers the work you take on. Add a service, set your price and check your workshop details.|Add a service
request|bench8|A customer needs your help|A new request is waiting in Pending repair orders. Read the issue and check the photos before accepting or declining.|Review request
quote|bench5|Your repair quote is ready|Check the price in your repair chat. Once you approve it, choose delivery or arrange to hand over the device yourself.|Review quote
received|bench7|Your device has arrived|Your repairer has confirmed receipt. You’ll see the status change to Fixing when work begins.|Check repair status
fixed|bench9|Your repair is complete|Your repairer marked the device as fixed. Read the report and agree on a pickup time in your chat.|Open repair chat
not-fixed|bench6|Your repair update|The repairer couldn’t complete the fix. Review the reason in your order and contact the workshop about getting your device back.|Read the report
offer|chat|You have a private offer|A seller has offered you a different price. Compare it with the listing and review the terms before deciding.|See my offer
handoff|parcel|Your parcel is on the way|The rider has picked up your order. Follow its progress and only confirm delivery after you receive the package.|Track package
course|study|You’re enrolled!|Your course is now in My learning. Open it whenever you’re ready to begin the first lesson.|Start learning
class|bench10|Your live class starts soon|Check the start time and join details in My learning. Test your connection before the session.|View class
publish|bench11|Your course is live|Your lessons are ready for students. Check your public course page and share it with your community.|See my course
first-post|heart|Your first post is live|Welcome to the conversation. Check your replies and open post insights to see how many people stopped to read.|View my post
followers|friends|1,000 people follow you|You’ve reached the follower milestone for monetization. Check Studio for your remaining eligibility requirements.|View progress
live|bench4|Your first live is a wrap|Thank you for going live. Open Studio to review your activity and decide what to cover in your next session.|Visit Studio
saved|bench3|A saved item just dropped in price|Open Watched items to check the new price and see how many are still available.|View watched items
security|login|A new sign-in to Brelap|If this was you, no action is needed. Otherwise, check your active sessions in Settings and change your password from a trusted device.|Check sessions"""
payments="""first-payment|sky|Your first payment is in|Congratulations on receiving your first payment through Brelap. Open Balance to check the transaction reference and the amount credited.|View payment
client-payment|tide|Your first client paid you|Your first repair payment has cleared. Match the reference to the job and keep the completion report with your records.|View repair payment
creator-payout|iris|Your first creator payout|Your first monetization payout has arrived. See which earnings period it covers and how the total was calculated.|Review earnings
shop-credit|sky|Your first sale has settled|The proceeds from your first shop order are now in your balance. Open the transaction for the order total and fees.|See sale details
teaching-credit|iris|Your first course earnings|Your first teaching payment has cleared. Open your statement to see the course and enrolments behind it.|See course earnings
class-credit|tide|Your class payment is in|Your earnings for a paid class have been credited. Review the class date and paid seats in your statement.|Review class payment
payout-sent|sky|Withdrawal sent|Your withdrawal has been sent to your payout provider. Allow time for it to appear in your account.|Track withdrawal
refund|tide|Refund issued|Your refund has been sent to your original payment method. Your provider may take a few days to post it.|View refund
payment-review|iris|We’re reviewing your payment|Your payment is pending. Check its status in Brelap before trying again to avoid paying twice.|Check status
payout-returned|sky|Your withdrawal was returned|The transfer couldn’t be completed. Review the reason in Balance and check your payout details before trying again.|Review transfer
royalties|iris|Your monthly creator statement|Your earnings statement is ready. Compare the total with your last statement and check each credit and adjustment.|Open statement
live-credit|tide|Your first Live earnings|Your first earnings from Live gifts have been credited. Check the breakdown in your balance.|View Live earnings"""
payment_keys={x.split('|')[0] for x in payments.splitlines()}
events=payments+'\n'+events
photos={'welcome':3769021,'approved':4350098,'repairer':6755064,'teaching':3184360,'first-post':4050299,'followers':3184418,'live':3184339,'course':3861958,'publish':1181298,'first-job':3825582,'first-fix':3184465,'request':607812,'received':3760067,'fixed':699122,'not-fixed':1181675,'class':3184291,'quote':1181244,'saved':788946,'handoff':3760067,'offer':607812}
url='https://raw.githubusercontent.com/Hellnobrodot/Fixora-App/main/supabase/templates/art/'
def btn(label,link,color):
 return f'<a href="{link}" style="display:inline-block;padding:15px 25px;color:white;background:{color};text-decoration:none;border-radius:28px;font:bold 16px Arial">{label}</a>'
events_index={}
for i,line in enumerate((auth+'\n'+events).splitlines()):
 k,art,h,b,label=line.split('|')
 authmail=i<6
 if not authmail:events_index[k]=h
 code=k in ('confirmation','recovery','reauthentication')
 accent='#165ac9'
 bg='#f2f6fb'
 logo='<b style="font:bold 26px Arial;letter-spacing:-1px;color:#101f37">Brelap</b>'
 art={'first-sale':'sky','monetization':'iris','first-purchase':'tide'}.get(k,art)
 pic=photos.get(k)
 src=f'https://images.pexels.com/photos/{pic}/pexels-photo-{pic}.jpeg?auto=compress&amp;cs=tinysrgb&amp;w=900' if pic else url+art+'.gif'
 image=f'<img src="{src}" alt="" width="560" style="width:100%;max-width:560px;display:block;margin:auto">'
 title=f'<h1 style="font:600 32px/37px Arial;letter-spacing:-1px;color:#11213a;margin:0">{h}</h1>'
 if art in ('sky','iris','tide'):
  tint={'sky':'#e7eff9','iris':'#edeaff','tide':'#e2f4f6'}[art]
  head=f'<div style="background:{tint};text-align:left;padding:29px 7% 12px">{logo}<div style="padding:28px 0 6px">{title}</div></div>{image}'
 elif pic:
  head=f'<div style="text-align:left;padding:22px 7%">{logo}</div>{image}<div style="text-align:left;padding:28px 7% 0">{title}</div>'
 else:
  head=f'<div style="padding:28px 8% 0">{logo}<div style="padding:26px 0">{image}</div>{title}</div>'
 body=f'<p style="font:16px/25px Arial;color:#424957;margin:0 auto 22px;max-width:430px">{b}</p>'
 if k in payment_keys:
  body+='<table role="presentation" width="100%" style="background:#f1f6fc;border-radius:14px;margin-bottom:22px"><tr><td style="padding:18px;font:13px Arial;color:#4b6381">Amount<br><strong style="font:bold 22px Arial;color:#1359c6">{{amount}}</strong></td><td style="padding:12px;font:13px Arial;color:#4b6381">Reference<br><strong style="color:#1e3042">{{reference}}</strong></td></tr></table>'
 if code:body+='<div style="font:bold 26px monospace;letter-spacing:2px;padding:14px 0;margin:0 auto 20px;max-width:320px;background:'+bg+';border-radius:15px">{{ .Token }}</div>'
 if label:body+=btn(label,'{{ .ConfirmationURL }}' if authmail else '{{action_url}}',accent)
 foot='Never share your sign-in link or code. If you didn’t request this email, you can ignore it.' if authmail else 'You received this update about your Brelap account.<br><a style="color:#475569" href="{{preferences_url}}">Email preferences</a>'
 if k in ('saved','followers','first-post','live','welcome','approved','repairer'):foot+='<br><a style="color:#475569" href="{{unsubscribe_url}}">Unsubscribe</a> · {{company_address}}'
 html=f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{subjects.get(k,h)}</title></head>
<body style="margin:0;background:{bg}"><table role="presentation" width="100%" bgcolor="{bg}" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:24px 8px">
<table role="presentation" width="100%" bgcolor="#ffffff" style="max-width:560px;border-radius:18px;overflow:hidden" cellspacing="0" cellpadding="0"><tr><td align="center" style="color:#121525;font-family:Arial,sans-serif">
{head}
<div style="padding:22px 7% 32px;text-align:{'left' if 'text-align:left' in head else 'center'}">{body}</div>
<div style="padding:23px 9%;color:#606776;font:13px/20px Arial;border-top:1px solid #e9edf3">{foot}</div>
</td></tr></table></td></tr></table></body></html>'''
 (D/(k+'.html')).write_text(html)
(D/'events.json').write_text(json.dumps(events_index,indent=2,ensure_ascii=False))
