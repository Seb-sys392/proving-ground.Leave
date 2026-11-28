import { notFound } from 'next/navigation';
import { MODULES, moduleById } from '@/lib/learn/modules';
import LessonPage from '@/components/LessonPage';
export function generateStaticParams() { return MODULES.flatMap((m) => m.lessons.map((l) => ({ module: m.id, lesson: l.id }))); }
export async function generateMetadata({ params }) { const p = await params, l = moduleById(p.module)?.lessons.find((x) => x.id === p.lesson); return { title: l ? l.title : 'Lesson' }; }
export default async function Page({ params }) { const p = await params, m = moduleById(p.module); if (!m || !m.lessons.some((l) => l.id === p.lesson)) notFound(); return <LessonPage module={m.id} lesson={p.lesson} />; }
