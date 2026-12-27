import test from 'node:test';
import assert from 'node:assert/strict';
import {additions} from './auth-mail.mjs';
import {authMessage,normalizeUsername,isValidUsername} from '../data/authValidation.ts';
test('mail patch preserves existing links and codes, never touches SMTP',()=>{
 const current = {mailer_templates_confirmation_content:'<body><a href="{{ .ConfirmationURL }}">Open</a></body>',mailer_templates_recovery_content:'{{.Token}}',smtp_host:'unchanged'};
 const patch=additions(current);
 assert.deepEqual(Object.keys(patch),['mailer_templates_confirmation_content']);
 assert.match(patch.mailer_templates_confirmation_content,/Token.*ConfirmationURL/);
 assert.deepEqual(additions({...current,...patch}),{});
});
test('default templates both get a usable verification code',()=>{
 const changes=additions({});
 assert.equal(Object.keys(changes).length,2);
 for (const html of Object.values(changes)) assert.ok(html.includes('{{ .Token }}'));
});
test('reset timeout and throttling give distinct retry guidance',()=>{
 assert.match(authMessage({status:504},'error'),/timed out/);
 assert.match(authMessage({status:429},'error'),/Too many/);
});
test('normalizes usernames without treating email as a username',()=>{
 assert.equal(normalizeUsername('  FixOra  '),'fixora');
 assert.equal(isValidUsername('user@example.org'),false);
});

test('pasted email codes preserve leading zeroes and drop separators',async()=>{
 const {cleanCode,validEmail}=await import('../data/authValidation.ts');
 assert.equal(cleanCode(" 01 23-45\n"),"012345");
 assert.equal(validEmail('wrong@'),false);
 assert.equal(validEmail('  USER+TEST@example.org '),true);
});
test('mail service errors are distinct from invalid credentials',()=>{
 assert.match(authMessage({status:500,message:'Error sending password changed notification email'},'invalid'),/send the email/);
});
