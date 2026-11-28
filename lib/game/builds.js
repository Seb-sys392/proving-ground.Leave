'use client';
import { supabaseBrowser } from '@/lib/supabase/client';

// Garage builds: in Supabase when signed in, otherwise in this browser. Ids: uuid (account) or "local-…" (browser).
const LS = 'pg-builds';
const readLocal = () => { try { return JSON.parse(localStorage.getItem(LS) || '[]'); } catch { return []; } };
const writeLocal = (a) => { try { localStorage.setItem(LS, JSON.stringify(a)); } catch {} };

export async function listBuilds(user) {
  const sb = supabaseBrowser(), local = readLocal().map((b) => ({ ...b, where: 'browser' }));
  if (!user || !sb) return local;
  const { data } = await sb.from('builds').select('id,name,data,updated_at,public').eq('user_id', user.id).order('updated_at', { ascending: false });
  return [...(data || []).map((r) => ({ id: r.id, name: r.name, data: r.data, updated_at: r.updated_at, public: r.public, where: 'account' })), ...local];
}
export async function loadBuild(id) {
  if (!id) return null;
  if (String(id).startsWith('local-')) return readLocal().find((b) => b.id === id) || null;
  const sb = supabaseBrowser(); if (!sb) return null;
  const { data } = await sb.from('builds').select('id,name,data,user_id,public').eq('id', id).maybeSingle();
  return data ? { id: data.id, name: data.name, data: data.data, user_id: data.user_id, public: data.public, where: 'account' } : null;
}
export async function saveBuild(user, build, id) {
  const sb = supabaseBrowser(), name = (build.name || 'Build').slice(0, 60);
  if (user && sb && !(id && String(id).startsWith('local-'))) {
    if (id) { const { error } = await sb.from('builds').update({ name, data: build, updated_at: new Date().toISOString() }).eq('id', id); if (error) throw error; return id; }
    const { data, error } = await sb.from('builds').insert({ user_id: user.id, name, data: build }).select('id').single(); if (error) throw error; return data.id;
  }
  const all = readLocal(), nid = id || 'local-' + Date.now().toString(36), i = all.findIndex((b) => b.id === nid), row = { id: nid, name, data: build, updated_at: new Date().toISOString() };
  if (i >= 0) all[i] = row; else all.unshift(row); writeLocal(all); return nid;
}
export async function deleteBuild(id) {
  if (String(id).startsWith('local-')) { writeLocal(readLocal().filter((b) => b.id !== id)); return; }
  const sb = supabaseBrowser(); if (sb) await sb.from('builds').delete().eq('id', id);
}
