import { ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { Row, Section } from '@/list-ui';
import { H1, s } from '@/ui';

/** Both ways to work with Gutad, reached from a customer's account. */
export default function Work() {
  const router = useRouter();
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad}>
      <H1>Choose how you’d like to earn</H1>
      <Section>
        <Row icon="bicycle-outline" title="Deliver with Gutad" sub="Choose your hours and see your pay before you accept" onPress={() => router.push('/driver')} />
        <Row icon="restaurant-outline" title="Become a Gutad Bestie" sub="Sell your dishes; Gutad handles payments and delivery" onPress={() => router.push('/chefs/apply')} />
      </Section>
    </ScrollView>
  );
}
