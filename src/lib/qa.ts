import { supabase } from './supabase';
import type { SkinType } from './types';

export interface QAAuthor {
  id: string;
  display_name: string;
  expert_title: string | null;
  skin_types?: SkinType[];
}

export interface Answer {
  id: string;
  body: string;
  created_at: string;
  is_mine: boolean;
  author: QAAuthor;
}

export interface Question {
  id: string;
  body: string;
  created_at: string;
  is_mine: boolean;
  author: QAAuthor;
  answers: Answer[];
}

function check<T>(res: { data: T | null; error: { message: string; code?: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

export async function fetchQA(productId: string): Promise<Question[]> {
  return check(await supabase.rpc('get_product_qa', { p_product: productId })) as Question[];
}

export async function askQuestion(productId: string, userId: string, body: string) {
  check(await supabase.from('product_questions').insert({ product_id: productId, user_id: userId, body: body.trim() }));
}

export async function answerQuestion(questionId: string, userId: string, body: string) {
  check(await supabase.from('product_answers').insert({ question_id: questionId, user_id: userId, body: body.trim() }));
}

export async function deleteQuestion(id: string) {
  check(await supabase.from('product_questions').delete().eq('id', id));
}

export async function deleteAnswer(id: string) {
  check(await supabase.from('product_answers').delete().eq('id', id));
}

export async function reportQA(target: { questionId?: string; answerId?: string }, userId: string, reason: string) {
  const res = await supabase.from('content_reports').insert({
    question_id: target.questionId ?? null,
    answer_id: target.answerId ?? null,
    reporter_id: userId,
    reason,
  });
  if (res.error && res.error.code !== '23505') throw new Error(res.error.message);
}
