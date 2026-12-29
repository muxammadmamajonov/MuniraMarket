import type { UserPublic } from '@muniramarket/contracts';
import * as Linking from 'expo-linking';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { Panel } from '@/components/panel';
import { PhoneCard } from '@/components/phone-card';
import { ErrorState, LoadingState } from '@/components/screen-state';
import { SignInPrompt } from '@/components/sign-in-prompt';
import { TextField } from '@/components/text-field';
import { useAnnounce } from '@/hooks/use-announce';
import { useFormat } from '@/hooks/use-format';
import { usePalette } from '@/hooks/use-palette';
import { ApiError } from '@/lib/api';
import { maskBirthDateInput } from '@/lib/birth-date';
import { VERIFY_PHONE_URL } from '@/lib/config';
import { maskUzPhoneInput, nationalDigits, toE164 } from '@/lib/phone';
import { NAME_MAX, profileChanges, profileDraft, type ProfileErrors } from '@/lib/profile';
import { useSession } from '@/state/session';
import { SPACE } from '@/theme';

/** Name, birthday and phone number of the account. */
export function PersonalScreen() {
  const palette = usePalette();
  const { status, user, refresh } = useSession();
  if (status === 'loading') return <LoadingState />;
  if (status === 'error') return <ErrorState onRetry={() => void refresh()} />;
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      style={{ backgroundColor: palette.background }}
      contentContainerStyle={styles.content}
    >
      {user === null ? (
        <SignInPrompt />
      ) : (
        <>
          <NameForm key={user.id} user={user} />
          <PhoneSection user={user} />
        </>
      )}
    </ScrollView>
  );
}

function NameForm({ user }: { user: UserPublic }) {
  const palette = usePalette();
  const { t, message } = useFormat();
  const p = t.personal;
  const { client, applyUser } = useSession();
  const [draft, setDraft] = useState(() => profileDraft(user));
  const [errors, setErrors] = useState<ProfileErrors>({});
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<'saved' | 'failed' | null>(null);
  const noticeText = notice === null ? null : notice === 'saved' ? p.saved : p.saveFailed;
  useAnnounce(noticeText);

  const result = profileChanges(user, draft);
  const changed = Object.keys(result.changes).length > 0 || Object.keys(result.errors).length > 0;
  const edit = (part: Partial<typeof draft>) => {
    setDraft({ ...draft, ...part });
    setErrors({});
    setNotice(null);
  };
  const birthErrors = {
    incomplete: p.birthIncomplete,
    invalid: p.birthInvalid,
    future: p.birthFuture,
    tooOld: p.birthTooOld,
  };
  const tooLong = message(p.tooLong, { max: NAME_MAX });

  const save = async () => {
    if (Object.keys(result.errors).length > 0) return setErrors(result.errors);
    setSaving(true);
    setNotice(null);
    try {
      const updated = await client.updateProfile(result.changes);
      applyUser(updated);
      setDraft(profileDraft(updated));
      setNotice('saved');
    } catch {
      setNotice('failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Panel title={p.nameSection}>
      <TextField
        label={p.firstName}
        value={draft.firstName}
        onChangeText={(firstName) => edit({ firstName })}
        error={
          errors.firstName === undefined
            ? null
            : errors.firstName === 'required'
              ? p.firstNameRequired
              : tooLong
        }
        autoComplete="given-name"
        textContentType="givenName"
      />
      <TextField
        label={p.lastName}
        hint={p.optional}
        value={draft.lastName}
        onChangeText={(lastName) => edit({ lastName })}
        error={errors.lastName === undefined ? null : tooLong}
        autoComplete="family-name"
        textContentType="familyName"
      />
      <TextField
        label={p.birthDate}
        hint={p.optional}
        value={draft.birth}
        onChangeText={(text) => edit({ birth: maskBirthDateInput(text) })}
        error={errors.birth === undefined ? null : birthErrors[errors.birth]}
        placeholder={p.birthPlaceholder}
        keyboardType="number-pad"
        maxLength={10}
      />
      {noticeText !== null && (
        <Text
          style={[styles.text, { color: notice === 'saved' ? palette.success : palette.danger }]}
        >
          {noticeText}
        </Text>
      )}
      <Button title={p.save} onPress={() => void save()} loading={saving} disabled={!changed} />
    </Panel>
  );
}

function PhoneSection({ user }: { user: UserPublic }) {
  const palette = usePalette();
  const { t } = useFormat();
  const p = t.personal;
  const { client, applyUser } = useSession();
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const known = user.phone_hint ?? null;

  const share = async () => {
    try {
      await Linking.openURL(VERIFY_PHONE_URL);
    } catch {
      Alert.alert(t.errors.openFailed, VERIFY_PHONE_URL);
    }
  };

  const save = async () => {
    const number = toE164(phone);
    if (number === null) return setError(p.phoneIncomplete);
    setSaving(true);
    setError(null);
    try {
      applyUser(await client.updateProfile({ phone: number }));
      setPhone('');
      setOpen(false);
    } catch (cause) {
      const refused = cause instanceof ApiError && cause.status === 422;
      setError(refused ? p.phoneInvalid : p.saveFailed);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Panel title={p.phoneSection}>
        <View style={styles.row}>
          <Icon
            name={user.phone_verified ? 'check' : 'error'}
            size={18}
            color={user.phone_verified ? palette.success : palette.warning}
          />
          <Text style={[styles.text, { color: palette.text }]}>
            {known === null
              ? p.phoneNone
              : `${known}, ${user.phone_verified ? p.verifiedBadge : p.unverifiedBadge}`}
          </Text>
        </View>
        {open ? (
          <>
            {user.phone_verified && (
              <>
                <Text style={[styles.text, { color: palette.textMuted }]}>{p.phoneSheetText}</Text>
                <Button title={t.phone.openBot} icon="telegram" onPress={() => void share()} />
              </>
            )}
            <TextField
              label={p.manualLabel}
              prefix="+998"
              value={phone}
              onChangeText={(text) => {
                setPhone(maskUzPhoneInput(text));
                setError(null);
              }}
              error={error}
              keyboardType="number-pad"
              autoComplete="tel"
              textContentType="telephoneNumber"
            />
            <Text style={[styles.text, { color: palette.textMuted }]}>{p.manualHint}</Text>
            <Button
              title={p.savePhone}
              variant="secondary"
              onPress={() => void save()}
              loading={saving}
              disabled={nationalDigits(phone) === ''}
            />
          </>
        ) : (
          <Button
            title={known === null ? p.addPhone : p.changePhone}
            variant="secondary"
            onPress={() => setOpen(true)}
          />
        )}
      </Panel>
      {!user.phone_verified && <PhoneCard />}
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: SPACE.lg, gap: SPACE.md, paddingBottom: SPACE.xxl },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm },
  text: { fontSize: 15, lineHeight: 21, flexShrink: 1 },
});
