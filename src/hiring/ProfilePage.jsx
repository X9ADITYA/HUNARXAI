import { useEffect, useState } from 'react';
import { Badge, RolePage, card, useAction } from './common';
import StudentProfile from './StudentProfile';

export default function ProfilePage({ inApp }) {
  return (
    <RolePage role="student" demoUser="student-a" title="My profile" inApp={inApp}>
      {(call) => <div className="space-y-4"><Badges call={call} /><StudentProfile call={call} open /></div>}
    </RolePage>
  );
}

function Badges({ call }) {
  const [mine, setMine] = useState(null);
  const { error, run } = useAction();
  useEffect(() => { run(async () => setMine(await call('/api/hiring/badges'))); }, [call, run]);
  return (
    <section className={card}>
      <h2 className="mb-2 font-extrabold">My badges</h2>
      {error && <p role="alert" className="text-sm font-bold text-[#D94618]">{error}</p>}
      {mine && (
        <div className="flex flex-wrap gap-2">
          {mine.badges.map((badge) => <Badge key={badge.id} badge={badge} state={mine.states[badge.id]} />)}
        </div>
      )}
      <p className="mt-2 text-sm">Green is earned, yellow is being checked. The others come from passing their test.</p>
    </section>
  );
}
