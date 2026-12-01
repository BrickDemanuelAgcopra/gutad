import { useRouter } from 'expo-router';
import { Row, Section } from '@/list-ui';
import { BusyChart } from '@/courier/busy-chart';
import { BusyTimes, Incentives } from '@/courier/incentives';
import { TabScreen } from '@/courier/screen';

export default function Discover() {
  const router = useRouter();
  return (
    <TabScreen title="Discover">
      <Section>
        <Row icon="calendar-outline" title="Shifts" sub="Book and check in" onPress={() => router.push('/driver/section/shifts')} />
        <Row icon="ribbon-outline" title="Work Hub" sub="Get approved for special deliveries and earn more" onPress={() => router.push('/driver/section/certifications')} />
      </Section>
      <Incentives />
      <BusyChart />
      <BusyTimes />
    </TabScreen>
  );
}
