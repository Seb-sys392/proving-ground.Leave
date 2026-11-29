import ChallengePlay from '@/components/ChallengePlay';
import { challengeById } from '@/lib/game/challenges';

export async function generateMetadata({ params }) { const { id } = await params; const c = challengeById(id); return { title: c ? `Challenge: ${c.title}` : 'Challenge' }; }
export default async function Page({ params }) { const { id } = await params; return <ChallengePlay id={id} />; }
