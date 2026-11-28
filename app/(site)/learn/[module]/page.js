import { notFound } from 'next/navigation';
import { MODULES, moduleById } from '@/lib/learn/modules';
import ModulePage from '@/components/ModulePage';
export function generateStaticParams() { return MODULES.map((m) => ({ module: m.id })); }
export async function generateMetadata({ params }) { const m = moduleById((await params).module); return { title: m ? m.title : 'Learn' }; }
export default async function Page({ params }) { const m = moduleById((await params).module); if (!m) notFound(); return <ModulePage id={m.id} />; }
