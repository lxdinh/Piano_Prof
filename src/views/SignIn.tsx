// Piano Professor — sign in / create account, by email.
//
// There are no Google or Apple buttons: neither backend can do that handshake
// yet (see signInProvider in src/account). They used to sign everyone in as the
// same invented "Google User".
import React, { useRef, useState } from 'react';
import { View, Text, TextInput, Pressable, ActivityIndicator } from 'react-native';

import { useAppTheme } from '../theme/AppTheme';
import { useAccount } from '../account/AccountProvider';
import { useRouter } from '../nav/Router';
import { useStage } from '../theme/responsive';
import { Fonts } from '../theme/tokens';
import Maestro from '../ui/Maestro';
import PPButton from '../ui/PPButton';
import Screen from '../ui/Screen';

export default function SignIn() {
  const { colors } = useAppTheme();
  const { signUp, signIn } = useAccount();
  const { params, back, toast } = useRouter();
  const { isTablet } = useStage();

  const [isSignup, setSignup] = useState(params.mode === 'signup');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const emailRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);
  const action = isSignup ? 'Create account' : 'Sign in';
  const ready = email.trim() !== '' && password !== '';

  const submit = async () => {
    if (!ready || busy) return;
    setError(''); setBusy(true);
    try {
      const res = isSignup ? await signUp(email, password, name) : await signIn(email, password);
      if (res.ok) { toast(isSignup ? 'Account created' : 'Signed in'); back(); return; }
      setError(res.error ?? 'That didn’t work. Check your email and password, then try again.');
    } catch {
      setError('No connection. Check your internet and try again.');
    } finally {
      setBusy(false);
    }
  };

  const input = {
    borderWidth: 2.5, borderColor: colors.line, borderRadius: 14, paddingVertical: 9, paddingHorizontal: 16,
    fontFamily: Fonts.family.bold, fontSize: 16, color: colors.ink, backgroundColor: colors.surface,
  } as const;
  const change = (set: (v: string) => void) => (v: string) => { set(v); setError(''); };

  return (
    <Screen title={isSignup ? 'Create account' : 'Welcome back'}>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: isTablet ? 70 : 34 }}>
        <Maestro mood={isSignup ? 'wow' : 'cool'} size={isTablet ? 240 : 150} bg={colors.selSky} float />
        <View style={{ flex: 1, maxWidth: 440, gap: isTablet ? 14 : 9 }}>
          {isSignup && (
            <TextInput
              value={name} onChangeText={change(setName)} placeholder="Your name" accessibilityLabel="Your name"
              placeholderTextColor={colors.inkFaint} autoCapitalize="words" autoCorrect={false} textContentType="name"
              returnKeyType="next" onSubmitEditing={() => emailRef.current?.focus()} blurOnSubmit={false} style={input}
            />
          )}
          <TextInput
            ref={emailRef} value={email} onChangeText={change(setEmail)} placeholder="Email" accessibilityLabel="Email"
            placeholderTextColor={colors.inkFaint} autoCapitalize="none" autoCorrect={false} keyboardType="email-address"
            autoComplete="email" textContentType="emailAddress"
            returnKeyType="next" onSubmitEditing={() => passwordRef.current?.focus()} blurOnSubmit={false} style={input}
          />
          <TextInput
            ref={passwordRef} value={password} onChangeText={change(setPassword)} accessibilityLabel="Password"
            placeholder={isSignup ? 'Password (6 characters or more)' : 'Password'} placeholderTextColor={colors.inkFaint}
            secureTextEntry autoCapitalize="none" autoCorrect={false} textContentType={isSignup ? 'newPassword' : 'password'}
            returnKeyType="go" onSubmitEditing={() => { void submit(); }} style={input}
          />
          {error ? <Text accessibilityLiveRegion="polite" style={{ fontFamily: Fonts.family.bold, fontSize: 14, color: colors.errorInk }}>{error}</Text> : null}
          <PPButton
            label={busy ? 'One moment…' : action} size="md" variant="green" full disabled={busy || !ready}
            icon={busy ? <ActivityIndicator color="#fff" /> : undefined} onPress={() => { void submit(); }}
          />
          <Pressable onPress={() => { setSignup(!isSignup); setError(''); }} accessibilityRole="button" hitSlop={8} style={{ alignSelf: 'center', paddingVertical: 6 }}>
            <Text style={{ fontFamily: Fonts.family.black, fontSize: 15, color: colors.skyInk }}>
              {isSignup ? 'I already have an account' : 'I’m new here'}
            </Text>
          </Pressable>
        </View>
      </View>
    </Screen>
  );
}
