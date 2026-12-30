// Never print the management response. It can include SMTP credentials.
const endpoint = 'https://api.supabase.com/v1/projects/epnlgpakpkydkcfhjohl/config/auth';
const token = process.env.SUPABASE_ACCESS_TOKEN;
const keys = ['confirmation', 'recovery'].map(type => 'mailer_templates_'+type+'_content');
const hasCode = html => /{{\s*\.Token\s*}}/.test(html || '');

export function additions(config) {
  const result = {};
  for (const key of keys) {
    const original = config[key] || '';
    if (hasCode(original)) continue;
    const heading = key.includes('recovery') ? 'Reset your Brelap password' : 'Verify your Brelap email';
    const code = '<div style="font-family:Arial,sans-serif;color:#171717;padding:20px"><h2>'+heading+'</h2><p>Enter this code in Brelap.</p><strong style="font-size:28px;letter-spacing:4px">{{ .Token }}</strong><p>If you did not request this, you can ignore this email. Never share this code.</p></div>';
    result[key] = /<body[^>]*>/i.test(original) ? original.replace(/<body[^>]*>/i, match => match + code) : code + original;
  }
  return result;
}
async function request(body) {
  const response = await fetch(endpoint, {
    method: body ? 'PATCH' : 'GET',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type':'application/json' },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw Error('Auth settings HTTP '+response.status);
  if (!body) return response.json();
}
async function main() {
  if (!token) throw Error('SUPABASE_ACCESS_TOKEN is missing from Actions secrets.');
  let config = await request();
  const patch = additions(config);
  if (process.argv.includes('--apply') && Object.keys(patch).length) {
    await request(patch);
    config = await request();
    if (Object.keys(additions(config)).length) throw Error('Template verification failed.');
  }
  console.log({
    customSmtpHostPresent: Boolean(config.smtp_host),
    autoConfirm: config.mailer_autoconfirm,
    otpLength: config.mailer_otp_length,
    signupShowsCode: hasCode(config[keys[0]]),
    recoveryShowsCode: hasCode(config[keys[1]]),
  });
}
if (process.argv[1]?.endsWith('/auth-mail.mjs')) await main();
