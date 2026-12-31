import {onPostDeleted} from "./postDeletion"
import {read,save,onAccount,currentAccount} from "./device"
import {supabase} from "../supabase";
import {
  createPost, onOwnProfile, getCurrentProfile, listMyPosts, saveProfile,
} from "./fixoraRepository";

export type ProfilePost = {
  id: string; name: string; handle: string; text: string; image: string;
  images?: string[];
  authorId?: string; createdAt?: string; editedAt?:string; likes?: number; comments?: number; reposts?: number;
  likedByMe?: boolean; repostedByMe?: boolean; savedByMe?: boolean;
};
export type ProfileData = {
  name: string; handle: string; bio: string; location: string; website: string;
  dateOfBirth: string; company: string; joined: string; avatarUrl: string; coverImageUrl: string; verified: boolean;
};

let profile: ProfileData = {
  name: "", handle: "", bio: "", location: "", website: "",
  dateOfBirth: "", company: "", joined: "", avatarUrl: "", coverImageUrl: "", verified: false,
};
let posts: ProfilePost[] = [];
const blankProfile={...profile};
let version=0;
let postsReady=false;
export function hasPostSnapshot(){return postsReady}
supabase.auth.onAuthStateChange((event)=>{
  if(event==="SIGNED_OUT"){
    version++;
    profile={...blankProfile};posts=[];notify();
  }
});
const listeners = new Set<() => void>();

function restore(){
  version++;
  const own=read<any>("ownRow");
  profile=own?fromRow(own):read<ProfileData>("me")||{...blankProfile};
  const stored=read<ProfilePost[]>("my-posts");
  postsReady=!!stored;
  posts=stored||[];
  listeners.forEach(fn=>fn());
}
onAccount(restore);
if(currentAccount())restore();
onOwnProfile(row=>{
  if (row.id!==currentAccount())return;
  profile=fromRow(row);
  listeners.forEach(fn=>fn());
});
function notify() {
  if(currentAccount()&&(profile.name||profile.handle||profile.avatarUrl)){
    save("me",profile);
    save("my-posts",posts);
  }
  listeners.forEach(listener => listener());
}
function fromRow(row: any): ProfileData {
  return {
    name: row?.full_name || "",
    handle: row?.username ? `@${row.username}` : "",
    bio: row?.bio || "",
    location: row?.location || "",
    website: row?.website || "",
    dateOfBirth: "",
    company: row?.company || "",
    joined: row?.created_at ? `Joined ${new Date(row.created_at).toLocaleDateString()}` : "",
    avatarUrl: row?.avatar_url || "",
    coverImageUrl: row?.cover_image || row?.cover_image_url || "",
    verified: Boolean(row?.is_verified),
  };
}
function fromPosts(rows: any[]): ProfilePost[] {
  return rows.map(row => ({
    id: row.id,
    name: profile.name || "Brelap member",
    handle: profile.handle,
    text: row.body || "",
    image: row.media_urls?.[0] || "",
    images: Array.isArray(row.media_urls) ? row.media_urls.filter(Boolean) : [],
    authorId: row.author_id || "",
    editedAt:row.edited_at,createdAt: row.created_at || "",
    likes: Number(row.like_count || 0),
    comments: Number(row.comment_count || 0),
    reposts: Number(row.repost_count || 0),
    likedByMe: Boolean(row.liked_by_me),
    repostedByMe: Boolean(row.reposted_by_me),
    savedByMe: Boolean(row.saved_by_me),
  }));
}

export function getProfile() { return profile; }
export function subscribeProfile(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export async function loadProfileFromSupabase() {
  const request=++version;
  const pendingPosts = listMyPosts().catch(()=>null);
  const row = await getCurrentProfile();
  if(request!==version)return profile;
  if(!row)return profile;
  let rows: any[] = [];
  try {
    const ownRows = await pendingPosts;
    if (request!==version||!ownRows) return profile;
    rows = Array.isArray(ownRows) ? ownRows as any[] : [];
  } catch (error) {
    console.warn("Profile posts unavailable:", error instanceof Error ? error.message : error);
  }
  posts = fromPosts(rows);
  postsReady=true;
  notify();
  return profile;
}
export async function updateProfile(changes: Partial<ProfileData>) {
  const username = changes.handle?.replace(/^@/, "");
  const row = await saveProfile({
    ...(changes.name !== undefined ? { full_name: changes.name } : {}),
    ...(username ? { username } : {}),
    ...(changes.bio !== undefined ? { bio: changes.bio } : {}),
    ...(changes.location !== undefined ? { location: changes.location } : {}),
    ...(changes.website !== undefined ? { website: changes.website } : {}),
    ...(changes.company !== undefined ? { company: changes.company } : {}),
    ...(changes.avatarUrl !== undefined ? { avatar_url: changes.avatarUrl } : {}),
    ...(changes.coverImageUrl !== undefined ? {
      cover_image: changes.coverImageUrl,
      cover_image_url: changes.coverImageUrl,
    } : {}),
  });
  if(row.id!==currentAccount())return profile;
  version++;
  save("ownRow",row,row.id);
  profile = fromRow(row);
  notify();
  return profile;
}
export function getProfilePosts() { return posts; }
export function subscribeProfilePosts(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export async function addProfilePost(text: string,media:string[]=[]) {
  const row = await createPost(text,media);
  const post: ProfilePost = {
    id: row.id, editedAt:row.edited_at,createdAt:row.created_at,authorId:row.author_id,name: profile.name || "Brelap member",
    handle: profile.handle, text: row.body, image: row.media_urls?.[0] || "",
    images: Array.isArray(row.media_urls) ? row.media_urls.filter(Boolean) : [],
  };
  posts = [post, ...posts];
  notify();
  return post;
}

onPostDeleted(id=>{version++;posts=posts.filter(p=>p.id!==id);notify()})
