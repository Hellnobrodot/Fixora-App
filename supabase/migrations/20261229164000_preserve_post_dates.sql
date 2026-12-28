create or replace function private.limit_post_edits() returns trigger language plpgsql set search_path='' as $$
begin
 if new.created_at is distinct from old.created_at then
 -- Publish scheduled content now. Restoring old content never resets its age.
 if old.created_at > now() and new.post_state='active' then new.created_at:=now();
 else new.created_at:=old.created_at; end if;
 end if;
 if new.author_id is distinct from old.author_id then raise exception 'Cannot change post origin'; end if;
 new.edited_at:=old.edited_at;
 if (new.body,new.media_urls,new.media_types) is distinct from (old.body,old.media_urls,old.media_types) then
 if now()>=old.created_at+interval '1 hour' then raise exception 'The one-hour edit window has closed.';end if;
 new.edited_at:=now();
 end if;
 return new;
end $$;
