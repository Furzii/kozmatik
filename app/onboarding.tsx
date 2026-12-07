import { router } from 'expo-router';
import { ProfileWizard } from '@/components/ProfileWizard';

export default function OnboardingScreen() {
  return <ProfileWizard mode="onboarding" onDone={() => router.replace('/(tabs)')} />;
}
