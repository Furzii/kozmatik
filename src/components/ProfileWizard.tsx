import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '@/context/AuthContext';
import { fetchAllergens, fetchHealthConsent, saveOnboarding } from '@/lib/api';
import { HAIR_TYPES, SKIN_CONCERNS, SKIN_TONES, SKIN_TYPES, UNDERTONES, type Option } from '@/lib/options';
import { useTheme } from '@/lib/theme';
import type { Allergen, HairType, SkinTone, SkinType, Undertone } from '@/lib/types';
import { Button, Chip, ChipRow, Text } from './ui';

type StepKey = 'consent' | 'skin' | 'tone' | 'concerns' | 'allergens' | 'prefs';
const STEPS: StepKey[] = ['consent', 'skin', 'tone', 'concerns', 'allergens', 'prefs'];

// ---------------------------------------------------------------------
// Küçük yardımcı bileşenler
// ---------------------------------------------------------------------
function CheckRow({
  checked,
  onToggle,
  title,
  text,
  required,
}: {
  checked: boolean;
  onToggle: () => void;
  title: string;
  text: string;
  required?: boolean;
}) {
  const { colors, radius } = useTheme();
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      style={{
        flexDirection: 'row',
        gap: 12,
        padding: 14,
        borderRadius: radius.md,
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: checked ? colors.accent : colors.border,
      }}
    >
      <Ionicons name={checked ? 'checkbox' : 'square-outline'} size={22} color={colors.accent} />
      <View style={{ flex: 1, gap: 4 }}>
        <Text variant="label">
          {title}
          {required !== undefined && (
            <Text variant="caption" muted>
              {required ? '  (zorunlu)' : '  (isteğe bağlı)'}
            </Text>
          )}
        </Text>
        <Text variant="caption" muted>
          {text}
        </Text>
      </View>
    </Pressable>
  );
}

type OptionListProps<T extends string> =
  | { options: Option<T>[]; multiple?: false; value: T | null; onChange: (v: T) => void }
  | { options: Option<T>[]; multiple: true; values: T[]; onToggle: (v: T) => void };

function OptionList<T extends string>(props: OptionListProps<T>) {
  const { colors, radius } = useTheme();
  return (
    <View style={{ gap: 10 }}>
      {props.options.map((o) => {
        const selected = props.multiple ? props.values.includes(o.value) : o.value === props.value;
        return (
          <Pressable
            key={o.value}
            onPress={() => (props.multiple ? props.onToggle(o.value) : props.onChange(o.value))}
            accessibilityRole={props.multiple ? 'checkbox' : 'radio'}
            accessibilityState={props.multiple ? { checked: selected } : { selected }}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              padding: 16,
              borderRadius: radius.md,
              backgroundColor: selected ? colors.primarySoft : colors.card,
              borderWidth: selected ? 2 : 1,
              borderColor: selected ? colors.accent : colors.border,
            }}
          >
            <View style={{ flex: 1 }}>
              <Text variant="subtitle">{o.label}</Text>
              {o.hint && (
                <Text variant="caption" muted>
                  {o.hint}
                </Text>
              )}
            </View>
            {props.multiple && (
              <Ionicons name={selected ? 'checkbox' : 'square-outline'} size={22} color={colors.accent} />
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

function ToggleRow({ label, hint, value, onChange }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={() => onChange(!value)}
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 }}
    >
      <View style={{ flex: 1 }}>
        <Text variant="label">{label}</Text>
        {hint && (
          <Text variant="caption" muted>
            {hint}
          </Text>
        )}
      </View>
      <View
        style={{
          width: 46,
          height: 28,
          borderRadius: 14,
          padding: 3,
          backgroundColor: value ? colors.accent : colors.border,
          alignItems: value ? 'flex-end' : 'flex-start',
        }}
      >
        <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: colors.card }} />
      </View>
    </Pressable>
  );
}

// ---------------------------------------------------------------------
// Sihirbaz
// ---------------------------------------------------------------------
export function ProfileWizard({ mode, onDone }: { mode: 'onboarding' | 'edit'; onDone: () => void }) {
  const { colors, spacing } = useTheme();
  const { session, profile, allergenIds: savedAllergenIds, refresh } = useAuth();
  const userId = session!.user.id;

  const [step, setStep] = useState(0);
  const [allergens, setAllergens] = useState<Allergen[]>([]);
  const [prevHealth, setPrevHealth] = useState(false);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);

  const [terms, setTerms] = useState(mode === 'edit');
  const [health, setHealth] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [skinTypes, setSkinTypes] = useState<SkinType[]>(profile?.skin_types ?? []);
  const [skinTone, setSkinTone] = useState<SkinTone | null>(profile?.skin_tone ?? null);
  const [undertone, setUndertone] = useState<Undertone | null>(profile?.undertone ?? null);
  const [concerns, setConcerns] = useState<string[]>(profile?.skin_concerns ?? []);
  const [hairType, setHairType] = useState<HairType | null>(profile?.hair_type ?? null);
  const [selectedAllergens, setSelectedAllergens] = useState<number[]>(savedAllergenIds);
  const [pregnant, setPregnant] = useState(profile?.is_pregnant ?? false);
  const [vegan, setVegan] = useState(profile?.prefers_vegan ?? false);
  const [crueltyFree, setCrueltyFree] = useState(profile?.prefers_cruelty_free ?? false);
  const [halal, setHalal] = useState(profile?.prefers_halal ?? false);
  const [organic, setOrganic] = useState(profile?.prefers_organic ?? false);
  const [hideUnsuitable, setHideUnsuitable] = useState(profile?.hide_unsuitable ?? false);

  useEffect(() => {
    Promise.all([fetchAllergens(), fetchHealthConsent(userId)])
      .then(([a, h]) => {
        setAllergens(a);
        setPrevHealth(h);
        setHealth(h);
      })
      .catch((e: Error) => Alert.alert('Yüklenemedi', e.message))
      .finally(() => setReady(true));
  }, [userId]);

  const toggleIn = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const key = STEPS[step];
  const canContinue = useMemo(() => {
    if (key === 'consent') return terms;
    if (key === 'skin') return skinTypes.length > 0;
    return true;
  }, [key, terms, skinTypes]);

  const finish = async () => {
    setSaving(true);
    try {
      await saveOnboarding(userId, {
        consents: { terms, health, marketing },
        previousHealthConsent: prevHealth,
        allergenIds: selectedAllergens,
        profile: {
          skin_types: skinTypes,
          skin_tone: skinTone,
          undertone,
          skin_concerns: concerns,
          hair_type: hairType,
          is_pregnant: pregnant,
          prefers_vegan: vegan,
          prefers_cruelty_free: crueltyFree,
          prefers_halal: halal,
          prefers_organic: organic,
          hide_unsuitable: hideUnsuitable,
        },
      });
      await refresh();
      onDone();
    } catch (e) {
      Alert.alert('Kaydedilemedi', (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  if (!ready) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  const isLast = step === STEPS.length - 1;

  return (
    <SafeAreaView edges={mode === 'onboarding' ? ['top', 'bottom'] : ['bottom']} style={{ flex: 1, backgroundColor: colors.background }}>
      {/* İlerleme çubuğu */}
      <View style={{ flexDirection: 'row', gap: 6, paddingHorizontal: spacing.lg, paddingTop: spacing.md }}>
        {STEPS.map((s, i) => (
          <View key={s} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i <= step ? colors.accent : colors.border }} />
        ))}
      </View>

      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, paddingBottom: 120 }}>
        {key === 'consent' && (
          <>
            <Text variant="display">{mode === 'onboarding' ? 'Seni tanıyalım' : 'İzinlerin'}</Text>
            <Text muted>
              Sana uygun ürünleri gösterebilmek için cildin ve hassasiyetlerin hakkında birkaç soru soracağız. Önce
              verilerinin nasıl kullanılacağını onaylaman gerekiyor.
            </Text>
            <CheckRow
              required
              checked={terms}
              onToggle={() => setTerms(!terms)}
              title="Kullanım Koşulları ve Aydınlatma Metni"
              text="Kullanım koşullarını ve kişisel verilerimin işlenmesine ilişkin aydınlatma metnini okudum."
            />
            <CheckRow
              required={false}
              checked={health}
              onToggle={() => setHealth(!health)}
              title="Sağlık verisi için açık rıza"
              text="Alerji, hassasiyet ve hamilelik bilgilerimin yalnızca bana uygun ürünleri göstermek amacıyla işlenmesine açık rıza veriyorum. Bu rızayı istediğim zaman geri çekebilirim; geri çektiğimde bu bilgiler silinir."
            />
            <CheckRow
              required={false}
              checked={marketing}
              onToggle={() => setMarketing(!marketing)}
              title="Kampanya bildirimleri"
              text="İndirim, kampanya ve fiyat düşüşleriyle ilgili bildirim almak istiyorum."
            />
          </>
        )}

        {key === 'skin' && (
          <>
            <Text variant="display">Cilt tipin ne?</Text>
            <Text muted>
              Birden fazla seçebilirsin, örneğin hem karma hem hassas. Emin değilsen yüzünü yıkadıktan bir saat sonra
              cildinin nasıl hissettiğine bak.
            </Text>
            <OptionList
              multiple
              options={SKIN_TYPES}
              values={skinTypes}
              onToggle={(v) => setSkinTypes(toggleIn(skinTypes, v))}
            />
          </>
        )}

        {key === 'tone' && (
          <>
            <Text variant="display">Cilt tonun</Text>
            <Text muted>Fondöten ve kapatıcı önerilerini buna göre yapacağız.</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
              {SKIN_TONES.map((t) => {
                const selected = skinTone === t.value;
                return (
                  <Pressable
                    key={t.value}
                    onPress={() => setSkinTone(t.value)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    style={{ alignItems: 'center', gap: 6, width: 90 }}
                  >
                    <View
                      style={{
                        width: 56,
                        height: 56,
                        borderRadius: 28,
                        backgroundColor: t.color,
                        borderWidth: selected ? 3 : 0,
                        borderColor: colors.accent,
                      }}
                    />
                    <Text variant="caption">{t.label}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Text variant="subtitle" style={{ marginTop: spacing.md }}>
              Alt tonun
            </Text>
            <OptionList options={UNDERTONES} value={undertone} onChange={setUndertone} />
          </>
        )}

        {key === 'concerns' && (
          <>
            <Text variant="display">Neler seni rahatsız ediyor?</Text>
            <Text muted>Birden fazla seçebilirsin.</Text>
            <ChipRow>
              {SKIN_CONCERNS.map((c) => (
                <Chip key={c.value} label={c.label} selected={concerns.includes(c.value)} onPress={() => setConcerns(toggleIn(concerns, c.value))} />
              ))}
            </ChipRow>
            <Text variant="subtitle" style={{ marginTop: spacing.md }}>
              Saç tipin
            </Text>
            <ChipRow>
              {HAIR_TYPES.map((h) => (
                <Chip key={h.value} label={h.label} selected={hairType === h.value} onPress={() => setHairType(h.value)} />
              ))}
            </ChipRow>
          </>
        )}

        {key === 'allergens' && (
          <>
            <Text variant="display">Alerjen ve hassasiyetlerin</Text>
            {health ? (
              <>
                <Text muted>
                  Seçtiğin maddeleri içeren ürünlerde seni uyaracağız. İstersen bu ürünleri tamamen gizleyebilirsin.
                </Text>
                <View style={{ gap: 10 }}>
                  {allergens.map((a) => (
                    <CheckRow
                      key={a.id}
                      checked={selectedAllergens.includes(a.id)}
                      onToggle={() => setSelectedAllergens(toggleIn(selectedAllergens, a.id))}
                      title={a.name}
                      text={a.description}
                    />
                  ))}
                </View>
                <ToggleRow
                  label="Hamileyim veya emziriyorum"
                  hint="Bu dönemde önerilmeyen içerikler için seni uyarırız."
                  value={pregnant}
                  onChange={setPregnant}
                />
              </>
            ) : (
              <View style={{ gap: 12 }}>
                <Text muted>
                  Alerjen bilgilerini kaydedebilmemiz için sağlık verisi rızası gerekiyor. Rıza vermeden de uygulamayı
                  kullanabilirsin, sadece ürünlerde kişisel alerjen uyarısı göremezsin.
                </Text>
                <Button title="Rıza ver ve alerjenlerimi seç" variant="secondary" onPress={() => setHealth(true)} />
              </View>
            )}
          </>
        )}

        {key === 'prefs' && (
          <>
            <Text variant="display">Tercihlerin</Text>
            <Text muted>Bunlar arama sonuçlarında varsayılan filtre olarak kullanılır.</Text>
            <View>
              <ToggleRow label="Vegan ürünler" value={vegan} onChange={setVegan} />
              <ToggleRow label="Cruelty-free (hayvanlarda test edilmemiş)" value={crueltyFree} onChange={setCrueltyFree} />
              <ToggleRow label="Helal sertifikalı" value={halal} onChange={setHalal} />
              <ToggleRow label="Organik / doğal içerikli" value={organic} onChange={setOrganic} />
              {health && selectedAllergens.length > 0 && (
                <ToggleRow
                  label="Bana uygun olmayanları gizle"
                  hint="Kapalıysa bu ürünler uyarıyla gösterilir."
                  value={hideUnsuitable}
                  onChange={setHideUnsuitable}
                />
              )}
            </View>
          </>
        )}
      </ScrollView>

      {/* Alt gezinme */}
      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          flexDirection: 'row',
          gap: 12,
          padding: spacing.lg,
          paddingBottom: spacing.xl,
          backgroundColor: colors.background,
          borderTopWidth: 1,
          borderTopColor: colors.border,
        }}
      >
        {step > 0 && <Button title="Geri" variant="secondary" onPress={() => setStep(step - 1)} style={{ flex: 1 }} />}
        <Button
          title={isLast ? (mode === 'onboarding' ? 'Başlayalım' : 'Kaydet') : key === 'skin' || key === 'consent' ? 'Devam' : 'Devam (atlanabilir)'}
          onPress={isLast ? finish : () => setStep(step + 1)}
          disabled={!canContinue}
          loading={saving}
          style={{ flex: 2 }}
        />
      </View>
    </SafeAreaView>
  );
}
