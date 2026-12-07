import { decode } from 'base64-arraybuffer';
import { supabase } from './supabase';
import type { SkinType } from './types';

function check<T>(res: { data: T | null; error: { message: string; code?: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

export interface Author {
  id: string;
  display_name: string;
  skin_types: SkinType[];
}

export interface TaggedProduct {
  id: string;
  name: string;
  brand: string;
  image_url: string | null;
  min_price: number | null;
}

export interface Post {
  id: string;
  body: string;
  photo_urls: string[];
  created_at: string;
  like_count: number;
  comment_count: number;
  status: 'published' | 'hidden' | 'pending';
  is_mine: boolean;
  liked: boolean;
  author: Author;
  products: TaggedProduct[];
}

export interface PostComment {
  id: string;
  body: string;
  created_at: string;
  is_mine: boolean;
  can_delete: boolean;
  author: Author;
}

export interface UserProfileInfo {
  id: string;
  display_name: string;
  skin_types: SkinType[];
  is_me: boolean;
  blocked_by_me: boolean;
  blocked_me: boolean;
  is_following: boolean;
  follows_me: boolean;
  followers: number;
  following: number;
  posts: number;
  reviews: number;
  expert_title: string | null;
  helpful: number;
  review_photos: number;
  answers: number;
  member_since: string;
}

export interface FeedQuery {
  mode?: 'all' | 'following';
  userId?: string;
  productId?: string;
  postId?: string;
  before?: string;
  limit?: number;
}

export async function fetchFeed(q: FeedQuery = {}): Promise<Post[]> {
  return check(
    await supabase.rpc('get_feed', {
      p_mode: q.mode ?? 'all',
      p_user: q.userId ?? null,
      p_product: q.productId ?? null,
      p_before: q.before ?? null,
      p_limit: q.limit ?? 15,
      p_post: q.postId ?? null,
    }),
  ) as Post[];
}

export async function setLike(postId: string, userId: string, like: boolean) {
  if (like) {
    const res = await supabase.from('post_likes').insert({ post_id: postId, user_id: userId });
    if (res.error && res.error.code !== '23505') throw new Error(res.error.message);
  } else {
    check(await supabase.from('post_likes').delete().eq('post_id', postId).eq('user_id', userId));
  }
}

export interface NewPhoto {
  base64: string;
  mimeType: string;
}

export async function createPost(userId: string, body: string, photos: NewPhoto[], productIds: string[]): Promise<string> {
  const urls: string[] = [];
  for (const p of photos) {
    const ext = p.mimeType.split('/')[1] ?? 'jpg';
    const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    check(await supabase.storage.from('post-photos').upload(path, decode(p.base64), { contentType: p.mimeType }));
    urls.push(supabase.storage.from('post-photos').getPublicUrl(path).data.publicUrl);
  }
  const post = check(
    await supabase.from('posts').insert({ user_id: userId, body: body.trim(), photo_urls: urls }).select('id').single(),
  ) as { id: string };
  if (productIds.length) {
    check(
      await supabase
        .from('post_products')
        .insert(productIds.slice(0, 5).map((product_id, i) => ({ post_id: post.id, product_id, position: i + 1 }))),
    );
  }
  return post.id;
}

export async function deletePost(postId: string) {
  check(await supabase.from('posts').delete().eq('id', postId));
}

export async function fetchComments(postId: string): Promise<PostComment[]> {
  return check(await supabase.rpc('get_post_comments', { p_post: postId })) as PostComment[];
}

export async function addComment(postId: string, userId: string, body: string) {
  check(await supabase.from('post_comments').insert({ post_id: postId, user_id: userId, body: body.trim() }));
}

export async function deleteComment(commentId: string) {
  check(await supabase.from('post_comments').delete().eq('id', commentId));
}

export async function fetchUserProfile(userId: string): Promise<UserProfileInfo | null> {
  return check(await supabase.rpc('get_user_profile', { p_user: userId })) as UserProfileInfo | null;
}

export async function setFollow(me: string, other: string, follow: boolean) {
  if (follow) {
    const res = await supabase.from('follows').insert({ follower_id: me, followee_id: other });
    if (res.error && res.error.code !== '23505') throw new Error(res.error.message);
  } else {
    check(await supabase.from('follows').delete().eq('follower_id', me).eq('followee_id', other));
  }
}

export async function setBlock(me: string, other: string, block: boolean) {
  if (block) {
    const res = await supabase.from('blocks').insert({ blocker_id: me, blocked_id: other });
    if (res.error && res.error.code !== '23505') throw new Error(res.error.message);
  } else {
    check(await supabase.from('blocks').delete().eq('blocker_id', me).eq('blocked_id', other));
  }
}

export async function reportContent(target: { postId?: string; commentId?: string }, userId: string, reason: string) {
  const res = await supabase
    .from('content_reports')
    .insert({ post_id: target.postId ?? null, comment_id: target.commentId ?? null, reporter_id: userId, reason });
  if (res.error && res.error.code !== '23505') throw new Error(res.error.message);
}

export const REPORT_REASONS = ['Hakaret veya taciz', 'Uygunsuz görsel', 'Sahte veya reklam', 'Spam', 'Diğer'];
