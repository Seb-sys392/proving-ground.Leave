import World from '@/components/World';
export const metadata = { title: 'Ride' };
export default async function Page({ searchParams }) { const sp = await searchParams; return <World opts={{ mode: 'free', kind: 'bike', ride: sp?.bike || 'r1' }} title="Ride · motorcycles" />; }
