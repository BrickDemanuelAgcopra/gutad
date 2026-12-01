import { useRouter } from 'expo-router';
import { when } from '@/api';
import { useApi } from '@/hooks';
import { Row, Section } from '@/list-ui';
import { Card, Muted } from '@/ui';
import { ReviewNotices, useNotices } from '@/courier/incentives';
import { requiredActions, useCourier } from '@/courier/provider';
import { TabScreen } from '@/courier/screen';

/** Everything Gutad needs this courier to see: actions, review notices and customer ratings. */
export default function Inbox() {
  const c = useCourier();
  const router = useRouter();
  const notices = useNotices();
  const { actions } = requiredActions(c);
  const { data: f } = useApi<{ recent: { id: string; rating: number; comment: string | null; createdAt: string }[] }>('/driver/feedback');
  const empty = !actions.length && !!notices && !notices.hold && !notices.recent.length && !!f && !f.recent.length;
  return (
    <TabScreen title="Inbox">
      {empty && <Card><Muted>You’re all caught up.</Muted></Card>}
      {actions.length > 0 && <Section title="Needs your attention">{actions.map((a) => <Row key={a.key} icon="alert-circle-outline" tone="#dc2626" title={a.title} sub={a.text} onPress={() => router.push(`/driver/section/${a.section}`)} />)}</Section>}
      <ReviewNotices />
      {!!f?.recent.length && <Section title="Customer ratings">{f.recent.slice(0, 10).map((r) => <Row key={r.id} icon="star-outline" tone="#f45d0a" title={`${r.rating} of 5 stars`} sub={`${r.comment ? `“${r.comment}” · ` : ''}${when(r.createdAt)}`} onPress={() => router.push('/driver/section/ratings')} />)}</Section>}
    </TabScreen>
  );
}
