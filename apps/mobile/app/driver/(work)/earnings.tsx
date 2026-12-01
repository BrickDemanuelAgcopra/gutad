import { CourierEarnings } from '@/courier/earnings';
import { useCourier } from '@/courier/provider';
import { TabScreen } from '@/courier/screen';

export default function Earnings() {
  const { jobs, st } = useCourier();
  return <TabScreen title="Earnings"><CourierEarnings refreshKey={jobs.length} today={st?.today} /></TabScreen>;
}
