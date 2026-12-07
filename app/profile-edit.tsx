import { router } from 'expo-router';
import { ProfileWizard } from '@/components/ProfileWizard';

export default function ProfileEditScreen() {
  return <ProfileWizard mode="edit" onDone={() => router.back()} />;
}
