// Run locally with Node 20+. No credentials are read from Expo config.
import { readFileSync } from "node:fs";
const read = name => readFileSync(new URL("../supabase/templates/"+name,import.meta.url),"utf8");
const patch = {};
for(const [type,subject] of Object.entries(JSON.parse(read("subjects.json")))){
 if(type.startsWith("newsletter-"))continue;
 const html=read(type+".html");
 const token=["confirmation","recovery","reauthentication"].includes(type);
 if(!html.includes(token?"{{ .Token }}":"{{ .ConfirmationURL }}"))throw Error(type);
 patch["mailer_subjects_"+type]=subject;
 patch["mailer_templates_"+type+"_content"]=html;
}
if(process.argv.includes("--smtp")){
 for(const key of ["host","port","user","pass","admin_email"]){
 const val=process.env["SMTP_"+key.toUpperCase()];
 if(!val)throw Error("Missing SMTP_"+key.toUpperCase());
 patch["smtp_"+key]=val;
 }
 patch.smtp_sender_name="Brelap";
 patch.external_email_enabled=true;
 patch.mailer_autoconfirm=false;
}
if(process.argv.includes("--apply")){
 const token=process.env.SUPABASE_ACCESS_TOKEN;
 if(!token)throw Error("Missing SUPABASE_ACCESS_TOKEN");
 const response=await fetch("https://api.supabase.com/v1/projects/epnlgpakpkydkcfhjohl/config/auth",{method:"PATCH",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(patch)});
 if(!response.ok)throw Error("Supabase Auth configuration failed, HTTP "+response.status);
 console.log("Updated Brelap Auth configuration.");
}else console.log("Validated six email templates. Dry run only.");
