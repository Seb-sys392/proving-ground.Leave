import { notFound } from 'next/navigation';
import TimeTrial from '@/components/TimeTrial';
export const metadata = { title: 'Time trial' };
export default async function Page({ params, searchParams }) {
  const { car } = await params, sp = await searchParams;
  if (!['gt3', 'vy', 'tt'].includes(car)) notFound();
  return <TimeTrial car={car} ghostId={sp?.ghost ? Number(sp.ghost) : null} />;
}
