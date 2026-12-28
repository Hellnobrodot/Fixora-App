create or replace function private.profile_art() returns trigger language plpgsql set search_path='' as $$
declare base constant text := 'https://raw.githubusercontent.com/Hellnobrodot/Fixora-App/main/assets/identities/';
begin
 if nullif(trim(new.avatar_url),'') is null then new.avatar_url := base||'avatar'||floor(random()*16)::int||'.jpg'; end if;
 if nullif(trim(new.cover_image),'') is null and nullif(trim(new.cover_image_url),'') is null then
   new.cover_image := base||'cover'||floor(random()*10)::int||'.jpg';
   new.cover_image_url := new.cover_image;
 end if;
 return new;
end $$;
create trigger profile_art_defaults before insert or update of avatar_url,cover_image,cover_image_url on public.profiles for each row execute function private.profile_art();
update public.profiles set avatar_url=avatar_url where nullif(trim(avatar_url),'') is null or (nullif(trim(cover_image),'') is null and nullif(trim(cover_image_url),'') is null);
