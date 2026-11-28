import RaceRoom from '@/components/RaceRoom';
export const metadata = { title: 'Race room' };
export default async function Page({ params }) { const { code } = await params; return <RaceRoom code={String(code).toUpperCase()} />; }
