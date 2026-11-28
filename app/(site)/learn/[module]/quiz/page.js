import { notFound } from 'next/navigation';
import { MODULES, moduleById } from '@/lib/learn/modules';
import Quiz from '@/components/Quiz';
export function generateStaticParams() { return MODULES.map((m) => ({ module: m.id })); }
export const metadata = { title: 'Quiz' };
export default async function Page({ params }) { const m = moduleById((await params).module); if (!m) notFound(); return <Quiz module={m.id} />; }
